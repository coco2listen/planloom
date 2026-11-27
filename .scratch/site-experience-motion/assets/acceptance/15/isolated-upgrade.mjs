// 用正式安装器和真实 launchd 演练升级与回退。所有写入均落入独立临时目录。
import { deepStrictEqual } from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { cp, mkdir, mkdtemp, readFile, readlink, realpath, rename, rm, stat, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'

const exec = promisify(execFile)
const [oldArgument, nextArgument, outputArgument, mode, ...extra] = process.argv.slice(2)
const sameV9 = mode === '--same-v9'
if (process.platform !== 'darwin' || process.versions.node.split('.')[0] !== '24' ||
    extra.length || (mode !== undefined && !sameV9) || !oldArgument || !nextArgument || !outputArgument) {
  throw new Error('用法（macOS、Node 24）：node isolated-upgrade.mjs <旧发行目录> <新发行目录> <新证据目录> [--same-v9]')
}

const oldRelease = await realpath(oldArgument)
const nextRelease = await realpath(nextArgument)
const evidence = resolve(outputArgument)
await mkdir(evidence, { mode: 0o700 })

const root = await mkdtemp(join(await realpath(tmpdir()), 'planloom-upgrade-'))
const home = join(root, '用户目录 &')
const app = join(home, 'Library/Application Support/Planloom')
const workspace = join(root, 'workspace')
const database = join(workspace, 'planloom.db')
const config = join(app, 'config.json')
const logs = join(app, 'logs')
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const label = 'com.planloom.test.' + sha(app).slice(0, 16)
const target = 'gui/' + process.getuid() + '/' + label
const plist = join(app, `${label}.plist`)
const systemPath = '/usr/bin:/bin:/usr/sbin:/sbin'
const installEnv = { HOME: home, PATH: systemPath, LANG: 'en_US.UTF-8' }
const cliEnv = { ...installEnv, PLANLOOM_HOME: app }
const report = {}
const taskSeed = { name: '发行升级保留任务',
  description: sameV9 ? '从隔离 V9 基线写入，核实升级与回退后仍可读。' : '从隔离 V8 版写入，核实升级后仍可读。' }
const upgradedTaskSeed = { name: '升级后的独立任务',
  description: sameV9 ? '由过渡发行版写入，核实回退后仍可读。' : '确认回退前保存的 V9 副本仍包含此项。' }

async function command(program, args, options = {}) {
  // execFile 的默认错误消息含完整参数。这里只保留临时路径和命令错误输出。
  try {
    return (await exec(program, args, { timeout: 55_000, ...options })).stdout.trim()
  } catch (error) {
    throw new Error(`${program} 执行失败（${error.code}）：${error.stderr?.trim() || error.stdout?.trim()}`)
  }
}

function launchctl(...args) {
  return command('/bin/launchctl', args)
}

function cli(action) {
  return command(join(app, 'local/bin/planloom'), [action], { env: cliEnv })
}

async function sqlite(path, statement) {
  const wal = await stat(path + '-wal').catch(error => {
    if (error.code !== 'ENOENT') throw error
  })
  const source = pathToFileURL(path)
  source.searchParams.set('mode', 'ro')
  // 所有调用均在停服后进行。无待回放 WAL 时避免 SQLite 只读连接要求辅助文件。
  source.searchParams.set(wal?.size > 0 ? 'readonly_shm' : 'immutable', '1')
  return command('/usr/bin/sqlite3', ['-readonly', '-batch', '-noheader', source.href, statement], { cwd: root })
}

async function inspectDatabase(path) {
  const [integrity, schema, foreignKeys] = await Promise.all([
    sqlite(path, 'PRAGMA integrity_check;'),
    sqlite(path, 'SELECT version FROM flyway_schema_history WHERE success ORDER BY installed_rank DESC LIMIT 1;'),
    sqlite(path, 'PRAGMA foreign_key_check;'),
  ])
  return { integrity, schema, foreignKeys }
}

async function describeJar(jar) {
  const manifest = await command('/usr/bin/unzip', ['-p', jar, 'META-INF/MANIFEST.MF'])
  const version = /^Implementation-Version: (\S+)\s*$/mu.exec(manifest)?.[1]
  if (!version) throw new Error('发行 JAR 缺少 Implementation-Version')
  return { version, sha256: sha(await readFile(jar)) }
}

async function install(release) {
  await command('/bin/zsh', ['-f', join(release, '安装 Planloom.command'), process.execPath],
    { cwd: release, env: installEnv })
  // 保留正式安装器生成的运行参数，只替换隔离标签、日志路径和进程环境。
  const original = JSON.parse(await command('/usr/bin/plutil', ['-convert', 'json', '-o', '-', '--',
    join(app, 'com.planloom.local.plist')]))
  await writeFile(plist, JSON.stringify({ ...original, Label: label,
    EnvironmentVariables: { ...cliEnv, SPRING_PROFILES_ACTIVE: 'prod' },
    StandardOutPath: join(logs, 'stdout.log'), StandardErrorPath: join(logs, 'stderr.log') }), { mode: 0o600 })
  await command('/usr/bin/plutil', ['-convert', 'xml1', plist])
  return { ...(await describeJar(join(app, 'server.jar'))), generation: await readlink(join(app, 'current')) }
}

async function freePort() {
  const socket = createServer().listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const { port } = socket.address()
  await new Promise((done, fail) => socket.close(error => error ? fail(error) : done()))
  return port
}

function http(url) {
  async function request(path, { method = 'GET', headers = {}, body, status = 200 } = {}) {
    const response = await fetch(url + '/api' + path, { method, headers, body, signal: AbortSignal.timeout(15_000) })
    if (response.status !== status) {
      const problem = await response.json().catch(() => ({}))
      throw new Error(`${method} ${path}: HTTP ${response.status} ${problem.code ?? ''}`)
    }
    return (await response.json()).data
  }

  return {
    get: path => request(path, { headers: { 'Sec-Fetch-Site': 'same-origin', Origin: url } }),
    async createTask(task) {
      const token = (await readFile(join(app, 'mcp-token'), 'utf8')).trim()
      const { taskId } = await request('/tasks', { method: 'POST', status: 201, body: JSON.stringify(task),
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() } })
      if (typeof taskId !== 'string' || !/^[0-9]{1,19}$/u.test(taskId)) {
        throw new Error('创建任务的回执没有有效 taskId')
      }
      return taskId
    },
  }
}

async function observe(api, installed) {
  const [health, runtime, space, integrations, job, cliStatus] = await Promise.all([
    api.get('/health'), api.get('/settings/runtime'), api.get('/settings/planning-space'), api.get('/integrations'),
    launchctl('print', target), cli('status'),
  ])
  return { installed, observed: {
    health: { status: health.status, service: health.service, pid: health.pid },
    runtime: { pid: runtime.pid, processKind: runtime.processKind, launchMode: runtime.launchMode },
    launchdPid: Number(/^\tpid = (\d+)$/mu.exec(job)?.[1]),
    cliPid: Number(/PID (\d+)/u.exec(cliStatus)?.[1]),
    isolatedJob: job.includes(`\n\tpath = ${plist}\n`),
    space: { status: space.status, sameDatabase: space.database.path === database },
    releaseVersion: integrations.releaseVersion ?? null,
  } }
}

async function stop() {
  await cli('stop')
  await launchctl('bootout', target)
}

function project(stage, source) {
  const { health, runtime, launchdPid, cliPid, isolatedJob, space, releaseVersion } = stage.observed
  return {
    health: { service: health.service, status: health.status },
    process: { consistent: [runtime.pid, launchdPid, cliPid].every(pid => pid === health.pid),
      isolatedJob, kind: runtime.processKind, mode: runtime.launchMode },
    space,
    installedMatchesPackage: stage.installed.version === source.version && stage.installed.sha256 === source.sha256,
    observedVersion: releaseVersion === null ? '未报告' : releaseVersion === source.version ? '匹配' : '不匹配',
  }
}

async function compareTask(api, taskId) {
  const { task } = await api.get(`/tasks/${taskId}`)
  return { sameId: task.taskId === taskId, name: task.name, description: task.description }
}

try {
  const [oldPackage, nextPackage, port] = await Promise.all([
    describeJar(join(oldRelease, 'server.jar')), describeJar(join(nextRelease, 'server.jar')), freePort(),
  ])
  report.packages = { old: oldPackage, next: nextPackage }
  await Promise.all([mkdir(logs, { recursive: true, mode: 0o700 }), mkdir(workspace, { mode: 0o700 })])
  const originalConfig = JSON.stringify({ port, workspace }) + '\n'
  await writeFile(config, originalConfig, { mode: 0o600 })
  const api = http(`http://127.0.0.1:${port}`)

  const old = await install(oldRelease)
  await cli('start')
  report.before = await observe(api, old)
  const seededTaskId = await api.createTask(taskSeed)
  report.before.task = await compareTask(api, seededTaskId)
  await stop()
  await sqlite(database, '.backup pre-upgrade.db')
  const backup = join(root, 'pre-upgrade.db')
  report.before.database = await inspectDatabase(backup)

  const next = await install(nextRelease)
  await cli('start')
  report.upgrade = await observe(api, next)
  report.upgrade.task = await compareTask(api, seededTaskId)
  const upgradedTaskId = await api.createTask(upgradedTaskSeed)
  await stop()
  await sqlite(database, '.backup post-upgrade.db')
  const after = join(root, 'post-upgrade.db')
  report.upgrade.database = await inspectDatabase(after)

  // 跨结构回退需恢复旧快照。同为 V9 时保留数据库原路径和内容。
  if (!sameV9) {
    for (const suffix of ['', '-wal', '-shm']) {
      await rename(database + suffix, join(root, `before-rollback.db${suffix}`)).catch(error => {
        if (!suffix || error.code !== 'ENOENT') throw error
      })
    }
    await cp(backup, database, { force: false, errorOnExist: true })
  }
  const databaseBeforeRollback = await stat(database)
  const rollback = await install(oldRelease)
  await cli('start')
  report.rollback = await observe(api, rollback)
  report.rollback.task = await compareTask(api, seededTaskId)
  if (sameV9) report.rollback.upgradedTask = await compareTask(api, upgradedTaskId)
  await stop()
  report.rollback.database = await inspectDatabase(database)

  const projection = {
    before: { ...project(report.before, oldPackage), task: report.before.task, database: report.before.database },
    upgrade: { ...project(report.upgrade, nextPackage), task: report.upgrade.task, database: report.upgrade.database },
    rollback: { ...project(report.rollback, oldPackage), task: report.rollback.task, database: report.rollback.database },
    differentPids: new Set([report.before, report.upgrade, report.rollback].map(stage => stage.observed.health.pid)).size,
    differentInstallGenerations: new Set([old, next, rollback].map(install => install.generation)).size,
    configPreserved: await readFile(config, 'utf8') === originalConfig,
    upgradedRowPreservedInCopy: await sqlite(after, `SELECT count(*) FROM task WHERE id = ${upgradedTaskId};`),
  }
  report.projection = projection
  const expectation = sameV9 ? './isolated-rollback-v9.expected.json' : './isolated-upgrade.expected.json'
  if (sameV9) {
    projection.rollback.upgradedTask = report.rollback.upgradedTask
    const currentDatabase = await stat(database)
    projection.databaseFileRetained = currentDatabase.dev === databaseBeforeRollback.dev &&
      currentDatabase.ino === databaseBeforeRollback.ino
  } else {
    projection.upgradedRowAbsentAfterRollback = await sqlite(database, `SELECT count(*) FROM task WHERE id = ${upgradedTaskId};`)
  }
  const expected = JSON.parse(await readFile(new URL(expectation, import.meta.url), 'utf8'))
  deepStrictEqual(projection, expected)
  report.result = '通过'
} catch (error) {
  report.result = '失败'
  report.error = String(error)
  throw error
} finally {
  const loaded = await launchctl('print', target).catch(() => undefined)
  if (loaded?.includes(`\n\tpath = ${plist}\n`)) {
    await cli('stop').catch(() => undefined)
    await launchctl('bootout', target)
  }
  for (const name of ['stdout.log', 'stderr.log']) {
    await cp(join(logs, name), join(evidence, name)).catch(error => {
      if (error.code !== 'ENOENT') throw error
    })
  }
  await writeFile(join(evidence, 'isolated-upgrade.json'), JSON.stringify(report, null, 2) + '\n', { mode: 0o600 })
  await rm(root, { force: true, recursive: true })
}

console.log(join(evidence, 'isolated-upgrade.json'))
