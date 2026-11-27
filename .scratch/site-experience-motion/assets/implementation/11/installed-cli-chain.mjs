import { execFile, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFile, cp, mkdir, readFile, readlink, symlink, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { isolatedRoot } from '/Users/silas/workspace/planloom-site-experience-11/local/evals/instance.ts'

const repo = '/Users/silas/workspace/planloom-site-experience-11'
const candidate = '/tmp/planloom-11-evidence/final-candidate.jar'
const exec = promisify(execFile)
const label = 'com.planloom.local'
await isolatedRoot(async root => {
  const home = join(root, '用户目录 &')
  const app = join(home, 'Library/Application Support/Planloom')
  const release = join(root, '安装候选 &')
  const workspace = join(root, '已有规划空间')
  await Promise.all([mkdir(app, { recursive: true }), mkdir(join(release, 'local'), { recursive: true }), mkdir(workspace)])
  await Promise.all([
    copyFile(candidate, join(release, 'server.jar')),
    cp(join(repo, 'local/dist'), join(release, 'local/dist'), { recursive: true }),
    cp(join(repo, 'local/bin'), join(release, 'local/bin'), { recursive: true }),
    copyFile(join(repo, 'local/package.json'), join(release, 'local/package.json')),
    cp(join(repo, 'skills'), join(release, 'skills'), { recursive: true }),
    copyFile(join(repo, '安装 Planloom.command'), join(release, '安装 Planloom.command')),
    symlink(join(repo, 'node_modules'), join(release, 'local/node_modules')),
  ])
  const heldPort = createServer().listen(0, '127.0.0.1')
  await once(heldPort, 'listening')
  const port = heldPort.address().port
  const config = JSON.stringify({ port, workspace, name: '已有旧版显示名称' }) + '\n'
  await writeFile(join(app, 'config.json'), config)
  const env = { HOME: home, PATH: '/usr/bin:/bin:/usr/sbin:/sbin', LANG: 'en_US.UTF-8' }
  const install = (args, extra = {}) => spawnSync('/bin/zsh', ['-f', join(release, '安装 Planloom.command'), ...args],
    { cwd: release, env: { ...env, ...extra }, encoding: 'utf8', timeout: 25_000 })
  const missingNode = install([])
  const conflict = await exec('/bin/zsh', ['-f', join(release, '安装 Planloom.command'), process.execPath],
    { cwd: release, env, timeout: 25_000 }).then(() => { throw new Error('端口占用时安装未拒绝') }, e => e)
  await new Promise(done => heldPort.close(done))
  const installed = install([process.execPath])
  if (installed.status !== 0) throw new Error(installed.stderr)
  const firstRelease = await readlink(join(app, 'current'))
  const upgraded = install([process.execPath])
  if (upgraded.status !== 0) throw new Error(upgraded.stderr)
  const newRelease = await readlink(join(app, 'current'))
  const rejectedClock = install([process.execPath], { SPRING_PROFILES_ACTIVE: 'test' })
  const code = value => value?.trim().split('：')[0]

  const ownLabel = 'com.planloom.test.' + createHash('sha256').update(app).digest('hex').slice(0, 16)
  const ownTarget = `gui/${process.getuid()}/${ownLabel}`
  const ownFile = join(app, ownLabel + '.plist')
  const installFile = join(app, label + '.plist')
  const logs = join(app, 'logs')
  await mkdir(logs)
  const plist = JSON.parse((await exec('/usr/bin/plutil', ['-convert', 'json', '-o', '-', '--', installFile])).stdout)
  await writeFile(ownFile, JSON.stringify({ ...plist, Label: ownLabel, EnvironmentVariables: {
    PLANLOOM_HOME: app, SPRING_PROFILES_ACTIVE: 'prod',
  }, StandardOutPath: join(logs, 'stdout.log'), StandardErrorPath: join(logs, 'stderr.log') }))
  await exec('/usr/bin/plutil', ['-convert', 'xml1', ownFile])
  const run = command => exec(join(home, '.local/bin/planloom'), [command], {
    env: { ...env, PLANLOOM_HOME: app }, cwd: release, timeout: 55_000,
  }).then(result => ({ exit: 0, output: result.stdout.trim() }), error => ({ exit: error.code, output: error.stdout.trim() || error.stderr.trim() }))
  try {
    const before = await run('status')
    const start = await run('start')
    if (start.exit !== 0) {
      for (const name of ['stdout.log', 'stderr.log']) {
        const output = await readFile(join(logs, name), 'utf8').catch(() => '')
        await writeFile('/tmp/planloom-11-evidence/installed-cli-' + name, output)
      }
      throw new Error(start.output)
    }
    const ready = await run('status')
    const address = 'http://127.0.0.1:' + port
    const read = async path => {
      const response = await fetch(address + path, { headers: { 'Sec-Fetch-Site': 'same-origin' }, signal: AbortSignal.timeout(10_000) })
      if (!response.ok) throw new Error(path + ' ' + response.status)
      return (await response.json()).data
    }
    const [health, runtime, space] = await Promise.all([read('/api/health'), read('/api/settings/runtime'), read('/api/settings/planning-space')])
    const stop = await run('stop')
    const after = await run('status')
    const summarize = ({ exit, output }) => [exit, output.split('\n')[0].replace(/PID \d+/, 'PID <进程>')]
    console.log(JSON.stringify({
      missingNode: [missingNode.status, code(missingNode.stderr)], conflict: [conflict.code, code(conflict.stderr)],
      install: [installed.status, installed.stdout.includes('已安装 Planloom 到 ' + app)],
      upgrade: [upgraded.status, firstRelease !== newRelease, await readFile(join(app, 'config.json'), 'utf8') === config],
      testClock: [rejectedClock.status, code(rejectedClock.stderr)], cli: {
        before: summarize(before), start: summarize(start), status: summarize(ready), stop: summarize(stop), after: summarize(after),
        logs: ready.output.includes('日志：' + logs), samePid: ready.output.includes('PID ' + health.pid),
      }, web: { ready: health.status, processKind: runtime.processKind, launchMode: runtime.launchMode,
        matchingPid: runtime.pid === health.pid, space: space.database.path === join(workspace, 'planloom.db'),
      },
    }, null, 2))
  } finally {
    const current = await exec('/bin/launchctl', ['print', ownTarget]).catch(() => undefined)
    if (current?.stdout.includes(ownFile)) await exec('/bin/launchctl', ['bootout', ownTarget])
  }
})
