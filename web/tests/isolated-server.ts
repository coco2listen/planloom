import { mkdir } from 'node:fs/promises'
import { expect, test as base, type APIResponse } from '@playwright/test'
import { testJar, withIsolatedService } from '../../local/test/isolated-service'

export const test = base.extend({
  baseURL: async ({}, use, info) => {
    const jar = await testJar()
    await mkdir(info.outputDir, { recursive: true })
    await withIsolatedService(jar, info.outputPath('server.log'), ({ url }) => use(url))
  },
  extraHTTPHeaders: { 'X-Planloom-Request': '1' },
})

export async function data<T>(response: APIResponse, status = 200): Promise<T> {
  expect(response.status(), await response.text()).toBe(status)
  const result = await response.json()
  expect(result.code).toBe('SUCCESS')
  return result.data
}
