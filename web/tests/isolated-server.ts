import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { closeSync, openSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, realpath, rename, rm, stat, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { DatabaseSync } from 'node:sqlite'
import { test as base, type Page } from '@playwright/test'
import type { HealthVO } from '../src/features/settings/types/health'
import type { PlanningSpaceVO } from '../src/features/setup/types/setup'

type Service = {
  url: string
  pid: number
  debugPort?: number
  crashProcess: () => Promise<void>
  home: string
  userHome: string
  codexHome: string
  workspace: string
  health: () => Promise<HealthVO>
  mcpToken: () => Promise<string>
  setClock: (instant: string) => Promise<void>
  readWorkspace: () => Promise<PlanningSpaceVO>
  withoutDatabase: <T>(action: () => Promise<T>) => Promise<T>
  stopProcess: () => Promise<void>
  restartInitialized: () => Promise<void>
  restartUninitialized: (instant?: string) => Promise<void>
}

async function freePort() {
  const reservation = createServer().listen(0, '127.0.0.1')
  await once(reservation, 'listening')
  const address = reservation.address()
  if (!address || typeof address === 'string') throw new Error('无法保留环回端口')
  await new Promise<void>((resolve, reject) => reservation.close(error => error ? reject(error) : resolve()))
  return address.port
}

async function stop(child: ChildProcess) {
  if (child.exitCode !== null || child.signalCode !== null || !child.pid) return
  const exited = once(child, 'exit')
  child.kill('SIGTERM')
  const graceful = await Promise.race([exited.then(() => true), delay(3000, false, { ref: false })])
  if (!graceful) {
    child.kill('SIGKILL')
    await exited
  }
}

export const test = base.extend<{
  service: Service;
  initialClock: string;
  debugSetup: boolean;
  faultAtomicSnapshot: boolean;
}>({
  faultAtomicSnapshot: [false, { option: true }],
  debugSetup: [false, { option: true }],
  initialClock: ['2026-11-19T04:00:00Z', { option: true }],
  service: async ({ request, initialClock, debugSetup, faultAtomicSnapshot }, use, info) => {
    const jar = process.env.PLANLOOM_TEST_JAR
    if (!jar || !(await stat(resolve(jar))).isFile()) {
      throw new Error('请将 PLANLOOM_TEST_JAR 指向打包后的服务 JAR')
    }

    const jarPath = resolve(jar)
    await mkdir(info.outputDir, { recursive: true })
    const output = await realpath(info.outputDir)
    const directory = await mkdtemp(resolve(await realpath(tmpdir()), 'planloom-e2e-'))
    try {
      await run(directory, output)
    } finally {
      await rm(directory, { recursive: true, force: true })
    }

    async function run(directory: string, output: string) {
      const home = resolve(directory, 'app')
      const workspace = resolve(directory, 'workspace')
      const codexHome = resolve(directory, 'codex-config')
      const claudeHome = resolve(directory, '.claude')
      await mkdir(home)
      await mkdir(workspace)
      await mkdir(codexHome)
      await mkdir(claudeHome)
      const log = resolve(output, 'server.log')
      const port = await freePort()
      const debugPort = debugSetup ? await freePort() : undefined
      const url = 'http://127.0.0.1:' + port
      await writeFile(resolve(home, 'config.json'), JSON.stringify({ port, workspace }))

      let clockHome = home
      const lastInstants = new Map<string, string>()

      const setClock = async (instant: string) => {
        const appHome = clockHome
        const lastInstant = lastInstants.get(appHome)
        const proposed = Date.parse(instant)
        if (!Number.isFinite(proposed)) throw new Error('无效的测试时钟：' + instant)
        if (lastInstant !== undefined && proposed < Date.parse(lastInstant)) {
          throw new Error(`测试时钟不能回拨：${lastInstant} → ${instant}。请在启动前用 initialClock 设置较早的时刻。`)
        }
        const path = resolve(appHome, 'test-clock.json')
        const pending = path + '.next'
        await writeFile(pending, JSON.stringify({ mode: 'FIXED', instant }))
        await rename(pending, path)
        lastInstants.set(appHome, instant)
      }
      await setClock(initialClock)

      const read = async <T>(path: string): Promise<T> => {
        const response = await request.get(url + path, { timeout: 1500, headers: { 'Sec-Fetch-Site': 'same-origin' } })
        if (!response.ok()) throw new Error(path + ' 返回 HTTP ' + response.status())
        return (await response.json()).data
      }
      const health = () => read<HealthVO>('/api/health')
      const children: ChildProcess[] = []
      const nativeFault = faultAtomicSnapshot ? resolve(directory, 'snapshot-atomic-fault.dylib') : undefined
      if (nativeFault) {
        const source = fileURLToPath(new URL('../../server/src/test/runtime/snapshot-atomic-fault.c', import.meta.url))
        await promisify(execFile)('/usr/bin/clang', ['-dynamiclib', source, '-o', nativeFault])
      }

      async function launch(appHome: string, debug?: number) {
        const descriptor = openSync(log, 'a', 0o600)
        let child: ChildProcess
        try {
          const java = process.env.JAVA_HOME ? resolve(process.env.JAVA_HOME, 'bin/java') : 'java'
          child = spawn(java, [
            '--enable-native-access=ALL-UNNAMED',
            '-Duser.home=' + directory,
            '-Duser.timezone=Asia/Shanghai',
            ...(debug ? ['-agentlib:jdwp=transport=dt_socket,server=y,suspend=n,address=127.0.0.1:' + debug] : []),
            '-jar', jarPath,
            '--spring.profiles.active=test',
          ], {
            env: {
              ...process.env,
              HOME: directory, CODEX_HOME: codexHome, CLAUDE_CONFIG_DIR: claudeHome, PLANLOOM_HOME: appHome,
              ...(nativeFault ? {
                DYLD_INSERT_LIBRARIES: nativeFault,
                PLANLOOM_TEST_ATOMIC_FAILURE_FILE: resolve(home, 'refuse-snapshot-rename'),
              } : {}),
            },
            stdio: ['ignore', descriptor, descriptor],
          })
          children.push(child)
        } finally {
          closeSync(descriptor)
        }

        await once(child, 'spawn')
        const deadline = Date.now() + 30_000
        while (true) {
          if (child.exitCode !== null || child.signalCode !== null) throw new Error('服务在通过健康检查前退出')
          const status = await health().catch(() => undefined)
          if (status) {
            if (status.service !== 'planloom' || status.pid !== child.pid || status.status !== 'UP') {
              throw new Error('环回端口上的服务身份或健康状态与本次隔离实例不符')
            }
            return child
          }
          if (Date.now() >= deadline) throw new Error('隔离服务健康检查超时')
          await delay(100)
        }
      }

      try {
        let child = await launch(home, debugPort)
        await use({
          url, pid: child.pid!, home, userHome: directory, codexHome, workspace, health, debugPort,
          crashProcess: async () => {
            const exited = once(child, 'exit')
            child.kill('SIGKILL')
            await exited
          }, setClock,
          stopProcess: () => stop(child),
          restartInitialized: async () => {
            await stop(child)
            clockHome = home
            child = await launch(home, debugPort)
          },
          restartUninitialized: async (instant = initialClock) => {
            await stop(child)
            const empty = await mkdir(resolve(directory, 'app-uninitialized'), { recursive: true })
            if (!empty) throw new Error('需要一个全新的隔离应用目录')
            await writeFile(resolve(empty, 'config.json'), JSON.stringify({ port }))
            clockHome = empty
            await setClock(instant)
            child = await launch(empty)
          },
          withoutDatabase: async (action) => {
            const { database } = await read<PlanningSpaceVO>('/api/settings/planning-space')
            if (!database.path.startsWith(workspace + '/')) throw new Error('拒绝移动隔离规划空间以外的数据库')
            const parked = database.path + '.temporarily-unavailable'
            await rename(database.path, parked)
            try {
              return await action()
            } finally {
              await rename(parked, database.path)
            }
          },
          readWorkspace: () => read<PlanningSpaceVO>('/api/settings/planning-space'),
          mcpToken: async () => {
            const path = resolve(clockHome, 'mcp-token')
            if (((await stat(path)).mode & 0o777) !== 0o600) throw new Error('MCP 令牌权限必须为 0600')
            return (await readFile(path, 'utf8')).trim()
          },
        })
      } finally {
        for (const child of children) await stop(child)
        await info.attach('服务日志', { path: log, contentType: 'text/plain' })
      }
    }
  },
})

// 普通业务页面回归使用既有业务日配置；首次引导本身由独立浏览器用例验证。
export async function prepareWorkspace(page: Page, url: string, zoneId = 'Asia/Shanghai', boundaryTime = '04:00') {
  await page.goto(url + '/welcome')
  const origin = { Origin: url, 'Sec-Fetch-Site': 'same-origin' }
  const response = await page.request.get(url + '/api/settings/planning-space', { headers: origin })
  if (!response.ok()) throw new Error(await response.text())
  const { database, appDirectory } = (await response.json()).data as PlanningSpaceVO
  const temporaryRoot = await realpath(tmpdir())
  if (!database.path.startsWith(temporaryRoot + '/planloom-e2e-') || !appDirectory.path.startsWith(temporaryRoot + '/planloom-e2e-')) {
    throw new Error('首次引导测试数据必须属于隔离规划空间')
  }
  const clock = JSON.parse(await readFile(resolve(appDirectory.path, 'test-clock.json'), 'utf8')) as { instant: string }
  const local = new Intl.DateTimeFormat('en-CA', {
    timeZone: zoneId, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(clock.instant))
  const part = (type: string) => local.find(value => value.type === type)?.value ?? ''
  const date = [part('year'), part('month'), part('day')].join('-')
  const beforeBoundary = part('hour') + ':' + part('minute') < boundaryTime
  const effectiveFrom = beforeBoundary ? new Date(Date.parse(date) - 86_400_000).toISOString().slice(0, 10) : date
  const db = new DatabaseSync(database.path)
  try {
    db.exec('PRAGMA busy_timeout=2000')
    db.prepare('UPDATE day_boundary_setting SET zone_id=?, boundary_time=?, effective_from_date=? WHERE id=(SELECT MIN(id) FROM day_boundary_setting)')
      .run(zoneId, boundaryTime, effectiveFrom)
    db.exec("UPDATE planning_space SET welcome_step='FINISH', welcome_ai_skipped=1, welcome_completed_at=setup_completed_at WHERE id=1")
  } finally {
    db.close()
  }
  await page.goto(url + '/day')
  await page.waitForURL(/\/day\/\d{4}-\d{2}-\d{2}$/)
}

export function templateFromLegacy(slots: { weekday: number; start: string; end: string; activityTagId: string; fixedOccupied: boolean }[]) {
  const byDay = Array.from({ length: 7 }, (_, index) => slots.filter(slot => slot.weekday === index + 1)
    .map(({ weekday: _weekday, start, end, ...slot }) => ({ ...slot, startTime: start, endTime: end })))
  const baseSlots = byDay[0]
  return { baseSlots, weekdayOverrides: byDay.flatMap((day, index) =>
    JSON.stringify(day) === JSON.stringify(baseSlots) ? [] : [{ weekday: index + 1, slots: day }]) }
}
