import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { fileURLToPath } from 'node:url'
import { mkdir } from 'node:fs/promises'
import { expect, test as base, type APIRequestContext, type APIResponse } from '@playwright/test'
import { testJar, withIsolatedService } from '../../local/test/isolated-service'
import type { BusinessDaySettingsVO } from '../src/features/settings/types/settings'

type McpCall = <T = Record<string, unknown>>(name: string, args?: Record<string, unknown>) => Promise<T>

export const test = base.extend<{ mcp: McpCall }>({
  baseURL: async ({}, use, info) => {
    const jar = await testJar()
    await mkdir(info.outputDir, { recursive: true })
    await withIsolatedService(jar, info.outputPath('server.log'), ({ url }) => use(url))
  },
  request: async ({ playwright, baseURL }, use) => {
    const request = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { 'X-Planloom-Request': '1' } })
    try {
      await use(request)
    } finally {
      await request.dispose()
    }
  },
  mcp: async ({ baseURL }, use) => {
    const client = new Client({ name: 'planloom-e2e', version: '1.0.0' })
    try {
      await client.connect(new StdioClientTransport({
        command: process.execPath,
        args: [fileURLToPath(new URL('../../local/dist/planloom-mcp.js', import.meta.url))],
        env: { SERVER_PORT: new URL(baseURL!).port },
      }))
      await use(async <T>(name: string, args: Record<string, unknown> = {}) => {
        const result = await client.callTool({ name, arguments: args })
        expect(result.isError, JSON.stringify(result)).not.toBe(true)
        return result.structuredContent as T
      })
    } finally {
      await client.close()
    }
  },
})

export async function data<T>(response: APIResponse, status = 200): Promise<T> {
  expect(response.status(), await response.text()).toBe(status)
  const result = await response.json()
  expect(result.code).toBe('SUCCESS')
  return result.data
}

export async function businessDays(request: APIRequestContext) {
  return data<BusinessDaySettingsVO>(await request.get('/api/settings/business-day'))
}
