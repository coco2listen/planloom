import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, open, readFile, realpath, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

export async function testJar() {
  const jar = process.env.PLANLOOM_TEST_JAR
  if (!jar) throw new Error('请用 npm run verify -- e2e 构建测试服务，或设置 PLANLOOM_TEST_JAR')
  const path = await realpath(jar)
  if (!(await stat(path)).isFile()) throw new Error('PLANLOOM_TEST_JAR 必须指向服务 JAR 文件')
  return path
}

async function stop(child: ChildProcess) {
  if (!child.pid || child.exitCode !== null || child.signalCode !== null) return
  const exited = once(child, 'exit')
  child.kill('SIGTERM')
  const stopped = await Promise.race([exited.then(() => true), delay(5000, false, { ref: false })])
  if (!stopped) {
    child.kill('SIGKILL')
    await exited
  }
}

export async function withIsolatedService<T>(
  jar: string, log: string, use: (service: { url: string; directory: string }) => Promise<T>,
) {
  const directory = await mkdtemp(join(await realpath(tmpdir()), 'planloom-test-'))
  try {
    const java = process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin/java') : 'java'
    let child: ChildProcess | undefined
    try {
      const output = await open(log, 'w', 0o600)
      try {
        child = spawn(java, [
          '--enable-native-access=ALL-UNNAMED',
          '-Duser.home=' + directory,
          '-Djava.io.tmpdir=' + directory,
          '-jar', jar,
          '--server.address=127.0.0.1',
          '--server.port=0',
          '--spring.datasource.url=jdbc:sqlite:' + join(directory, 'Planloom', 'planloom.db'),
          '--planloom.notification.executable=/dev/null',
        ], {
          cwd: directory,
          env: { PATH: process.env.PATH, HOME: directory, TMPDIR: directory },
          stdio: ['ignore', output.fd, output.fd],
        })
        await once(child, 'spawn')
      } finally {
        await output.close()
      }
      const deadline = Date.now() + 30_000
      while (Date.now() < deadline && child.exitCode === null && child.signalCode === null) {
        const startup = await readFile(log, 'utf8')
        const port = startup.match(/Tomcat started on port (\d+)/)?.[1]
        if (port) {
          const url = 'http://127.0.0.1:' + port
          const response = await fetch(url + '/api/health', { signal: AbortSignal.timeout(1000) }).catch(() => undefined)
          if (response?.ok) {
            const { data } = await response.json()
            if (data.service !== 'planloom' || data.pid !== child.pid || data.status !== 'UP') {
              throw new Error('服务健康状态或进程身份与本次隔离实例不符')
            }
            return await use({ url, directory })
          }
        }
        await delay(100)
      }
      throw new Error('隔离服务启动失败，日志在 ' + log)
    } finally {
      if (child) await stop(child)
    }
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}
