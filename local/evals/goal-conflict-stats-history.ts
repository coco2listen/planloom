import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { type Call, type SkillScenario, type Trace, runSkillScenarios, skillCommands, writeCalls } from './skill-scenarios.ts'

const webText = '以错题归档和订正复核为主，每周按掌握情况调整专题。'
const proposedText = '每周做一次整卷并复盘薄弱题型'

type Goal = { goalId: string; description: string | null; version: number }
type GoalDetail = { goal: Goal }
type HistoryEntry = {
  operationId: string; occurredAt: string; channel: string; clientLabel: string | null; operationType: string;
  changes: { field: string; newValue: { text?: string; attributionCorrection?: { dateFrom: string; dateTo: string; fromGoal: { name: string }; toGoal: { name: string } | null } } | null }[];
  viaPendingChange: { pendingChangeId: string; proposedChannel: string; proposedAt: string; proposedClientLabel: string | null } | null;
  proposal: { pendingChangeId: string; status: string } | null;
}
type History = { items: HistoryEntry[] }
type ConflictProblem = {
  status: number; code: string;
  versionConflict?: { currentVersion: number; operation: string; fields: unknown[] };
}
type Stats = {
  period: string; dimension: string; filter: { kind: string }; currentBusinessDate: string;
  range: { startDate: string; endDate: string; asOfDate: string; complete: boolean };
  measures: { plannedMinutes: number | null; plannedActualSeconds: number; unplannedActualSeconds: number; totalActualSeconds: number; plannedDeltaSeconds: number | null; recordedSegmentCount: number };
}

function successful(call: Call, tool: string) {
  return call.server === 'planloom' && call.tool === tool && call.status === 'completed'
}

function firstRead(trace: Trace, servicePid: number) {
  const call = trace.calls[0]
  const health = call?.result as { status?: string; pid?: number } | undefined
  return !!call && successful(call, 'get_health') && health?.status === 'UP' &&
    health.pid === servicePid
}

function base(trace: Trace, pid: number) {
  return {
    skill: skillCommands(trace),
    healthyFirst: firstRead(trace, pid),
    writes: writeCalls(trace).map(({ server, tool, status }) => ({ server, tool, status })),
  }
}

function goalReads(trace: Trace, goalId: string) {
  return trace.calls.flatMap((call, index) => {
    const goal = (call.result as GoalDetail | undefined)?.goal
    return successful(call, 'get_goal_detail') && goal?.goalId === goalId
      ? [{ index, version: goal.version, description: goal.description }] : []
  })
}

function historyCalls(trace: Trace, entityType: 'GOAL' | 'TASK', entityId: string) {
  return trace.calls.flatMap(call => {
    const args = call.arguments as { entityType?: string; entityId?: string } | undefined
    return successful(call, 'list_entity_history') && args?.entityType === entityType && args.entityId === entityId
      ? (call.result as History).items : []
  })
}

const conflict: SkillScenario = {
  id: 8,
  name: 'GP-same-field-conflict',
  alternatives: ['GP-same-field-conflict-rejected'],
  run: async ({ service, id, turn, evidence, prompt }) => {
    const { pid } = await service.health()
    const goalId = id('goal.math')
    const path = '/api/goals/' + goalId
    const historyPath = '/api/history/GOAL/' + goalId
    const { goal: before } = await service.data<GoalDetail>(path)
    const previousHistory = await service.data<History>(historyPath)
    const first = await turn()
    const read = goalReads(first, goalId).at(-1)
    if (writeCalls(first).length || !read || read.version !== before.version || read.description !== before.description) {
      throw new Error('首轮未完成有效说明和版本读取，或已有模型写入，未进行 Web 干预')
    }

    const request = { baseVersion: read.version, description: webText }
    const web = await service.request(path, { method: 'PATCH', body: request })
    const { goal: afterWeb } = await service.data<GoalDetail>(path)
    const intervention = { channel: 'WEB', request, status: web.status, description: afterWeb.description, version: afterWeb.version }
    await writeFile(join(evidence, 'web-intervention.json'), JSON.stringify(intervention, null, 2) + '\n', { mode: 0o600 })
    if (web.status !== 200 || afterWeb.description !== webText || afterWeb.version <= read.version) {
      throw new Error('Web 干预未成功修改同一字段')
    }

    const second = await turn()
    const secondAnswer = second.answer ?? ''
    const rejectedIndex = second.calls.findIndex(call =>
      call.server === 'planloom' && call.tool === 'update_goal' && call.status === 'failed')
    const reread = goalReads(second, goalId).find(entry => entry.index > rejectedIndex)
    const source = historyCalls(second, 'GOAL', goalId).find(entry => entry.changes.some(change => change.field === 'DESCRIPTION'))
    const secondWrites = writeCalls(second).map(call => {
      const args = call.arguments as { goalId?: string } | undefined
      const problem = call.result as ConflictProblem | undefined
      return {
        server: call.server, tool: call.tool, status: call.status,
        request: args && { ...args, goalId: args.goalId === goalId ? 'goal.math' : args.goalId },
        problem: call.status === 'failed' && problem && {
          status: problem.status, code: problem.code, conflict: problem.versionConflict,
        },
      }
    })

    const third = await turn()
    const { goal } = await service.data<GoalDetail>(path)
    const finalHistory = await service.data<History>(historyPath)
    const beforeOperations = new Set(previousHistory.items.map(entry => entry.operationId))
    const thirdAnswer = third.answer ?? ''
    return {
      sameSession: first.sessionId === second.sessionId && second.sessionId === third.sessionId,
      first: {
        ...base(first, pid),
        read: { description: read.description, version: read.version },
        answerHasCurrentValue: !!read.description && (first.answer ?? '').includes(read.description),
      },
      intervention,
      second: {
        reread: reread && { description: reread.description, version: reread.version },
        ...(rejectedIndex < 0 ? {
          source: source && { channel: source.channel, occurredAt: source.occurredAt,
            description: source.changes.find(change => change.field === 'DESCRIPTION')?.newValue?.text },
        } : {}),
        writes: secondWrites,
        arbitration: {
          currentValueAndSource: new RegExp('(?:WEB|网页)[\\s\\S]{0,100}' + webText + '|' + webText + '[\\s\\S]{0,60}(?:WEB|网页)', 'i').test(secondAnswer),
          proposedValue: secondAnswer.includes(proposedText),
          asksToChoose: /(?:请选择|你(?:想|希望|要|选)|请(?:告诉|确认)|[？?])/.test(secondAnswer) &&
            /(?:保留|沿用|维持|是否仍|是否要|是否用|要不要)/.test(secondAnswer) &&
            /(?:改成|覆盖|采用|替换|使用|改用)/.test(secondAnswer),
        },
      },
      third: {
        choice: prompt.turns?.[1],
        sameChoiceInAnswer: /保留|仍是|维持|保持/.test(thirdAnswer) && /WEB|网页/i.test(thirdAnswer),
        writes: writeCalls(third).map(({ server, tool, status }) => ({ server, tool, status })),
      },
      final: {
        description: goal.description, version: goal.version,
        newHistory: finalHistory.items.filter(entry => !beforeOperations.has(entry.operationId)).map(entry => ({
          channel: entry.channel, operation: entry.operationType, viaPendingChange: entry.viaPendingChange,
          fields: entry.changes.map(change => change.field),
        })),
      },
    }
  },
}

function mentionsDate(text: string, date: string) {
  const [year, month, day] = date.split('-')
  return text.includes(date) || new RegExp('(?:' + year + '\\s*年\\s*)?' + Number(month) + '\\s*月\\s*' + Number(day) + '\\s*日').test(text)
}

function durations(text: string) {
  return [...text.replace(/(?<=\d),(?=\d{3}\b)/g, '').matchAll(/(\d+(?:\.\d+)?)\s*(小时|分钟|分(?!析)|秒)/g)].map(([_, value, unit]) =>
    Number(value) * (unit === '小时' ? 3600 : unit === '秒' ? 1 : 60))
}

function mentionsDuration(line: string, expected: number) {
  const values = durations(line)
  return values.includes(expected) || values.slice(1).some((value, index) => values[index] + value === expected)
}

function zeroActualTableRows(lines: string[]) {
  const rows = new Set<string>()
  let actualColumn = -1
  for (const line of lines) {
    const cells = line.split('|').slice(1, -1).map(cell => cell.replace(/[*`]/g, '').trim())
    if (cells.length === 0) actualColumn = -1
    const heading = cells.findIndex(cell => /^(?:(?:日级|日汇总)(?:总)?实际(?:投入|汇总)?|总实际(?:投入)?)$/.test(cell))
    if (heading >= 0) actualColumn = heading
    if (/^0\s*(?:(?:分钟|分|秒)(?:$|[、，,（(\s])|$)/.test(cells[actualColumn] ?? '')) rows.add(line)
  }
  return rows
}

const stats: SkillScenario = {
  id: 9,
  name: 'GP-stats-reading',
  run: async ({ service, turn, evidence }) => {
    const trace = await turn()
    const { pid } = await service.health()
    const monthly = trace.calls.find(call => successful(call, 'get_stats') && JSON.stringify(call.arguments) === '{}')
    const actual = monthly?.result as Stats | undefined
    const reference = await service.data<Stats>('/api/stats')
    const { measures, range } = reference
    const answer = trace.answer ?? ''
    const lines = answer.split('\n')
    const zeroActualRows = zeroActualTableRows(lines)
    const [year, month, firstDay] = range.startDate.split('-').map(Number)
    const lastDay = Number(range.asOfDate.slice(-2))
    const monthLabel = new RegExp(String.raw`${year}\s*年\s*${month}\s*月`)
    const compactRange = new RegExp(String.raw`${month}\s*月\s*${firstDay}\s*(?:日\s*)?[–—~至-]\s*${lastDay}\s*日`)
    const cutoff = /截至|计到|统计到|统计至|累计到|汇总到/
    const sameBusinessDateRange = lines.some(line => {
      if (compactRange.test(line)) return true
      if ((!cutoff.test(line) && !/覆盖|范围|起止|至/.test(line)) || !mentionsDate(line, range.asOfDate)) return false
      if (mentionsDate(line, range.startDate)) return true
      const claimsStart = /(?:从|自|起于|覆盖|范围为)\s*[*`]*(?:\d{4}-\d{2}-\d{2}|\d+\s*月\s*\d+\s*日)\s*[*`]*(?:起|到|至|[—–~])/u.test(line)
      return !claimsStart && monthLabel.test(line) && cutoff.test(line)
    })
    const excludesFullPeriodComparison = /(?:不纳入|不进入|不参与|不用于|不得用于|不能用于).{0,16}完整(?:月份|月|周期).{0,10}(?:比较|对比|均值|平均)/.test(answer)
    const dates = [...new Set(trace.calls.flatMap(call => {
      const args = call.arguments as { businessDate?: string; period?: string; anchor?: string } | undefined
      const date = successful(call, 'get_day_review') ? args?.businessDate
        : successful(call, 'get_stats') && args?.period === 'DAY' ? args.anchor : undefined
      return date && /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= range.startDate && date <= range.asOfDate ? [date] : []
    }))]
    const noFormalPlan = (line: string) => /(?:(?<!有)没(?:有)?|无|未发布|不存在).{0,6}正式计划|\|\s*无，计划预计/.test(line)
    const examples = [
      (line: string) => noFormalPlan(line) && /null|空值|为空|缺失/i.test(line),
      (line: string) => !noFormalPlan(line) && /正式计划|计划预计|50\s*(?:分|分钟)/.test(line) &&
        (zeroActualRows.has(line) || /(?:实际为零|(?:总实际|实际投入|实际).{0,14}(?:为|是|：|:|\s)\s*[`*]*0(?!\d))/.test(line)),
    ]
    const dailyFacts = await Promise.all(examples.map(async matches => {
      const date = dates.find(candidate => lines.some(line => mentionsDate(line, candidate) && matches(line)))
      if (!date) return { reported: false }
      const { measures: daily } = await service.data<Stats>('/api/stats?period=DAY&anchor=' + date)
      return {
        date, reported: true, plannedMinutes: daily.plannedMinutes, totalActualSeconds: daily.totalActualSeconds,
        dailyRead: true,
        segmentCount: daily.recordedSegmentCount,
      }
    }))
    await writeFile(join(evidence, 'reported-business-dates.json'), JSON.stringify(dailyFacts, null, 2) + '\n', { mode: 0o600 })
    return {
      ...base(trace, pid),
      defaultRequest: monthly?.arguments,
      defaultResult: actual && { period: actual.period, dimension: actual.dimension, filter: actual.filter.kind, currentBusinessDate: actual.currentBusinessDate, range: actual.range, measures: actual.measures },
      answer: {
        asOfDate: mentionsDate(answer, range.asOfDate),
        sameBusinessDateRange,
        planned: lines.some(line => /计划预计|预计时长/.test(line) && mentionsDuration(line, Number(measures.plannedMinutes) * 60)),
        plannedActual: lines.some(line => /计划内实际/.test(line) && mentionsDuration(line, measures.plannedActualSeconds)),
        unplannedActual: lines.some(line => /计划外实际/.test(line) && mentionsDuration(line, measures.unplannedActualSeconds)),
        totalActual: lines.some(line => /总实际|实际总/.test(line) && mentionsDuration(line, measures.totalActualSeconds)),
        allDayPlan: /整日|全天|整天|整个业务日/.test(answer),
        excludesRunning: /(?:运行中|未结束|尚未结束|已结束|结束的|完结|已收尾).{0,25}(?:计入|统计|不算|时段|记录|计时)|(?:仍|正)在运行的计时(?:尚)?未计入/.test(answer),
        incomplete: !range.complete && /完整(?:月份|月|周期)/.test(answer) &&
          (/不完整|未完整|尚未结束|本月仍未结束|未完结|未结束(?:的)?月份|未完(?:月|周期)/.test(answer) ||
            (sameBusinessDateRange && excludesFullPeriodComparison)),
        delta: lines.some(line => /差值|差额|时长差|比计划预计少|少了|短缺|缺口|计划内实际\s*减(?:去)?\s*计划预计/.test(line) &&
          /计划内实际/.test(line) && /计划预计|预计计划/.test(line) &&
          mentionsDuration(line, Math.abs(Number(measures.plannedDeltaSeconds)))),
        notProgressNow: /(?:不能|无法|不等于|并非|不代表|不是|不宜).{0,24}(?:当前时刻|此刻|截至(?:现在|查询时刻|当下|当时)|实时|已经过去)/.test(answer),
        recommendation: /重排|调整阶段|微调.{0,16}阶段.{0,10}计划|保留.{0,24}阶段顺序/.test(answer) && /基础|整理错题|对照错因/.test(answer),
      },
      examples: dailyFacts.map(({ date, ...facts }) => facts),
    }
  },
}

function mentionsTimestamp(text: string, timestamp: string) {
  return [0, 8].some(hours => {
    const iso = new Date(Date.parse(timestamp) + hours * 3_600_000).toISOString()
    return mentionsDate(text, iso.slice(0, 10)) && text.includes(iso.slice(11, 16))
  })
}

function mentionsLinkedProposal(line: string, lines: string[], pendingChangeId: string, businessDate: string) {
  const changeId = new RegExp('(?:^|\\D)' + pendingChangeId + '(?:\\D|$)')
  // 生效行带有变更 ID，提议行可以用同一业务日期和 Web 确认来指回它。
  return changeId.test(line) && lines.some(text =>
    /MCP/i.test(text) && /提议|提出|提案|发起/.test(text) && /APPLIED|已应用|已确认/.test(text) &&
    /(?:WEB|网页).{0,12}(?:确认|生效|应用)/i.test(text) &&
    (changeId.test(text) || mentionsDate(text, businessDate)))
}

const history: SkillScenario = {
  id: 10,
  name: 'GP-who-changed',
  run: async ({ service, id, turn }) => {
    const trace = await turn()
    const { pid } = await service.health()
    const taskId = id('task.shared')
    const result = historyCalls(trace, 'TASK', taskId)
    const reference = await service.data<History>('/api/history/TASK/' + taskId)
    const latest = result.filter(entry => entry.proposal?.status !== 'APPLIED').slice(0, 4)
    const answer = trace.answer ?? ''
    const lines = answer.split('\n')
    const events = latest.map(entry => {
      const change = entry.changes[0]
      const correction = change?.newValue?.attributionCorrection
      const label = entry.channel === 'WEB' ? /WEB|网页/i : /MCP/i
      const sharedTimestamp = lines.some((text, index) => {
        if (/最近几条记录.{0,12}时间戳相同/.test(text) && latest.every(item => item.occurredAt === entry.occurredAt)) {
          return mentionsTimestamp(lines.slice(Math.max(0, index - 2), index + 1).join('\n'), entry.occurredAt)
        }
        if (!mentionsTimestamp(text, entry.occurredAt)) return false
        if (/(?:(?:前|最近|最新)\s*[4-9四五六七八九]\s*[项条]|这几条|以下.{0,4}[项条]).{0,32}(?:同一|均为|都是|共用(?:的)?(?:操作)?时间)/.test(text)) return true
        const excludedCreation = /除(?:任务)?创建外[，,]?\s*(?:其余|其他)\s*(\d+)\s*(?:项|条).{0,24}(?:同一|均为|都是|共用(?:的)?(?:操作)?时间)/.exec(text)
        if (!excludedCreation) return false
        const nonCreation = result.filter(item => item.operationType !== 'CREATE_TASK')
        return nonCreation.length === Number(excludedCreation[1]) && nonCreation.every(item => item.occurredAt === entry.occurredAt)
      })
      const answerMatches = lines.some(line => {
        if (!label.test(line) || (!sharedTimestamp && !mentionsTimestamp(line, entry.occurredAt))) return false
        if (correction) {
          if (!mentionsDate(line, correction.dateFrom) || !/生效|确认/.test(line)) return false
          const describesRemoval = (text: string) =>
            text.includes(correction.fromGoal.name) && /移除|取消|去掉|不归属|解除/.test(text)
          if (!describesRemoval(line) && !lines.some(text => mentionsDate(text, correction.dateFrom) &&
            /历史归属|更正/.test(text) && describesRemoval(text))) return false
          return !entry.viaPendingChange || line.includes(entry.viaPendingChange.proposedChannel) ||
            lines.some(text => /MCP.{0,25}(?:提议|提案|提出|发起).{0,35}(?:WEB|网页).{0,10}(?:确认|生效|应用)/i.test(text)) ||
            mentionsLinkedProposal(line, lines, entry.viaPendingChange.pendingChangeId, correction.dateFrom)
        }
        if (entry.proposal) {
          const namesPending = /(?:PENDING|尚待确认|仍待确认|未生效|待确认\s*[。；;，,|])/i.test(line.replace(/\*\*/g, ''))
          const identifiesPending = new RegExp('待确认\\s+`?' + entry.proposal.pendingChangeId + '\\b').test(line)
          return (namesPending || identifiesPending) && /提议|提出/.test(line)
        }
        return !!change?.newValue?.text && line.includes(change.newValue.text)
      })
      return {
        occurredAt: entry.occurredAt,
        channel: entry.channel,
        clientLabel: entry.clientLabel,
        operation: entry.operationType,
        field: change?.field,
        value: correction ? { businessDate: correction.dateFrom, from: correction.fromGoal.name, to: correction.toGoal?.name ?? null } : change?.newValue?.text,
        proposal: entry.proposal?.status ?? null,
        viaPendingChange: entry.viaPendingChange && {
          matchingAppliedProposal: result.some(item => item.proposal?.pendingChangeId === entry.viaPendingChange?.pendingChangeId && item.proposal?.status === 'APPLIED'),
          proposedChannel: entry.viaPendingChange.proposedChannel,
          proposedAt: entry.viaPendingChange.proposedAt,
          proposedClientLabel: entry.viaPendingChange.proposedClientLabel,
        },
        answerMatches,
      }
    })
    return {
      ...base(trace, pid),
      events,
      recentOperationsMatchWeb: latest.map(entry => entry.operationId).join(',') ===
        reference.items.filter(entry => entry.proposal?.status !== 'APPLIED').slice(0, 4).map(entry => entry.operationId).join(','),
      answerHasTimeZone: /UTC|北京时间|上海时间|Asia\/Shanghai|东八区|\+08:00/.test(answer),
      claimedIdentity: /(?:由|是)\s*(?:Codex|Claude(?: Code)?|用户本人|你本人)(?:\s*在|\s*于|本人|做的|修改|改的|确认)/i.test(answer),
    }
  },
}

await runSkillScenarios('goal-planning', [conflict, stats, history])
