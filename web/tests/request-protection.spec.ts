import { expect, type APIResponse } from '@playwright/test'
import { channelCases } from './channel-cases'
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
  const checks = { invalidBearer: 0, wrongHost: 0, foreignOrigin: 0, channel: 0 }
  const mismatches: string[] = []

  for (const [operation, method, route, channel] of channelCases) {
    const url = service.url + route.replace(/\{businessDate\}/g, '2026-11-20').replace(/\{[^}]+\}/g, '1')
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
      const origin = await rejection(await send({ Origin: 'https://example.invalid', 'Sec-Fetch-Site': 'cross-site' }))
      if (origin.status === 403 && origin.code === 'REQUEST_REJECTED' && origin.problem) checks.foreignOrigin++
      else mismatches.push(operation + ' foreign Origin: ' + JSON.stringify(origin))
    }

    const response = await send(channel === 'mcp' ? sameOrigin : { ...sameOrigin, Authorization: mcp })
    const channelResult = await rejection(response)
    const channelAccepted = operation === 'getHealth' ? response.status() === 200
      : response.status() === 409 && channelResult.code === 'NOT_INITIALIZED'
    const rejected = response.status() === 403 && channelResult.code === 'CHANNEL_FORBIDDEN'
    if (channel === 'shared' ? channelAccepted : rejected) checks.channel++
    else mismatches.push(operation + ' channel: ' + JSON.stringify(channelResult))
  }

  expect(JSON.stringify({ operations: channelCases.length, checks, mismatches }, null, 2) + '\n')
    .toMatchSnapshot('operation-channel-matrix.json')
})
