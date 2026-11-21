import { expect, type APIResponse } from '@playwright/test'
import { s1ChannelCases, s2ChannelCases, s3ChannelCases } from './channel-cases'
import { test } from './isolated-server'

async function rejection(response: APIResponse) {
  return {
    status: response.status(),
    code: (await response.json()).code,
    problem: response.headers()['content-type']?.startsWith('application/problem+json'),
  }
}

test('隔离服务按来源、凭据和渠道识别请求', async ({ request, service }) => {
  const health = service.url + '/api/health'
  const invalid = await request.get(health, { headers: { Authorization: 'Bearer invalid' } })
  const noCsrf = await request.post(service.url + '/api/setup/location-check', {
    headers: { Origin: service.url }, data: { location: service.workspace },
  })
  const allowHealth = await request.get(health, {
    headers: { Origin: 'https://example.invalid', 'Sec-Fetch-Site': 'cross-site' },
  })
  const crossedOrigin = await request.get(service.url + '/api/setup', {
    headers: { Origin: 'https://example.invalid', 'Sec-Fetch-Site': 'cross-site' },
  })
  const host = await request.get(health, { headers: { Host: 'example.invalid' } })
  const mcp = await request.get(service.url + '/api/setup', {
    headers: { Authorization: 'Bearer ' + await service.mcpToken() },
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
    mcpOnWebOperation: await rejection(mcp),
  }, null, 2) + '\n').toMatchSnapshot('request-protection.json')
})

test('所有已交付 operation 在初始化前按契约执行认证与渠道校验', async ({ request, service }) => {
  const mcp = 'Bearer ' + await service.mcpToken()
  const matrices = []
  for (const [slice, cases] of [['S1', s1ChannelCases], ['S2', s2ChannelCases], ['S3', s3ChannelCases]] as const) {
    const checks = { invalidBearer: 0, wrongHost: 0, foreignOrigin: 0, crossSite: 0, channel: 0 }
    const mismatches: string[] = []
    for (const [operation, method, route, channel] of cases) {
      const url = service.url + route.replace(/\{businessDate\}/g, '2026-11-20').replace('{entityType}', 'TASK').replace(/\{[^}]+\}/g, '1')
      const sameOrigin = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin' }
      const send = (headers: Record<string, string>) => request.fetch(url, { method, headers })

      const invalid = await send({ ...sameOrigin, Authorization: 'Bearer invalid' })
      const badToken = await rejection(invalid)
      if (badToken.status === 401 && badToken.code === 'MCP_TOKEN_INVALID' && badToken.problem
        && invalid.headers()['www-authenticate']?.startsWith('Bearer')) checks.invalidBearer++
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

      // 从 S2 开始，在同一未初始化实例中逐一检查两个合法凭据渠道。
      const candidates = slice !== 'S1' ? ['web', 'mcp'] : [channel === 'mcp' ? 'web' : 'mcp']
      for (const candidate of candidates) {
        const response = await send(candidate === 'mcp' ? { ...sameOrigin, Authorization: mcp } : sameOrigin)
        const result = await rejection(response)
        const accepted = operation === 'getHealth' ? result.status === 200
          : result.status === 409 && result.code === 'NOT_INITIALIZED' && result.problem
        const rejected = result.status === 403 && result.code === 'CHANNEL_FORBIDDEN' && result.problem
        const allowed = channel === 'shared' || candidate === channel
        if (allowed ? accepted : rejected) checks.channel++
        else mismatches.push(operation + ' ' + candidate + ': ' + JSON.stringify(result))
      }
    }
    matrices.push({ slice, operations: cases.length, checks, mismatches })
  }

  expect(JSON.stringify(matrices, null, 2) + '\n').toMatchSnapshot('operation-channel-matrix.json')
})
