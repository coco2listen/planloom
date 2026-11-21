import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { appendFile } from 'node:fs/promises'
import { createInterface } from 'node:readline'
import type { IsolatedInstance } from './instance.ts'

type Item = {
  type: string; text?: string; server?: string; tool?: string; status?: string; exitCode?: number;
  result?: { structuredContent?: { outcome?: string } }; command?: string;
}
type Message = {
  id?: number | string; method?: string; result?: { thread?: { id: string } };
  error?: { message: string }; params?: {
    serverName?: string; message?: string; requestedSchema?: { properties?: Record<string, unknown> };
    item?: Item; turn?: { status: string }; _meta?: { codex_approval_kind?: string; tool_name?: string };
  };
}

export async function approvalTurn(options: {
  service: IsolatedInstance; cwd: string; executable: string; prompt: string;
  approvedTool: 'update_goal' | 'replace_draft'; trace: string;
}) {
  const { service, cwd, executable, prompt, approvedTool, trace } = options
  const child = spawn(executable, ['app-server', '--stdio'], { cwd, env: service.env, stdio: ['pipe', 'pipe', 'ignore'] })
  const read = createInterface({ input: child.stdout })
  const exit = once(child, 'exit')
  const timer = setTimeout(() => child.kill('SIGKILL'), 240_000)
  const send = (message: object) => child.stdin.write(JSON.stringify(message) + '\n')
  let sessionId: string | undefined
  let status: string | undefined
  let approved = false
  const seen: Item[] = []
  try {
    send({ id: 1, method: 'initialize', params: { clientInfo: { name: 'planloom-s4-approval', version: '1.0.0' } } })
    for await (const line of read) {
      const message = JSON.parse(line) as Message
      await appendFile(trace, line + '\n', { mode: 0o600 })
      if (message.error && message.id !== undefined) throw new Error('Codex app-server ' + message.error.message)
      if (message.method && message.id !== undefined) {
        if (message.method === 'mcpServer/elicitation/request') {
          const params = message.params
          const accept: boolean = !approved && params?.serverName === 'planloom' &&
            params._meta?.codex_approval_kind === 'mcp_tool_call' && params._meta.tool_name === approvedTool
          approved ||= accept
          const fields = params?.requestedSchema?.properties
          const result = accept ? { action: 'accept', content: fields?.decision ? { decision: 'approve' } : {} }
            : { action: 'decline' }
          await appendFile(trace, JSON.stringify({ localResponse: message.id, result }) + '\n', { mode: 0o600 })
          send({ id: message.id, result })
        } else {
          send({ id: message.id, error: { code: -32601, message: 'Unexpected request in isolated MCP approval evaluation' } })
        }
        continue
      }
      if (message.id === 1) {
        send({ method: 'initialized' })
        send({ id: 2, method: 'thread/start', params: { cwd, sandbox: 'workspace-write', approvalPolicy: 'on-request' } })
      }
      if (message.id === 2) {
        sessionId = message.result?.thread?.id
        if (!sessionId) throw new Error('Codex app-server 未启动会话')
        send({ id: 3, method: 'turn/start', params: { threadId: sessionId, input: [{ type: 'text', text: prompt }] } })
      }
      if (message.method === 'item/completed' && message.params?.item) seen.push(message.params.item)
      if (message.method === 'turn/completed') {
        status = message.params?.turn?.status
        break
      }
    }
  } finally {
    clearTimeout(timer)
    child.stdin.end()
    child.kill('SIGTERM')
    await exit
  }
  if (!sessionId || status !== 'completed') throw new Error('Codex 审批会话未完成，证据在 ' + trace)
  return {
    sessionId, approved, calls: seen.filter(item => item.type === 'mcpToolCall'), commands: seen.filter(item => item.type === 'commandExecution'),
    answer: seen.filter(item => item.type === 'agentMessage').at(-1)?.text,
  }
}
