import { spawn, type ChildProcess } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { cp, mkdir, mkdtemp, open, readFile, realpath, rename, rm, symlink, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { integrationManifest, integrationRelease } from '../src/integration-release.ts'

export const setupTime = '2026-03-01T13:30:00Z'
export const anchorTime = '2026-03-18T13:30:00Z'
export const midnightTime = '2026-03-18T17:30:00Z'

type Health = { service: 'planloom'; pid: number; status: 'UP' | 'DEGRADED' }
type PlanningSpace = { location: { path: string }; database: { path: string } }
type ApiResponse<T> = { status: number; body: T }

export async function isolatedRoot<T>(use: (root: string) => Promise<T>): Promise<T> {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'planloom-s4-'))
  try {
    return await use(root)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
}

async function freePort() {
  const server = createServer().listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  await new Promise<void>((done, fail) => server.close(error => error ? fail(error) : done()))
  if (!address || typeof address === 'string') throw new Error('无法分配环回端口')
  return address.port
}

export class IsolatedInstance {
  readonly home: string
  readonly app: string
  readonly workspace: string
  readonly log: string
  readonly env: NodeJS.ProcessEnv
  #url = ''
  #child?: ChildProcess

  constructor(root: string, log: string) {
    this.home = join(root, 'home')
    this.app = join(root, 'app')
    this.workspace = join(root, 'workspace')
    this.log = log
    this.env = {
      HOME: this.home,
      CODEX_HOME: join(root, 'codex'),
      PLANLOOM_HOME: this.app,
      PATH: process.env.PATH,
      LANG: 'en_US.UTF-8',
      TMPDIR: join(root, 'tmp'),
    }
  }

  get url() {
    if (!this.#url) throw new Error('隔离服务尚未分配环回地址')
    return this.#url
  }

  async prepare(instant: string) {
    for (const path of [this.home, this.app, this.workspace, this.env.CODEX_HOME!, this.env.TMPDIR!]) {
      await mkdir(path, { mode: 0o700 })
    }
    await this.setClock(instant)
  }

  async prepareIntegrationRelease(repo: string) {
    await mkdir(join(this.app, 'local'))
    const skillNames = ['goal-planning', 'plan-tomorrow']
    await Promise.all([
      cp(join(repo, 'local/dist'), join(this.app, 'local/dist'), { recursive: true }),
      cp(join(repo, 'local/package.json'), join(this.app, 'local/package.json')),
      symlink(join(repo, 'node_modules'), join(this.app, 'local/node_modules'), 'dir'),
      ...skillNames.map(name => {
        const skill = join(repo, 'skills', name)
        return cp(skill, join(this.app, 'skills', name), { recursive: true, filter: source => source !== join(skill, 'evals') })
      }),
    ])
    await writeFile(join(this.app, integrationManifest), JSON.stringify(integrationRelease(this.app)) + '\n', { mode: 0o600 })
  }

  async setClock(instant: string) {
    const path = join(this.app, 'test-clock.json')
    const next = path + '.next'
    await writeFile(next, JSON.stringify({ mode: 'FIXED', instant }), { mode: 0o600 })
    await rename(next, path)
  }

  async start(jar: string) {
    if (this.#child) throw new Error('隔离服务已经启动')
    const port = await freePort()
    this.#url = 'http://127.0.0.1:' + port
    await writeFile(join(this.app, 'config.json'), JSON.stringify({
      port,
      workspace: this.workspace,
    }), { mode: 0o600 })

    const log = await open(this.log, 'a', 0o600)
    try {
      const java = process.env.JAVA_HOME ? resolve(process.env.JAVA_HOME, 'bin/java') : 'java'
      this.#child = spawn(java, [
        '--enable-native-access=ALL-UNNAMED',
        '-Duser.home=' + this.home,
        '-Duser.timezone=Asia/Shanghai',
        '-jar', await realpath(jar), '--spring.profiles.active=test',
      ], { env: this.env, cwd: this.home, stdio: ['ignore', log.fd, log.fd] })
      await once(this.#child, 'spawn')
    } finally {
      await log.close()
    }
    const deadline = Date.now() + 45_000
    while (Date.now() < deadline) {
      const health = await this.health().catch(() => undefined)
      if (health) {
        if (health.service !== 'planloom' || health.pid !== this.#child.pid ||
          health.status !== 'UP') {
          throw new Error('服务健康状态或进程身份与本次隔离实例不符')
        }
        await this.verifyWorkspace()
        return
      }
      if (this.#child.exitCode !== null || this.#child.signalCode !== null) break
      await delay(100)
    }
    throw new Error('隔离服务未通过健康检查，日志在 ' + this.log)
  }

  async stop() {
    const child = this.#child
    if (!child) return
    this.#child = undefined
    if (!child.pid || child.exitCode !== null || child.signalCode !== null) return
    const exited = once(child, 'exit')
    child.kill('SIGTERM')
    if (!await Promise.race([exited.then(() => true), delay(15_000, false, { ref: false })])) {
      child.kill('SIGKILL')
      await exited
      throw new Error('隔离服务未正常停服，不能用来生成模板')
    }
  }

  async configureBusinessDay() {
    const input = { boundaryTime: '04:00', zoneId: 'Asia/Shanghai' }
    const path = '/api/settings/business-day'
    const { current, version } = await this.data<{ current: typeof input; version: number }>(path)
    if (current.boundaryTime !== input.boundaryTime || current.zoneId !== input.zoneId) {
      await this.data(path, { method: 'PUT', body: { ...input, baseVersion: version } })
    }
  }

  async health() {
    return this.data<Health>('/api/health')
  }

  async verifyWorkspace() {
    const space = await this.data<PlanningSpace>('/api/settings/planning-space')
    if (space.location.path !== this.workspace ||
      space.database.path !== join(this.workspace, 'planloom.db')) {
      throw new Error('服务返回的规划空间与本次隔离实例不符')
    }
    return space
  }

  async token() {
    return (await readFile(join(this.app, 'mcp-token'), 'utf8')).trim()
  }

  async request<T = unknown>(path: string, options: {
    method?: string; body?: unknown; channel?: 'WEB' | 'MCP'; idempotencyKey?: string
  } = {}): Promise<ApiResponse<T>> {
    if (!this.#url || !path.startsWith('/api/')) throw new Error('需要隔离服务的 API 路径')
    const { method = 'GET', body, channel = 'WEB', idempotencyKey } = options
    const headers: Record<string, string> = {}
    if (channel === 'MCP') {
      headers.Authorization = 'Bearer ' + await this.token()
    } else {
      headers.Origin = this.#url
      headers['Sec-Fetch-Site'] = 'same-origin'
      if (method !== 'GET') {
        const response = await fetch(this.#url + '/api/settings/planning-space', { headers, signal: AbortSignal.timeout(5000) })
        const token = response.headers.getSetCookie().find(value => value.startsWith('XSRF-TOKEN='))?.split(';')[0]
        if (!token) throw new Error('隔离服务没有签发 CSRF Cookie')
        headers.Cookie = token
        headers['X-XSRF-TOKEN'] = decodeURIComponent(token.slice('XSRF-TOKEN='.length))
        await response.body?.cancel()
      }
    }
    if (method !== 'GET') headers['Idempotency-Key'] = idempotencyKey ?? randomUUID()
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    const response = await fetch(this.#url + path, {
      method, headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
      redirect: 'error',
    })
    return { status: response.status, body: await response.json() as T }
  }

  async data<T = unknown>(path: string, options?: Parameters<IsolatedInstance['request']>[1]): Promise<T> {
    const { status, body } = await this.request<{ data: T; code: string; detail?: string }>(path, options)
    if (status >= 300) throw new Error(`${path} HTTP ${status} ${body.code} ${body.detail ?? ''}`)
    return body.data
  }
}

export function absoluteSetting(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback
  if (!value || !isAbsolute(value)) throw new Error(name + ' 必须指向绝对路径')
  return value
}

export function evaluationJar(): string {
  if (process.env.PLANLOOM_TEST_JAR !== undefined) return absoluteSetting('PLANLOOM_TEST_JAR')
  const pom = readFileSync(new URL('../../server/pom.xml', import.meta.url), 'utf8')
  const version = pom.match(/<revision>([^<]+)<\/revision>/u)?.[1]
  if (!version) throw new Error('server/pom.xml 缺少发行版本。')
  return fileURLToPath(new URL(`../../server/target/planloom-${version}.jar`, import.meta.url))
}
