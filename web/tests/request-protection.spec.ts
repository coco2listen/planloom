import { expect, type APIResponse } from '@playwright/test'
import { s1ChannelCases, s2ChannelCases, s3ChannelCases, s4AndS5ChannelCases } from './channel-cases'
import { goalTestSession } from './goal-detail-fixture'
import { test } from './isolated-server'

async function rejection(response: APIResponse) {
  return {
    status: response.status(),
    code: (await response.json()).code,
    problem: response.headers()['content-type']?.startsWith('application/problem+json'),
  }
}

test('隔离服务按来源、凭据和渠道识别请求', async ({ page, request, service }) => {
  const health = service.url + '/api/health'
  const invalid = await request.get(health, { headers: { Authorization: 'Bearer invalid' } })
  const noCsrfWithStalePid = await request.post(service.url + '/api/tasks/root', {
    headers: { Origin: service.url, 'X-Planloom-Service-Pid': '0' }, data: { name: '隔离验证' },
  })
  const noCsrf = await request.post(service.url + '/api/settings/planning-space/relocation', {
    headers: { Origin: service.url }, data: { location: service.workspace },
  })
  const allowHealth = await request.get(health, {
    headers: { Origin: 'https://example.invalid', 'Sec-Fetch-Site': 'cross-site' },
  })
  const crossedOrigin = await request.get(service.url + '/api/settings/planning-space', {
    headers: { Origin: 'https://example.invalid', 'Sec-Fetch-Site': 'cross-site' },
  })
  const host = await request.get(health, { headers: { Host: 'example.invalid' } })
  const mcp = await request.get(service.url + '/api/settings/planning-space', {
    headers: { Authorization: 'Bearer ' + await service.mcpToken() },
  })
  const { web } = await goalTestSession(page, service)
  const stalePid = await page.request.post(service.url + '/api/tasks/root', {
    headers: { ...web, 'X-Planloom-Service-Pid': '0', 'Idempotency-Key': 'stale-process' },
    data: { name: '隔离验证', priority: 'MEDIUM' },
  })
  expect(JSON.stringify({
    healthWithForeignOrigin: {
      status: allowHealth.status(),
      dataFields: Object.keys((await allowHealth.json()).data).sort(),
    },
    invalidBearer: {
      ...await rejection(invalid),
      challenge: invalid.headers()['www-authenticate']?.startsWith('Bearer'),
    },
    healthWithForeignHost: await rejection(host),
    webWithForeignOrigin: await rejection(crossedOrigin),
    webWithoutCsrf: await rejection(noCsrf),
    webWithStalePidWithoutCsrf: await rejection(noCsrfWithStalePid),
    webWithStalePid: await rejection(stalePid),
    mcpOnWebOperation: await rejection(mcp),
  }, null, 2) + '\n').toMatchSnapshot('request-protection.json')
})

test('全部契约 operation 在已自动建库的打包服务上校验来源、凭据和渠道', async ({ page, service }) => {
  const { web, mcp } = await goalTestSession(page, service)
  const cases = new Map([...s1ChannelCases, ...s2ChannelCases, ...s3ChannelCases, ...s4AndS5ChannelCases]
    .map(row => [row[0], row]))
  const checks = { invalidBearer: 0, wrongHost: 0, foreignOrigin: 0, crossSite: 0, csrf: 0, channel: 0 }
  const mismatches: string[] = []
  const sameOrigin = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin' }
  const formalRoutes: { operation: string; channel: string; accepted: boolean }[] = []

  for (const [operation, method, route, channel] of cases.values()) {
    const url = service.url + route.replaceAll(/\{(?:businessDate|operationAffectedBusinessDate)\}/g, '2026-11-19')
      .replace('{entityType}', 'TASK').replace(/\{[^}]+\}/g, '1')
    const send = (headers: Record<string, string>, data?: object) => page.request.fetch(url, { method, headers, data })

    const invalid = await send({ ...sameOrigin, Authorization: 'Bearer invalid' })
    const badToken = await rejection(invalid)
    if (badToken.status === 401 && badToken.code === 'MCP_TOKEN_INVALID' && badToken.problem
      && invalid.headers()['www-authenticate'] === 'Bearer') checks.invalidBearer++
    else mismatches.push(operation + ' invalid Bearer: ' + JSON.stringify(badToken))

    const host = await rejection(await send({ ...sameOrigin, Host: 'example.invalid' }))
    if (host.status === 403 && host.code === 'REQUEST_REJECTED' && host.problem) checks.wrongHost++
    else mismatches.push(operation + ' wrong Host: ' + JSON.stringify(host))

    if (operation !== 'getHealth') {
      const origin = await rejection(await send({ ...sameOrigin, Origin: 'https://example.invalid' }))
      if (origin.status === 403 && origin.code === 'REQUEST_REJECTED' && origin.problem) checks.foreignOrigin++
      else mismatches.push(operation + ' foreign Origin: ' + JSON.stringify(origin))
      const site = await rejection(await send({ ...sameOrigin, 'Sec-Fetch-Site': 'cross-site' }))
      if (site.status === 403 && site.code === 'REQUEST_REJECTED' && site.problem) checks.crossSite++
      else mismatches.push(operation + ' cross-site Fetch Metadata: ' + JSON.stringify(site))
    }

    if (method !== 'GET' && channel !== 'mcp') {
      const unprotected = await rejection(await send(sameOrigin))
      if (unprotected.status === 403 && unprotected.code === 'REQUEST_REJECTED' && unprotected.problem) checks.csrf++
      else mismatches.push(operation + ' missing CSRF: ' + JSON.stringify(unprotected))
    }

    // 合法渠道使用诊断用的空请求。业务校验或实体不存在仍证明经过已绑定路由。
    for (const candidate of ['web', 'mcp'] as const) {
      const headers = candidate === 'mcp' ? mcp : web
      // 响铃使用超长旧键触发输入校验，避免在渠道矩阵中播放提示音。
      const chime = operation === 'playBreakTimerChime'
      const response = method === 'GET' ? await send(headers)
        : await send({ ...headers, 'Idempotency-Key': chime ? 'x'.repeat(129) : operation + '-' + candidate }, {})
      const body = await response.json()
      const result = await rejection(response)
      const dispatched = result.status >= 200 && result.status < 500 && result.status !== 405
        && !['REQUEST_REJECTED', 'CHANNEL_FORBIDDEN', 'MCP_TOKEN_INVALID', 'NOT_INITIALIZED'].includes(result.code)
        && body.detail !== '未找到该操作'
      const accepted = chime ? result.status === 400 && result.code === 'VALIDATION_FAILED' && result.problem
        : dispatched && (result.status < 300
          ? !result.problem && 'code' in body && 'message' in body && 'data' in body
          : result.problem && body.status === result.status)
      const rejected = result.status === 403 && result.code === 'CHANNEL_FORBIDDEN' && result.problem
      const allowed = channel === 'shared' || candidate === channel
      if (allowed ? accepted : rejected) checks.channel++
      else mismatches.push(operation + ' ' + candidate + ': ' + JSON.stringify(result))
      if (s4AndS5ChannelCases.some(([name]) => name === operation) && candidate === 'web') {
        formalRoutes.push({ operation, channel, accepted })
      }
    }
  }

  const degraded = await service.withoutDatabase(async () => {
    const health = await page.request.get(service.url + '/api/health')
    const data = (await health.json()).data
    const webOnly = await page.request.get(service.url + '/api/settings/planning-space', { headers: mcp })
    return { status: data.status, fields: Object.keys(data).sort(), remainsWebOnly: await rejection(webOnly) }
  })
  expect(JSON.stringify({ operations: cases.size, checks, mismatches, formalRoutes, degraded }, null, 2) + '\n')
    .toMatchSnapshot('operation-channel-matrix.json')
})

test('已退役的十个草稿操作均不再分派请求', async ({ page, service }) => {
  const { request, web, mcp } = await goalTestSession(page, service)
  const day = '/days/2026-11-19'
  const retired = '/drafts/1'
  const operations = [
    ['GET', day + '/draft', mcp],
    ['PUT', day + '/draft', mcp],
    ['GET', day + '/draft-revisions', mcp],
    ['POST', retired + '/items', web],
    ['PATCH', retired + '/items/2', web],
    ['DELETE', retired + '/items/2', web],
    ['POST', retired + '/publish', web],
    ['POST', retired + '/publish/result', web],
    ['POST', retired + '/reject', web],
    ['POST', retired + '/reject/result', web],
  ] as const
  const observed = []
  for (const [method, path, headers] of operations) {
    const { status, body } = await request(method, path, method === 'GET' ? undefined : {}, headers)
    observed.push([method, path, status, body.code, body.detail].join(' | '))
  }
  expect(observed.join('\n') + '\n').toMatchSnapshot('retired-draft-operations.txt')
})
