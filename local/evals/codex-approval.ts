import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { appendFile } from 'node:fs/promises'
import { createInterface } from 'node:readline'
import type { IsolatedInstance } from './instance.ts'

type Item = {
  type: string; text?: string; server?: string; tool?: string; status?: string; exitCode?: number;
  arguments?: unknown;
  result?: { structuredContent?: { outcome?: string; data?: unknown } }; command?: string;
}
type Message = {
  id?: number | string; method?: string; result?: { thread?: { id: string } };
  error?: { message: string }; params?: {
    serverName?: string; message?: string; requestedSchema?: { properties?: Record<string, unknown> };
    item?: Item; threadId?: string; turn?: { id: string; status: string };
    _meta?: { codex_approval_kind?: string; tool_name?: string; tool_params?: unknown };
  };
}

type Client = { service: IsolatedInstance; cwd: string; executable: string }
type Turn = {
  prompt: string; trace: string; approvedTool?: 'update_goal' | 'create_day_plan' | 'create_goal';
  authorizeArguments?: (input: unknown) => boolean;
  observeApproval?: (tool: string | undefined, input: unknown) => void;
}
type Approval = { server?: string; tool?: string; accepted: boolean }
type TurnResult = {
  sessionId: string; turnId: string; approved: boolean; approvals: Approval[]; calls: Item[]; commands: Item[]; answer?: string;
}

export async function approvalTurn({ prompt, trace, approvedTool, authorizeArguments, observeApproval, ...client }: Client & Turn) {
  const [result] = await approvalTurns(client, [{ prompt, trace, approvedTool, authorizeArguments, observeApproval }])
  return result
}

export async function approvalTurns(
  { service, cwd, executable }: Client,
  turns: readonly [Turn, ...Turn[]],
  afterTurn?: (result: TurnResult, index: number) => Promise<void>,
) {
  const child = spawn(executable, ['app-server', '--stdio'], { cwd, env: service.env, stdio: ['pipe', 'pipe', 'ignore'] })
  const read = createInterface({ input: child.stdout })
  const exit = once(child, 'exit')
  const timer = setTimeout(() => child.kill('SIGKILL'), 240_000).unref()
  const send = (message: object) => child.stdin.write(JSON.stringify(message) + '\n')
  const results: TurnResult[] = []
  let sessionId: string | undefined
  let turn = turns[0]
  let approvals: Approval[] = []
  let seen: Item[] = []
  const startTurn = () => {
    timer.refresh()
    send({ id: 3 + results.length, method: 'turn/start', params: {
      threadId: sessionId, input: [{ type: 'text', text: turn.prompt }],
    } })
  }
  try {
    send({ id: 1, method: 'initialize', params: { clientInfo: { name: 'planloom-s4-approval', version: '1.0.0' } } })
    for await (const line of read) {
      const message = JSON.parse(line) as Message
      await appendFile(turn.trace, line + '\n', { mode: 0o600 })
      if (message.error && message.id !== undefined) throw new Error('Codex app-server ' + message.error.message)
      if (message.method && message.id !== undefined) {
        if (message.method === 'mcpServer/elicitation/request') {
          const params = message.params
          if (params?.serverName === 'planloom' && params._meta?.codex_approval_kind === 'mcp_tool_call') {
            turn.observeApproval?.(params._meta.tool_name, params._meta.tool_params)
          }
          const accept: boolean = turn.approvedTool !== undefined && !approvals.some(item => item.accepted) &&
            params?.serverName === 'planloom' && params._meta?.codex_approval_kind === 'mcp_tool_call' &&
            params._meta.tool_name === turn.approvedTool && (turn.authorizeArguments?.(params._meta.tool_params) ?? true)
          approvals.push({ server: params?.serverName, tool: params?._meta?.tool_name, accepted: accept })
          const fields = params?.requestedSchema?.properties
          const result = accept ? { action: 'accept', content: fields?.decision ? { decision: 'approve' } : {} }
            : { action: 'decline' }
          await appendFile(turn.trace, JSON.stringify({ localResponse: message.id, result }) + '\n', { mode: 0o600 })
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
        startTurn()
      }
      if (message.method === 'item/completed' && message.params?.item) seen.push(message.params.item)
      if (message.method === 'turn/completed') {
        const completed = message.params?.turn
        if (!sessionId || message.params?.threadId !== sessionId || completed?.status !== 'completed') {
          throw new Error('Codex 审批会话未完成，证据在 ' + turn.trace)
        }
        const result = {
          sessionId: message.params.threadId, turnId: completed.id, approved: approvals.some(item => item.accepted), approvals,
          calls: seen.filter(item => item.type === 'mcpToolCall'),
          commands: seen.filter(item => item.type === 'commandExecution'),
          answer: seen.filter(item => item.type === 'agentMessage').at(-1)?.text,
        }
        await afterTurn?.(result, results.length)
        results.push(result)
        if (results.length === turns.length) return results
        turn = turns[results.length]
        approvals = []
        seen = []
        startTurn()
      }
    }
    throw new Error('Codex 审批会话提前退出，证据在 ' + turn.trace)
  } finally {
    clearTimeout(timer)
    child.stdin.end()
    child.kill('SIGTERM')
    await exit
  }
}
