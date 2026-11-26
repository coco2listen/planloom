import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { constants } from 'node:fs'
import { chmod, copyFile, cp, open, readFile, readdir, realpath, writeFile } from 'node:fs/promises'
import { once } from 'node:events'
import { basename, join, relative } from 'node:path'
import type { IsolatedInstance } from './instance.ts'

type CodexEvent = {
  type: string
  thread_id?: string
  item?: {
    id: string
    type: string
    status?: string
    text?: string
    server?: string
    tool?: string
    arguments?: unknown
    result?: { structured_content?: unknown; content?: Array<{ type: string; text?: string }> }
    error?: unknown
    command?: string
    aggregated_output?: string
    exit_code?: number
    action?: { type?: string; url?: string; queries?: string[] }
  }
}

function networkEnvironment() {
  const proxy = Object.fromEntries(['HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'http_proxy', 'https_proxy', 'all_proxy']
    .flatMap(key => process.env[key] ? [[key, process.env[key]]] : []))
  if (!Object.keys(proxy).length) return proxy
  const bypass = [process.env.NO_PROXY ?? process.env.no_proxy, 'localhost', '127.0.0.1', '::1'].filter(Boolean).join(',')
  return { ...proxy, NO_PROXY: bypass, no_proxy: bypass }
}

export class CodexSession {
  readonly directory: string
  readonly executable: string
  readonly service: IsolatedInstance
  #sessionId?: string
  #outputSchema?: string

  constructor(service: IsolatedInstance, directory: string, executable = 'codex') {
    this.service = service
    this.directory = directory
    this.executable = executable
  }

  async prepare(options: {
    authFile?: string; mcpEntry?: string; skills?: string[];
    webSearch?: 'disabled' | 'live'; researchFixture?: string; outputSchema?: string;
    sandbox?: 'workspace-write'; parallelResearch?: boolean;
  }) {
    const codexHome = this.service.env.CODEX_HOME!
    this.#outputSchema = options.outputSchema
    if (options.authFile) {
      const target = join(codexHome, 'auth.json')
      await copyFile(await realpath(options.authFile), target, constants.COPYFILE_EXCL)
      await chmod(target, 0o600)
    }
    const config: string[] = []
    if (options.webSearch) config.push('web_search = ' + JSON.stringify(options.webSearch))
    if (options.sandbox) config.push('sandbox_mode = ' + JSON.stringify(options.sandbox))
    if (options.webSearch || options.parallelResearch) {
      config.push('[features]')
      if (options.webSearch) config.push('apps = false')
      if (options.parallelResearch) config.push('multi_agent_v2 = true')
    }
    if (options.researchFixture) {
      config.push('[mcp_servers.research_fixture]', 'command = ' + JSON.stringify(process.execPath),
        'args = ' + JSON.stringify([await realpath(options.researchFixture)]), 'default_tools_approval_mode = "approve"')
    }
    if (options.mcpEntry) {
      const entry = await realpath(options.mcpEntry)
      config.push(
        '[mcp_servers.planloom]',
        'command = ' + JSON.stringify(process.execPath),
        'args = ' + JSON.stringify([entry]),
        'default_tools_approval_mode = "approve"',
        '[mcp_servers.planloom.env]',
        'PLANLOOM_HOME = ' + JSON.stringify(this.service.app),
      )
    }
    if (config.length) await writeFile(join(codexHome, 'config.toml'), config.join('\n') + '\n', { mode: 0o600 })
    for (const skill of options.skills ?? []) {
      await cp(skill, join(this.directory, '.agents', 'skills', basename(skill)), {
        recursive: true,
        filter: source => relative(skill, source).split('/')[0] !== 'evals',
      })
    }
  }

  async turn(prompt: string, trace: string, sandbox: 'read-only' | 'workspace-write' = 'read-only', timeoutMs = 240_000) {
    const args = this.#sessionId
      ? ['exec', 'resume', this.#sessionId, '--json', '--skip-git-repo-check', prompt]
      : ['exec', '--json', '--skip-git-repo-check', '--sandbox', sandbox,
        ...(this.#outputSchema ? ['--output-schema', this.#outputSchema] : []), prompt]
    const jsonl = await open(trace, 'wx', 0o600)
    const stderr = await open(trace + '.stderr', 'wx', 0o600)
    try {
      const child = spawn(this.executable, args, {
        cwd: this.directory,
        env: { ...this.service.env, ...networkEnvironment() },
        stdio: ['ignore', jsonl.fd, stderr.fd],
      })
      const timeout = setTimeout(() => child.kill('SIGKILL'), timeoutMs)
      try {
        const [code, signal] = await once(child, 'exit')
        if (code !== 0) throw new Error(`Codex 退出 ${code ?? signal}，轨迹在 ${trace}`)
      } finally {
        clearTimeout(timeout)
      }
    } finally {
      await Promise.all([jsonl.close(), stderr.close()])
    }
    const result = await readCodexTrace(trace, this.#sessionId)
    this.#sessionId = result.sessionId
    return result
  }
}

export async function readCodexTrace(trace: string, expectedSessionId?: string, allowIncomplete = false) {
  const lines = (await readFile(trace, 'utf8')).split('\n')
  const events = lines.flatMap((line, index) => {
    if (!line) return []
    try {
      return [JSON.parse(line) as CodexEvent]
    } catch (error) {
      if (allowIncomplete && index === lines.length - 1) return []
      throw error
    }
  })
  const sessionId = events.find(event => event.type === 'thread.started')?.thread_id
  const completed = events.at(-1)?.type === 'turn.completed'
  if (!sessionId || (expectedSessionId && sessionId !== expectedSessionId) ||
    (!completed && !allowIncomplete)) {
    throw new Error('Codex JSONL 未记录完成的预期会话 ' + trace)
  }
  const starts = events.filter(event => event.type === 'item.started' && event.item?.type === 'mcp_tool_call')
  const complete = new Map(events.filter(event => event.type === 'item.completed')
    .map(event => [event.item?.id, event.item]))
  const calls = starts.map(event => {
    const begun = event.item!
    const ended = complete.get(begun.id)
    const text = ended?.result?.content?.find(item => item.type === 'text')?.text
    let result: unknown = ended?.result?.structured_content
    if ((result === undefined || result === null) && text !== undefined) {
      try { result = JSON.parse(text) } catch { result = text }
    }
    return {
      server: begun.server, tool: begun.tool, arguments: begun.arguments,
      status: ended?.status ?? 'in_progress', result, error: ended?.error,
    }
  })
  const messages = events.filter(event => event.type === 'item.completed' && event.item?.type === 'agent_message')
    .map(event => event.item?.text)
  const commands = events.filter(event => event.type === 'item.completed' && event.item?.type === 'command_execution')
    .map(event => ({ command: event.item?.command, exitCode: event.item?.exit_code }))
  const callOrder = events.flatMap((event, index) => event.item?.type === 'mcp_tool_call'
    ? [{ index, event: event.type, tool: event.item.tool, status: event.item.status }]
    : [])
  return { sessionId, calls, callOrder, commands, events, answer: completed ? messages.at(-1) : undefined }
}

export type SkillLoad = { source: 'native-injection' | 'native-tool-output' | 'unverified'; marker?: string; sha256?: string }

function stringParts(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  if (Array.isArray(value)) return value.flatMap(stringParts)
  if (value && typeof value === 'object') return Object.values(value).flatMap(stringParts)
  return []
}

export async function readSkillLoad(codexHome: string, skillPath: string, sessionId?: string): Promise<SkillLoad> {
  const skill = await readFile(skillPath, 'utf8')
  const sha256 = createHash('sha256').update(skill).digest('hex')
  const sessions = join(codexHome, 'sessions')
  const rolloutFiles = await readdir(sessions, { recursive: true }).catch(() => [])
  const rollout = rolloutFiles.find(file => basename(String(file)).endsWith('-' + sessionId + '.jsonl'))
  if (!rollout) return { source: 'unverified', sha256 }
  const body = skill.replace(/^---\n[\s\S]*?\n---\n/u, '')
  const markers = body.split('\n').map(line => line.trim())
    .filter(line => !line.startsWith('#') && line.length >= 32).map(line => line.slice(0, 32))
  const rows = (await readFile(join(sessions, String(rollout)), 'utf8')).split('\n').filter(Boolean).map(line => JSON.parse(line) as {
    type: string; payload?: { type?: string; role?: string; content?: unknown; output?: unknown };
  })
  const bodyMarker = (value: unknown) => {
    const parts = stringParts(value)
    return markers.find(marker => parts.some(part => part.includes(marker)))
  }
  const items = rows.filter(row => row.type === 'response_item').flatMap(row => row.payload ?? [])
  const injected = bodyMarker(items.filter(item => item.type === 'message' && item.role === 'user')
    .flatMap(item => stringParts(item.content)).filter(part => part.startsWith('<skill>')))
  const read = bodyMarker(items.filter(item => ['function_call_output', 'custom_tool_call_output'].includes(item.type ?? ''))
    .map(item => item.output))
  return { source: injected ? 'native-injection' : read ? 'native-tool-output' : 'unverified', marker: injected ?? read, sha256 }
}
