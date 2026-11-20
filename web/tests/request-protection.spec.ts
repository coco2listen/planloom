import { expect, type APIResponse } from '@playwright/test'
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
