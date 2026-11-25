import { once } from 'node:events'
import { readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { join } from 'node:path'
import type { IsolatedInstance } from './instance.ts'

type ForwardedRequest = {
  method: string
  pathname: string
  requestBody: string
  idempotencyKey?: string
}

type Reply = ForwardedRequest & { status: number; payload: Record<string, unknown> }

export async function interceptMcpResponses(
  instance: IsolatedInstance,
  transform: (reply: Reply) => Record<string, unknown> | null | undefined,
  beforeUpstream?: (request: ForwardedRequest, headers: Headers) => Promise<void>,
) {
  const configFile = join(instance.app, 'config.json')
  const config = await readFile(configFile, 'utf8')
  const mirror = createServer(async (request, response) => {
    try {
      const url = new URL(request.url ?? '', instance.url)
      const method = request.method ?? 'GET'
      const idempotencyKey = request.headers['idempotency-key']
      const headers = new Headers()
      for (const key of ['authorization', 'content-type', 'idempotency-key']) {
        const value = request.headers[key]
        if (typeof value === 'string') headers.set(key, value)
      }
      const chunks: Buffer[] = []
      for await (const chunk of request) chunks.push(chunk)
      const requestBody = Buffer.concat(chunks).toString('utf8')
      const forwarded = {
        method, pathname: url.pathname, requestBody,
        idempotencyKey: typeof idempotencyKey === 'string' ? idempotencyKey : undefined,
      }
      await beforeUpstream?.(forwarded, headers)
      const upstream = await fetch(instance.url + url.pathname + url.search, {
        method, headers, body: requestBody || undefined,
        signal: AbortSignal.timeout(5_000), redirect: 'error',
      })
      const payload = await upstream.json() as Record<string, unknown>
      const replacement = transform({ ...forwarded, status: upstream.status, payload })
      if (replacement === null) {
        response.destroy()
        return
      }
      response.writeHead(upstream.status, {
        'Content-Type': upstream.headers.get('content-type') ?? 'application/json',
      })
      response.end(JSON.stringify(replacement ?? payload))
    } catch {
      response.writeHead(502)
      response.end()
    }
  })
  const close = () => new Promise<void>((done, fail) => mirror.close(error => error ? fail(error) : done()))
  try {
    mirror.listen(0, '127.0.0.1')
    await once(mirror, 'listening')
    const address = mirror.address()
    if (!address || typeof address === 'string') throw new Error('隔离故障代理未分配环回端口')
    await writeFile(configFile, JSON.stringify({ ...JSON.parse(config), port: address.port }))
  } catch (error) {
    if (mirror.listening) await close()
    throw error
  }
  return async () => {
    try {
      await writeFile(configFile, config)
    } finally {
      await close()
    }
  }
}
