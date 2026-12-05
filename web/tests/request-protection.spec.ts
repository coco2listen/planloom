import { expect } from '@playwright/test'
import { data, test } from './isolated-server'

test('REST 写入校验本机请求标记与环回 Host', async ({ request }) => {
  const path = '/api/goals'
  const input = { name: '本机请求' }
  const rejected = await request.post(path, { data: input, headers: { 'X-Planloom-Request': '' } })
  expect(rejected.status()).toBe(403)
  expect(rejected.headers()['content-type']).toContain('application/problem+json')
  expect(await rejected.json()).toMatchObject({ status: 403, code: 'REQUEST_REJECTED' })

  const foreign = await request.post(path, { data: input, headers: { Host: 'example.invalid' } })
  expect(foreign.status()).toBe(403)
  expect(await foreign.json()).toMatchObject({ status: 403, code: 'REQUEST_REJECTED' })

  await data(await request.post(path, { data: input }), 201)
  expect(await data(await request.get(path))).toMatchObject({ total: 1 })
})
