import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'

export async function withPublicationBreakpoint<T>(port: number | undefined, mode: string,
  action: (checkpoint: { pause: () => Promise<void>; proceed: () => void; release: () => Promise<void> }) => Promise<T>) {
  if (!port) throw new Error('缺少隔离进程的调试端口')
  const debuggerFile = fileURLToPath(new URL('../../server/src/test/runtime/SnapshotPublicationBreakpoint.java', import.meta.url))
  const java = process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin/java') : 'java'
  const listener = spawn(java, ['--add-modules', 'jdk.jdi', debuggerFile, String(port), mode],
    { stdio: ['pipe', 'pipe', 'inherit'] })
  const exited = once(listener, 'exit')
  const messages = createInterface({ input: listener.stdout })[Symbol.asyncIterator]()
  const readMessage = async (expected: string) => {
    if ((await messages.next()).value !== expected) throw new Error('未命中快照测试检查点 ' + mode)
  }
  const release = async () => {
    listener.stdin.end()
    await exited
  }
  try {
    await readMessage('ARMED')
    return await action({
      pause: () => readMessage('PAUSED'),
      proceed: () => listener.stdin.write('next\n'),
      release,
    })
  } finally {
    await release()
  }
}
