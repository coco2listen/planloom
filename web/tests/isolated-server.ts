import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { closeSync, openSync } from 'node:fs'
import { copyFile, mkdir, mkdtemp, readFile, realpath, rename, rm, stat, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { test as base } from '@playwright/test'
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
  restartForSchemaUpgrade: () => Promise<void>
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
      await writeFile(resolve(home, 'config.json'), JSON.stringify({ port }))

      const setClock = async (instant: string) => {
        const path = resolve(home, 'test-clock.json')
        const pending = path + '.next'
        await writeFile(pending, JSON.stringify({ mode: 'FIXED', instant }))
        await rename(pending, path)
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

      async function launch(appHome: string, debug?: number, serviceJar = jarPath, initialized = false) {
        const descriptor = openSync(log, 'a', 0o600)
        let child: ChildProcess
        try {
          const java = process.env.JAVA_HOME ? resolve(process.env.JAVA_HOME, 'bin/java') : 'java'
          child = spawn(java, [
            '--enable-native-access=ALL-UNNAMED',
            '-Duser.home=' + directory,
            '-Duser.timezone=Asia/Shanghai',
            ...(debug ? ['-agentlib:jdwp=transport=dt_socket,server=y,suspend=n,address=127.0.0.1:' + debug] : []),
            '-jar', serviceJar,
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
            if (status.service !== 'planloom' || status.pid !== child.pid || status.initialized !== initialized) {
              throw new Error('环回端口上的服务身份或初始化状态与本次隔离实例不符')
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
            child = await launch(home, debugPort, jarPath, true)
          },
          restartUninitialized: async (instant = initialClock) => {
            await stop(child)
            const empty = await mkdir(resolve(directory, 'app-uninitialized'), { recursive: true })
            if (!empty) throw new Error('需要一个全新的隔离应用目录')
            await writeFile(resolve(empty, 'config.json'), JSON.stringify({ port }))
            await writeFile(resolve(empty, 'test-clock.json'), JSON.stringify({ mode: 'FIXED', instant }))
            child = await launch(empty)
          },
          restartForSchemaUpgrade: async () => {
            await stop(child)
            const fixtureDirectory = resolve(directory, 'upgrade-fixture')
            const archiveDirectory = 'BOOT-INF/classes/db/migration'
            const migration = 'V2__upgrade_fixture.sql'
            await mkdir(resolve(fixtureDirectory, archiveDirectory), { recursive: true })
            await copyFile(new URL('../../server/src/test/runtime/migration/' + migration, import.meta.url),
              resolve(fixtureDirectory, archiveDirectory, migration))
            const upgradeJar = resolve(fixtureDirectory, 'upgrade.jar')
            await copyFile(jarPath, upgradeJar)
            await promisify(execFile)('zip', ['-q', upgradeJar, archiveDirectory + '/' + migration],
              { cwd: fixtureDirectory })
            child = await launch(home, debugPort, upgradeJar)
          },
          withoutDatabase: async (action) => {
            const { database } = await read<PlanningSpaceVO>('/api/planning-space')
            if (!database.path.startsWith(workspace + '/')) throw new Error('拒绝移动隔离规划空间以外的数据库')
            const parked = database.path + '.temporarily-unavailable'
            await rename(database.path, parked)
            try {
              return await action()
            } finally {
              await rename(parked, database.path)
            }
          },
          readWorkspace: () => read<PlanningSpaceVO>('/api/planning-space'),
          mcpToken: async () => {
            const path = resolve(home, 'mcp-token')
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
