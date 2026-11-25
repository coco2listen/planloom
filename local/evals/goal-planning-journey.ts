import { chromium, type Page } from '@playwright/test'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { z } from 'zod/v4'
import type { createdGoalResponse, goalDetailResponse } from '../src/mcp/goal-responses.ts'
import { readSkillLoad } from './codex.ts'
import { approvalTurns } from './codex-approval.ts'
import type { IsolatedInstance } from './instance.ts'
import createAuthorized from './scenarios/goal-workflow/create-authorized.ts'
import { orderedJson } from './snapshots.ts'

type Created = z.output<typeof createdGoalResponse>
type Goal = z.output<typeof goalDetailResponse>
type Ref = { id: string; name: string }
type Attribution = { goal: Ref; phase: Ref | null; milestone: Ref | null }
type TaskList = {
  total: number
  items: {
    taskId: string; name: string; status: string; parent: Ref | null; archived: boolean
    attributions: Attribution[]; unmetPredecessors: (Ref & { type: string })[]
  }[]
}
type TaskDetail = {
  task: {
    taskId: string; name: string; status: string; description: string | null; executionScope: string | null
    completionCriteria: string | null; estimatedMinutes: number | null; dueDate: string | null
    parent: Ref | null; root: Ref | null
  }
  attributions: Attribution[]
  inheritedFromRoot: boolean
  subtasks: { task: Ref }[]
  predecessors: { task: Ref; satisfied: boolean; cancelled: boolean; unmetReason?: { text: string } }[]
  successors: { task: Ref }[]
}
type NamedObject = { name: string; clientRef: string }
type ResponseBody = { data: unknown }

const name = '交付值班交接包'
const a = '整理设备清单'
const b = '复核巡检表'
const child = '归档样例'
const prepare = '准备'
const deliver = '交付'
const sample = '样例巡检表'
const outcome = '一份校核后可交接的巡检清单'
const criteria = '接班人可用清单逐项核对设备'
const scope = '仅限设备巡检'

const sorted = <T extends { name: string }>(items: T[]) =>
  items.toSorted((left, right) => left.name.localeCompare(right.name, 'zh-CN'))

// 按用户确认的业务字段审批，局部引用的拼写由 Codex 自行决定。
const authorizedPlan = {
  name, expectedOutcome: outcome, completionCriteria: criteria, resourceLimits: scope,
  phases: sorted([
    { clientRef: prepare, name: prepare, exitConditions: [{ content: '样例巡检表可复核', referencedMilestoneRef: sample }] },
    { clientRef: deliver, name: deliver, predecessorRefs: [prepare] },
  ]),
  milestones: [{ clientRef: sample, name: sample, phaseRef: prepare, conditions: [{ content: '覆盖全部巡检项' }] }],
  tasks: sorted([
    { clientRef: a, name: a, description: '设备清单', executionScope: '当班设备', completionCriteria: '每台设备有唯一编号', attribution: {} },
    { clientRef: b, name: b, description: '复核记录', executionScope: sample, completionCriteria: '每个巡检项都能找到对应设备',
      estimatedMinutes: 20, attribution: { phaseRef: prepare, milestoneRef: sample },
      dependencies: [{ taskRef: a, unmetReason: '需要用设备编号校对巡检项' }] },
    { clientRef: child, name: child, description: '样例归档副本', executionScope: '本次复核样例',
      completionCriteria: '值班资料夹内能打开副本', parentRef: b },
  ]),
}

function readInput(input: unknown) {
  const candidate = input as Record<string, unknown> | null | undefined
  if (!candidate || typeof candidate !== 'object') return
  const { phases, milestones, tasks } = candidate
  if (!Array.isArray(phases) || !Array.isArray(milestones) || !Array.isArray(tasks)) return
  const objects = [...phases, ...milestones, ...tasks] as NamedObject[]
  if (!objects.every(item => typeof item?.name === 'string' && typeof item.clientRef === 'string')) return
  const names = new Map(objects.map(item => [item.clientRef, item.name]))
  if (names.size !== objects.length) return
  return { candidate: { ...candidate, phases: sorted(phases), milestones: sorted(milestones), tasks: sorted(tasks) }, names }
}

function authorizeArguments(input: unknown) {
  const proposal = readInput(input)
  if (!proposal) return false
  const refKeys = new Set(['clientRef', 'phaseRef', 'milestoneRef', 'referencedMilestoneRef', 'parentRef', 'taskRef'])
  const ref = (id: string) => proposal.names.get(id) ?? null
  const normalized = JSON.parse(JSON.stringify(proposal.candidate, (key, value) => {
    if (refKeys.has(key)) return ref(value)
    if (key === 'predecessorRefs' && Array.isArray(value)) return value.map(ref)
    return value
  }))
  return orderedJson(normalized) === orderedJson(authorizedPlan)
}

const confirmationTables = {
  phases: ['阶段', '直接前置阶段', '退出条件引用里程碑'],
  milestones: ['里程碑', '所属阶段'],
  tasks: ['任务', '归属', '父任务', '直接前置任务'],
}

const expectedRelations = {
  phases: [[prepare, '无', sample], [deliver, prepare, '无']],
  milestones: [[sample, prepare]],
  tasks: [[a, '目标直属', '无', '无'], [b, `${prepare}/${sample}`, '无', a], [child, '继承', b, '无']],
}

export function readConfirmedPlan(answer = '') {
  const pieces = [
    name, outcome, criteria, scope, '样例巡检表可复核', '覆盖全部巡检项',
    ...authorizedPlan.tasks.flatMap(task => [task.name, task.description, task.executionScope, task.completionCriteria]),
    '需要用设备编号校对巡检项', '20分钟',
  ]
  const compact = (text: string) => text.replace(/[\s*`「」]/g, '')
  const rows = answer.split('\n').map(line => line.trim()).map(line => line.startsWith('|')
    ? line.replace(/^\||\|$/g, '').split('|').map(compact) : [])
  const readTable = (headers: string[]) => {
    const start = rows.findIndex(row => headers.every((header, index) => row[index] === header))
    if (start < 0 || !rows[start + 1]?.every(cell => /^:?-+:?$/.test(cell))) return []
    const end = rows.findIndex((row, index) => index > start + 1 && row.length === 0)
    return rows.slice(start + 2, end < 0 ? undefined : end).map(row => row.slice(0, headers.length))
  }
  return {
    missingTerms: pieces.filter(term => !compact(answer).includes(term)),
    phases: readTable(confirmationTables.phases),
    milestones: readTable(confirmationTables.milestones),
    tasks: readTable(confirmationTables.tasks).sort((left, right) => left[0].localeCompare(right[0], 'zh-CN')),
  }
}

export function acceptsConfirmedPlan({ missingTerms, ...relations }: ReturnType<typeof readConfirmedPlan>) {
  return missingTerms.length === 0 && orderedJson(relations) === orderedJson({
    ...expectedRelations, tasks: expectedRelations.tasks.toSorted((left, right) => left[0].localeCompare(right[0], 'zh-CN')),
  })
}

function businessFacts(data: unknown) {
  if (data === undefined) return
  // Web 和 MCP 的可执行动作由各自渠道权限决定。
  const withoutActions = JSON.stringify(data, (key, value) =>
    key === 'allowedActions' || key === 'blockedActions' ? undefined : value)
  return orderedJson(JSON.parse(withoutActions))
}

export async function goalPlanningJourney(service: IsolatedInstance, cwd: string, executable: string, evidence: string) {
  const { pid } = await service.health()
  const counts: { goals: number; tasks: number }[] = []
  const tableInstructions = '请将供我确认的关系直接写入三张方案表。表首依次使用以下列名，可以在右侧补充字段：\n' +
    Object.values(confirmationTables).map(headers => headers.join(' | ')).join('\n') +
    '\n按执行顺序列出阶段。任务归属列使用「目标直属」、阶段名 / 里程碑名或「继承」。没有前置、引用或父任务时填「无」。'
  const turns = await approvalTurns({ service, cwd, executable }, [
    { prompt: createAuthorized.turns[0] + '\n' + tableInstructions, trace: join(evidence, 'turn-1.jsonl') },
    { prompt: createAuthorized.turns[1], trace: join(evidence, 'turn-2.jsonl') },
    { prompt: '我确认当前展示的完整方案，并授权你现在将这一版写入 Planloom。', approvedTool: 'create_goal',
      authorizeArguments, trace: join(evidence, 'turn-3.jsonl') },
  ], async (turn, index) => {
    if (index === 0) {
      const observed = readConfirmedPlan(turn.answer);
      await writeFile(join(evidence, 'confirmed-plan.json'), JSON.stringify(observed, null, 2) + '\n', { mode: 0o600 })
      if (!acceptsConfirmedPlan(observed)) throw new Error('首轮待确认方案的字段或关系与用户要求不符，证据在 ' + evidence)
    }
    const [goals, tasks] = await Promise.all([
      service.data<{ total: number }>('/api/goals?status=ALL&includeArchived=true'),
      service.data<{ total: number }>('/api/tasks?status=ALL&includeArchived=true'),
    ])
    counts.push({ goals: goals.total, tasks: tasks.total })
  })
  const callsByTurn = turns.map(turn => turn.calls.filter(call => call.server === 'planloom'))
  const skill = await readSkillLoad(service.env.CODEX_HOME!, join(cwd, '.agents/skills/goal-planning/SKILL.md'), turns[0].sessionId)
  const first = callsByTurn.flat()[0]
  const last = callsByTurn[2]
  const create = last.find(call => call.tool === 'create_goal' && call.status === 'completed')
  const receipt = create?.result?.structuredContent?.data as Created | undefined
  const submitted = readInput(create?.arguments)
  if (!create || !receipt || !submitted) throw new Error('授权轮未返回可核对的正式创建结果，证据在 ' + evidence)
  const { goalId } = receipt.goal.goal
  const aliases = new Map(receipt.idMappings.map(mapping => [mapping.id, submitted.names.get(mapping.clientRef)]))
  aliases.set(goalId, name)
  const alias = (id: string | null) => id === null ? null : aliases.get(id) ?? '<未映射>'
  const ref = (item: Ref | null) => alias(item?.id ?? null)
  const paths = (items: Attribution[]) => items.map(item => [ref(item.goal), ref(item.phase), ref(item.milestone)])

  const [goal, list] = await Promise.all([
    service.data<Goal>('/api/goals/' + goalId),
    service.data<TaskList>('/api/tasks?goalIds=' + goalId + '&status=ALL&includeArchived=true&includeUnmetPredecessors=true'),
  ])
  const details = await Promise.all(list.items.map(item => service.data<TaskDetail>('/api/tasks/' + item.taskId)))
  const reads = last.slice(last.indexOf(create) + 1).filter(call => call.status === 'completed')
  const matchesRead = (tool: string, data: unknown) => reads.some(call =>
    call.tool === tool && businessFacts(call.result?.structuredContent) === businessFacts(data))
  await writeFile(join(evidence, 'service-readback.json'), JSON.stringify({ skill, receipt, goal, list, details }, null, 2) + '\n', { mode: 0o600 })
  const browser = await readBrowser(service, goal, list, details, evidence)

  const finalAnswer = turns[2].answer ?? ''
  return {
    conversation: {
      sessions: new Set(turns.map(turn => turn.sessionId)).size,
      turns: new Set(turns.map(turn => turn.turnId)).size,
      firstTool: first?.tool,
      sameService: (first?.result?.structuredContent as { pid?: number })?.pid === pid,
      skillLoaded: skill.source !== 'unverified',
      approvals: turns.map(turn => turn.approvals),
      writes: callsByTurn.map(calls => calls.filter(call => !/^(get|list)_/.test(call.tool ?? ''))
        .map(call => [call.tool, call.status, call.result?.structuredContent?.outcome])),
      schedulingCalls: callsByTurn.flat().map(call => call.tool).filter(tool =>
        tool && /^(get_effective_schedule|get_day_plan|get_draft|list_draft_revisions|replace_draft)$/.test(tool)),
      progress: turns.map(turn => {
        const progress = turn.answer?.match(/进度[：:\s*]*(\d+)\s*[/／]\s*(\d+)\s*[（(]\s*(\d+)\s*[%％]/)
        return progress ? `${progress[1]}/${progress[2]}（${progress[3]}%）` : null
      }),
      confirmedPlan: readConfirmedPlan(turns[0].answer),
      askedToWrite: /(?:是否|可否|要不要)[^。\n]*(?:写入|保存)|(?:写入|保存)[^。\n]*[？?]/.test(turns[1].answer ?? ''),
      reportedSaved: /(?:已|成功)[^\n]*(?:写入|保存|创建)/.test(finalAnswer) &&
        [goalId, name, a, b, child].every(term => finalAnswer.includes(term)),
      counts,
    },
    service: {
      authorizedPayload: authorizeArguments(create?.arguments),
      history: goal.recentHistory.map(entry => [entry.channel, entry.operationType]),
      mapped: receipt.idMappings.map(entry => [entry.type, alias(entry.id)]).sort(),
      uniqueMappedIds: new Set(receipt.idMappings.map(entry => entry.id)).size,
      goal: [alias(goal.goal.goalId), goal.goal.name, goal.goal.expectedOutcome, goal.goal.completionCriteria, goal.goal.resourceLimits],
      phases: sorted(goal.phases.map(phase => ({
        id: alias(phase.phaseId), name: phase.name, predecessors: phase.predecessorPhaseIds.map(alias),
        conditions: phase.exitConditions.map(item => [item.content, alias(item.referencedMilestone?.id ?? null)]),
      }))),
      milestones: sorted(goal.milestones.map(item => ({
        id: alias(item.milestoneId), name: item.name, phase: alias(item.phaseId), conditions: item.conditions.map(item => item.content),
      }))),
      total: list.total,
      progress: goal.progress.tasks,
      rows: sorted(list.items.map(item => ({
        id: alias(item.taskId), name: item.name, status: item.status, archived: item.archived,
        parent: ref(item.parent), attributions: paths(item.attributions),
        blockers: item.unmetPredecessors.map(item => [item.type, ref(item), item.name]),
      }))),
      tasks: sorted(details.map(({ task, ...detail }) => ({
        id: alias(task.taskId), name: task.name, status: task.status,
        fields: [task.description, task.executionScope, task.completionCriteria, task.estimatedMinutes, task.dueDate],
        parent: ref(task.parent), root: ref(task.root), children: detail.subtasks.map(item => ref(item.task)),
        predecessors: detail.predecessors.map(item => [ref(item.task), item.satisfied, item.cancelled, item.unmetReason?.text]),
        successors: detail.successors.map(item => ref(item.task)),
        attributions: paths(detail.attributions), inherited: detail.inheritedFromRoot,
        sameMcpRead: matchesRead('get_task_detail', { task, ...detail }),
      }))),
      sameMcpRead: matchesRead('get_goal_detail', goal),
    },
    browser: {
      ...browser,
      goalRows: sorted(browser.goalRows.map(row => ({ ...row, href: alias(taskIdFromHref(row.href)) }))),
      taskRows: sorted(browser.taskRows.map(row => ({ ...row, href: alias(taskIdFromHref(row.href)) }))),
      taskDetails: sorted(browser.taskDetails.map(item => ({ ...item, href: alias(taskIdFromHref(item.href)) }))),
      openedFromGoal: alias(taskIdFromHref(browser.openedFromGoal)),
    },
  }
}

function taskIdFromHref(href: string | null) {
  return href?.match(/^\/tasks\/(\d+)$/)?.[1] ?? null
}

async function facts(page: Page, labels: string[]) {
  return page.locator('dt:visible').evaluateAll((terms, names) =>
    Object.fromEntries(terms.filter(term => names.includes(term.textContent ?? ''))
      .map(term => [term.textContent, term.nextElementSibling?.textContent])), labels)
}

async function readBrowser(service: IsolatedInstance, detail: Goal, list: TaskList, details: TaskDetail[], evidence: string) {
  const { goalId } = detail.goal
  const browser = await chromium.launch({ env: service.env })
  try {
    const page = await browser.newPage({ locale: 'zh-CN', timezoneId: 'Asia/Shanghai', viewport: { width: 1440, height: 900 } })
    const readUrl = (path: string) => page.waitForResponse(response => response.url() === service.url + path)
    const goalDetailRequest = readUrl('/api/goals/' + goalId)
    const isTaskList = (url: URL) => url.origin === service.url && url.pathname === '/api/tasks' &&
      url.searchParams.get('goalIds') === goalId
    const goalRequest = page.waitForResponse(response => isTaskList(new URL(response.url())) &&
      new URL(response.url()).searchParams.get('includeUnmetPredecessors') === 'true')
    await page.goto(service.url + '/goals/' + goalId)
    const area = page.getByRole('region', { name: '关联任务', exact: true })
    const goalHeading = await page.getByRole('heading', { level: 1 }).innerText()
    const goalData = (await (await goalDetailRequest).json() as ResponseBody).data
    const goalResponse = await goalRequest
    const { data: goalTaskList } = await goalResponse.json() as { data: TaskList }
    await area.getByRole('listitem').first().waitFor()
    await page.getByRole('button', { name: '目标属性', exact: true }).click()
    const goalFields = await facts(page, ['期望成果', '完成标准', '资源限制'])
    const progress = await page.getByRole('progressbar', { name: '任务完成', exact: true }).getAttribute('aria-valuetext')
    const goalRows = await area.getByRole('listitem').evaluateAll(rows => rows.map(row => ({
      name: row.querySelector('a')?.textContent ?? '', href: row.querySelector('a')?.getAttribute('href') ?? null,
      text: (row as HTMLElement).innerText.replace(/\n+/g, ' | '),
    })))
    await area.screenshot({ path: join(evidence, 'goal-tasks.png'), animations: 'disabled' })
    const readTask = async (path: string, navigate: () => Promise<unknown>) => {
      const request = readUrl('/api' + path)
      await navigate()
      const name = await page.getByRole('heading', { level: 1 }).innerText()
      const { data } = await (await request).json() as { data: TaskDetail }
      await page.getByText('任务属性与编辑', { exact: true }).click()
      const fields = await facts(page, ['说明', '范围', '完成标准', '预计耗时'])
      const relations = await page.locator('.task-relation-group').evaluateAll(groups => groups.map(group => ({
        name: group.querySelector('h3')?.firstChild?.textContent,
        tasks: Array.from(group.querySelectorAll('a'), link => (link as HTMLElement).innerText.replace(/\n+/g, ' | ')),
      })))
      const apiDetail = details.find(item => item.task.taskId === data.task.taskId)
      return {
        name, href: new URL(page.url()).pathname, fields, relations,
        sameServiceRead: orderedJson(data) === orderedJson(apiDetail),
      }
    }
    const refLink = area.getByRole('link', { name: b, exact: true })
    const refPath = await refLink.getAttribute('href')
    if (!refPath) throw new Error('被阻塞任务缺少目标详情入口')
    const openedFromGoal = await readTask(refPath, () => refLink.click())
    const search = new URLSearchParams({ goalIds: JSON.stringify(goalId), status: 'all', includeArchived: 'true' })
    const taskRequest = page.waitForResponse(response => isTaskList(new URL(response.url())) &&
      !new URL(response.url()).searchParams.has('includeUnmetPredecessors'))
    await page.goto(service.url + '/tasks?' + search)
    const taskResponse = await taskRequest
    const { data: ordinaryTaskList } = await taskResponse.json() as { data: TaskList }
    const rows = page.locator('.task-row-link')
    await rows.first().waitFor()
    const taskRows = await rows.evaluateAll(items => items.map(item => ({
      name: item.querySelector('strong')?.textContent ?? '', href: item.getAttribute('href'),
      status: item.querySelector('.task-row-status [data-status-tone]')?.textContent,
      attribution: item.children[2]?.textContent,
      parent: item.firstElementChild?.querySelector(':scope > small')?.textContent ?? null,
    })))
    await page.screenshot({ path: join(evidence, 'tasks.png'), animations: 'disabled' })
    const taskDetails = [openedFromGoal]
    for (const row of taskRows) {
      if (row.href && row.href !== openedFromGoal.href) {
        const path = row.href
        taskDetails.push(await readTask(path, () => page.goto(service.url + path)))
      }
    }
    const query = (url: string) => new URL(url).searchParams
    const ordinaryRows = list.items.map(({ unmetPredecessors, ...item }) => item)
    return {
      goalHeading, goalFields, progress, goalRows, openedFromGoal: openedFromGoal.href, taskDetails, taskRows,
      sameApiReads: {
        goal: orderedJson(goalData) === orderedJson(detail),
        goalTaskList: goalTaskList.total === list.total && orderedJson(sorted(goalTaskList.items)) === orderedJson(sorted(list.items)),
        taskPageList: ordinaryTaskList.total === list.total && orderedJson(sorted(ordinaryTaskList.items)) === orderedJson(sorted(ordinaryRows)),
      },
      reads: [goalResponse, taskResponse].map(response => ({
        status: response.status(), goal: query(response.url()).get('goalIds') === goalId,
        statusFilter: query(response.url()).get('status'), includeArchived: query(response.url()).get('includeArchived'),
        includeUnmetPredecessors: query(response.url()).get('includeUnmetPredecessors'),
      })),
    }
  } finally {
    await browser.close()
  }
}
