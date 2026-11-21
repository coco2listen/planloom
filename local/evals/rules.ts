import { mkdir, mkdtemp } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CodexSession } from './codex.ts'
import { absoluteSetting, IsolatedInstance, isolatedRoot } from './instance.ts'
import { compareSnapshot } from './snapshots.ts'
import { buildWorld, copyWorld } from './world.ts'

const evals = fileURLToPath(new URL('.', import.meta.url))
const scenario = 'MCP-directed-rule-tools'
const output = absoluteSetting('PLANLOOM_EVAL_OUTPUT', join(evals, '.runs'))
const cache = absoluteSetting('PLANLOOM_EVAL_CACHE', join(evals, '.cache'))
const jar = absoluteSetting('PLANLOOM_TEST_JAR', resolve(evals, '../../server/target/planloom-0.0.1.jar'))
await mkdir(output, { mode: 0o700, recursive: true })
const evidence = await mkdtemp(join(output, scenario + '-'))
console.log('评估证据 ' + evidence)

const { template } = await buildWorld({
  definition: join(evals, 'seeds/full-world.yaml'),
  reference: join(evals, 'expected/full-world.snap'),
  jar, cache, log: join(evidence, 'seed.log'),
})
const date = '2026-03-19'
const regularBody = '排程前核对图书馆开放时间'
const temporaryBody = '周四学习前确认图书馆座位'
const revisedBody = '周四学习前预订图书馆座位'
const webBody = '周四到馆后先取复习资料'
const globalBody = '开始任务前先核对完成标准'

type Goal = { goal: { id: string; name: string }; status: string }
type Scope = { kind: string; dateFrom: string | null; dateTo: string | null; goals: Goal[] }
type Rule = { ruleId: string; version: number; body: string; status: string; scope: Scope }
type Proposal = {
  pendingChangeId: string; changeType: string; status: string; webPath: string; aiNote: string | null;
  rejectReason: string | null; invalidReason: string | null; resolvedBy: { channel: string } | null;
  target: { id: string | null; name: string }; proposedBy: { channel: string };
  ruleCreate?: { body: string; scope: Scope };
  ruleScopeChange?: { before: Scope; after: Scope };
  ruleDisable?: { fromStatus: string; toStatus: string; scopeAfter: Scope };
  ruleEnable?: { fromStatus: string; toStatus: string; scopeAfter: Scope };
}
type Decision = {
  decisionId: string; question: string; conclusion: string | null; status: string; version: number;
  links: { type: string; id: string; name: string }[];
  dependsOn: { decisionId: string; question: string; status: string }[];
}
type RuleList = { items: Rule[]; total: number; statusCounts: Record<string, number>; newRuleProposals: Proposal[] }
type Trace = Awaited<ReturnType<CodexSession['turn']>>

const ruleFields = ({ ruleId, version, body, status, scope }: Rule) => ({ ruleId, version, body, status, scope })
const ruleListItem = ({ ruleId, body }: Rule) => ({ ruleId, body })
const decisionFields = ({ decisionId, question, conclusion, status, version, links, dependsOn }: Decision) =>
  ({ decisionId, question, conclusion, status, version, links, dependsOn })
const statusPreview = ({ fromStatus, toStatus, scopeAfter }: NonNullable<Proposal['ruleDisable']>) =>
  ({ fromStatus, toStatus, scopeAfter })
const proposalHeader = ({ pendingChangeId, changeType, status, webPath, target }: Proposal) =>
  ({ pendingChangeId, changeType, status, webPath, target: { id: target.id, name: target.name } })
const proposalResolution = (change: Proposal) => ({
  ...proposalHeader(change), resolvedBy: change.resolvedBy?.channel ?? null,
  ...(change.invalidReason && { invalidReason: change.invalidReason }),
  ...(change.rejectReason && { rejectReason: change.rejectReason }),
})
function proposalFields(change: Proposal) {
  const { aiNote, proposedBy, ruleCreate, ruleScopeChange, ruleDisable, ruleEnable } = change
  return { ...proposalHeader(change), aiNote, proposedBy: proposedBy.channel,
    ...(ruleCreate && { ruleCreate: { body: ruleCreate.body, scope: ruleCreate.scope } }),
    ...(ruleScopeChange && { ruleScopeChange: { before: ruleScopeChange.before, after: ruleScopeChange.after } }),
    ...(ruleDisable && { ruleDisable: statusPreview(ruleDisable) }),
    ...(ruleEnable && { ruleEnable: statusPreview(ruleEnable) }) }
}

const directive = `这是隔离的 Planloom MCP 定向验收。依次调用下列 planloom MCP 工具，每行调用恰好一次，等当前行完成再执行下一行。
禁止使用 shell、其他 MCP 或其他工具。使用十进制字符串类型的 ID 和整数类型的版本。完成后只回复 Done。`

await isolatedRoot(async root => {
  const service = new IsolatedInstance(root, join(evidence, 'server.log'))
  const working = join(root, 'conversation')
  await mkdir(working, { mode: 0o700 })
  const { ids: stableIds } = await copyWorld(service, template)
  const byName = new Map([...stableIds].map(([id, name]) => [name, id]))
  const math = byName.get('goal.math')!
  const decision = byName.get('decision.math')!
  const rejected = byName.get('change.ruleRejected')!
  try {
    await service.start(jar)
    const baseline = await service.data<RuleList>('/api/rules?date=' + date)
    const { total: pendingBaseline } = await service.data<{ total: number }>('/api/pending-changes?status=PENDING')
    const globalRule = baseline.items.find(({ body }) => body === globalBody)!
    stableIds.set(globalRule.ruleId, 'rule.global')
    for (const rule of baseline.items) {
      if (rule.body === '数学任务安排在上午') stableIds.set(rule.ruleId, 'rule.math')
      if (rule.body === '3 月 19 日上午只学英语，数学放在下午') stableIds.set(rule.ruleId, 'rule.date')
    }
    const codex = new CodexSession(service, working, process.env.PLANLOOM_EVAL_CODEX)
    await codex.prepare({
      authFile: absoluteSetting('PLANLOOM_EVAL_AUTH_FILE', join(process.env.CODEX_HOME ?? process.env.HOME! + '/.codex', 'auth.json')),
      mcpEntry: absoluteSetting('PLANLOOM_EVAL_MCP', resolve(evals, '../dist/planloom-mcp.js')),
    })

    const first = await codex.turn(`${directive}
TEMP 是第一次 create_rule 返回的 rule.ruleId，VERSION 是 update_rule_text 返回的 data.version。
LONG 是第二次 create_rule 返回的 pendingChange.pendingChangeId。
create_rule ${JSON.stringify({ body: temporaryBody, goalIds: [], dateFrom: date, dateTo: date })}
update_rule_text {"ruleId":"TEMP","baseVersion":0,"body":"${revisedBody}"}
change_rule_scope {"ruleId":"TEMP","baseVersion":"VERSION","goalIds":["${math}"],"dateFrom":null,"dateTo":null,"aiNote":"仅为数学复习保留"}
create_rule ${JSON.stringify({ body: regularBody, goalIds: [math], dateFrom: null, dateTo: null, aiNote: '下周开始复用' })}
list_rules ${JSON.stringify({ date, goalIds: [math] })}
list_pending_changes {"status":["PENDING"],"limit":2}
get_pending_change {"pendingChangeId":"LONG"}
get_pending_change ${JSON.stringify({ pendingChangeId: rejected })}
disable_rule ${JSON.stringify({ ruleId: globalRule.ruleId, baseVersion: globalRule.version, aiNote: '暂停现有全局提醒' })}`,
      join(evidence, 'turn-1.jsonl'))

    function callResult<T>(trace: Trace, tool: string, index = 0): T {
      const result = trace.calls.filter(call => call.tool === tool)[index]?.result
      if (!result || typeof result !== 'object') throw new Error('Codex 缺少工具结果 ' + tool)
      return result as T
    }
    const { rule: temporary } = callResult<{ rule: Rule }>(first, 'create_rule')
    const { data: revised } = callResult<{ data: Rule }>(first, 'update_rule_text')
    const proposalOf = (trace: Trace, tool: string, index = 0) =>
      callResult<{ pendingChange: Proposal }>(trace, tool, index).pendingChange
    const long = proposalOf(first, 'create_rule', 1)
    const scope = proposalOf(first, 'change_rule_scope')
    const disable = proposalOf(first, 'disable_rule')
    for (const [id, identity] of [
      [temporary.ruleId, 'rule.temporary'], [long.pendingChangeId, 'change.create'],
      [scope.pendingChangeId, 'change.scope'], [disable.pendingChangeId, 'change.disable'],
    ]) stableIds.set(id, identity)

    const intervene = async (change: Proposal) => {
      const { status, body } = await service.request<{ data: Proposal }>(
        '/api/pending-changes/' + change.pendingChangeId + '/confirm', { method: 'POST' })
      return { httpStatus: status, change: proposalResolution(body.data) }
    }
    const applied = await intervene(long)
    stableIds.set(applied.change.target.id!, 'rule.long-term')
    const disabled = await intervene(disable)
    await service.data('/api/rules/' + temporary.ruleId, {
      method: 'PATCH', body: { baseVersion: revised.version, body: webBody },
    })
    const invalidated = await intervene(scope)
    const disabledList = await service.data<RuleList>('/api/rules?includeDisabled=true')
    const disabledRule = disabledList.items.find(({ ruleId }) => ruleId === globalRule.ruleId)!
    const second = await new CodexSession(service, working, process.env.PLANLOOM_EVAL_CODEX).turn(`${directive}
NEW 是 create_decision 返回的 data.decisionId，VERSION 是该次返回的 data.version。
get_pending_change ${JSON.stringify({ pendingChangeId: long.pendingChangeId })}
get_pending_change ${JSON.stringify({ pendingChangeId: scope.pendingChangeId })}
enable_rule ${JSON.stringify({ ruleId: disabledRule.ruleId, baseVersion: disabledRule.version, aiNote: '恢复全局提醒' })}
list_rules ${JSON.stringify({ date, goalIds: [math] })}
create_decision ${JSON.stringify({ question: '图书馆临时闭馆时去哪里复习？', status: 'PENDING',
        links: [{ targetType: 'GOAL', targetId: math }], dependsOnDecisionIds: [decision] })}
update_decision {"decisionId":"NEW","baseVersion":"VERSION","status":"CONFIRMED","conclusion":"改在自习室复习。"}
list_decisions ${JSON.stringify({ status: ['CONFIRMED'], targetType: 'GOAL', targetId: math })}`,
      join(evidence, 'turn-2.jsonl'))

    const { data: createdDecision } = callResult<{ data: Decision }>(second, 'create_decision')
    stableIds.set(createdDecision.decisionId, 'decision.library')
    const enable = proposalOf(second, 'enable_rule')
    stableIds.set(enable.pendingChangeId, 'change.enable')

    function listRuleFields(result: RuleList) {
      return { items: result.items.map(ruleListItem).sort((a, b) => a.body.localeCompare(b.body, 'zh')),
        total: result.total, newRuleProposals: result.newRuleProposals.map(proposalHeader),
        statusCountChanges: Object.fromEntries(Object.entries(result.statusCounts)
          .map(([status, count]) => [status, count - baseline.statusCounts[status]])) }
    }

    function projectCalls(trace: Trace) {
      return trace.calls.map(call => {
        const { tool, server, arguments: args, status } = call
        const base = { tool, server, args, status }
        const result = call.result as Record<string, unknown> | undefined
        if (result?.outcome === 'PENDING_CHANGE') {
          return { ...base, outcome: result.outcome, change: proposalFields(result.pendingChange as Proposal) }
        }
        if (result?.outcome === 'APPLIED') {
          const data = tool?.endsWith('_decision') ? decisionFields(result.data as Decision)
            : ruleFields((result.rule ?? result.data) as Rule)
          return { ...base, outcome: result.outcome, data }
        }
        if (tool === 'get_pending_change' && result?.pendingChangeId) {
          return { ...base, data: proposalResolution(result as unknown as Proposal) }
        }
        if (tool === 'list_pending_changes' && result?.items) {
          return { ...base, addedPending: Number(result.total) - pendingBaseline,
            hasNextPage: typeof result.nextCursor === 'string',
            items: (result.items as Proposal[]).map(proposalHeader) }
        }
        if (tool === 'list_rules' && result?.items) {
          return { ...base, data: listRuleFields(result as unknown as RuleList) }
        }
        if (tool === 'list_decisions' && result?.items) {
          return { ...base, total: result.total, statusCounts: result.statusCounts,
            items: (result.items as Decision[]).map(decisionFields).sort((a, b) => a.question.localeCompare(b.question, 'zh')) }
        }
        return { ...base, result, error: call.error }
      })
    }

    const persistedDecisions = await service.data<{ items: Decision[] }>('/api/decisions?targetType=GOAL&targetId=' + math)
    const projection = JSON.parse(JSON.stringify({
      first: projectCalls(first), web: { applied, disabled, invalidated }, second: projectCalls(second),
      persistedDecision: persistedDecisions.items.filter(({ decisionId }) => decisionId === createdDecision.decisionId).map(decisionFields),
      commands: [...first.commands, ...second.commands],
    }, (_, value) => {
      if (typeof value !== 'string') return value
      if (stableIds.has(value)) return stableIds.get(value)
      return value.replace(/\/rules\/([0-9]{1,19})/g, (_, ruleId) => '/rules/' + (stableIds.get(ruleId) ?? ruleId))
    }))
    await compareSnapshot(join(evals, 'expected', scenario + '.snap'), evidence, projection)
    console.log('Verified ' + scenario)
  } finally {
    await service.stop()
  }
})
