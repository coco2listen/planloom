import { expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import type { DayPlanVO, PlanVersionPageVO } from '../src/features/dayplan/types/dayplan'
import type { ActivityTagListVO, EffectiveScheduleVO, SchedulePageVO } from '../src/features/schedule/types/schedule'
import { goalTestSession, withGoalMcpClient } from './goal-detail-fixture'
import { test } from './isolated-server'

test.use({ initialClock: '2026-11-16T19:10:00Z' })

test('下一业务日使用当日例外，并按拟排起点报告连续容量', async ({ page, service }) => {
  const { createTask, data } = await goalTestSession(page, service, '2026-11-16', '04:00')
  await withGoalMcpClient(service.home, async client => {
    const effective = async (businessDate: string) => {
      const result = await client.callTool({
        name: 'get_effective_schedule', arguments: { from: businessDate, to: businessDate },
      })
      if (result.isError) throw new Error(JSON.stringify(result.structuredContent))
      const { days, focusMinutes, restMinutes } = result.structuredContent as unknown as EffectiveScheduleVO
      const [day] = days
      return {
        date: day.businessDate, startAt: day.startAt, endAt: day.endAt,
        configured: day.configured, source: day.source,
        allocatableMinutes: day.budget.allocatableMinutes, fixedMinutes: day.budget.fixedOccupiedMinutes,
        byTag: day.budget.byTag.map(({ activityTag, minutes }) => [activityTag.name, minutes]),
        assigned: day.slots.filter(slot => slot.activityTag).map(slot => [
          slot.startLocal.slice(11), slot.endLocal.slice(11), slot.activityTag?.name, slot.allocatable,
        ]),
        focusMinutes, restMinutes,
      }
    }

    const settings = (await client.callTool({ name: 'get_business_day_settings', arguments: {} })).structuredContent as {
      currentBusinessDay: { businessDate: string }; nextBusinessDay: { businessDate: string }
    }
    const firstNextDate = settings.nextBusinessDay.businessDate
    const unconfigured = await effective(firstNextDate)
    await page.goto(service.url + '/schedule')
    const blankButton = page.getByRole('button', { name: '启用空白作息' })
    await blankButton.click()
    await blankButton.waitFor({ state: 'hidden' })
    const blank = await effective(firstNextDate)
    const horizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

    await service.setClock('2026-11-17T21:00:00Z')
    const { activityTags, settings: preferences }: SchedulePageVO = await data('GET', '/schedule')
    const study = activityTags.find(tag => tag.builtinCode === 'STUDY')!.activityTagId
    const meal = activityTags.find(tag => tag.builtinCode === 'MEAL')!.activityTagId
    await data('PATCH', '/schedule/settings', { baseVersion: preferences.version, focusMinutes: 45, restMinutes: 12 })
    await data('PUT', '/schedule/template', {
      baseSlots: [
        { startTime: '07:00', endTime: '08:00', activityTagId: study, fixedOccupied: true },
        { startTime: '08:00', endTime: '09:00', activityTagId: meal, fixedOccupied: false },
      ],
      weekdayOverrides: [],
    })
    const businessDate = '2026-11-19'
    const template = await effective(businessDate)
    const endpoint = (time: string) => ({ local: businessDate + 'T' + time })
    const exceptionSlot = (start: string, end: string, activityTagId: string, fixedOccupied = false) =>
      ({ start: endpoint(start), end: endpoint(end), activityTagId, fixedOccupied })
    await data('POST', '/schedule/exceptions', {
      businessDate,
      slots: [
        exceptionSlot('07:00', '08:00', study, true),
        exceptionSlot('08:00', '09:00', meal),
        exceptionSlot('09:00', '10:00', study),
        exceptionSlot('10:30', '11:00', study),
      ],
    })
    const exception = await effective(businessDate)
    const historical = await effective(firstNextDate)
    const taskId = await createTask({ name: '阅读章节', activityTagId: study })
    const create = async (date: string, end: string) => {
      const result = await client.callTool({
        name: 'create_day_plan',
        arguments: { businessDate: date, items: [{
          kind: 'TASK', taskId, activityTagId: study, aiReason: null,
          timeRange: { start: endpoint('09:30'), end: endpoint(end) },
        }] },
      })
      const value = result.structuredContent as {
        outcome?: string; code?: string; status?: number; data?: { versionNo: number }
        schedulingConflicts?: { type: string; capacity?: { allocatableMinutes: number; scheduledMinutes: number } }[]
      }
      return {
        outcome: value.outcome, code: value.code, status: value.status, version: value.data?.versionNo,
        conflicts: value.schedulingConflicts?.map(({ type, capacity }) => [
          type, capacity?.scheduledMinutes, capacity?.allocatableMinutes,
        ]),
      }
    }
    const outside = await create('2026-11-20', '10:00')
    const insufficient = await create(businessDate, '10:15')
    const saved = await create(businessDate, '10:00')
    expect(JSON.stringify({
      beforeBoundary: [settings.currentBusinessDay.businessDate, firstNextDate],
      unconfigured, blank, horizontalOverflow, historical, template, exception, outside, insufficient, saved,
    }, null, 2) + '\n').toMatchSnapshot('create-formal-plan-budget.json')
  })
})

test('MCP 创建正式首版，业务历史可核实，旧回执已退役', async ({ page, service }) => {
  const { createTask, data, mcp, web, request } = await goalTestSession(page, service)
  const tags: ActivityTagListVO = await data('GET', '/activity-tags')
  const study = tags.items.find(tag => tag.builtinCode === 'STUDY')!.activityTagId
  const { template }: SchedulePageVO = await data('GET', '/schedule')
  const { pid } = await data('GET', '/health')
  const schedule = await request('PUT', '/schedule/template', {
    baseSlots: [{ startTime: '04:00', endTime: '04:00', activityTagId: study, fixedOccupied: false }],
    weekdayOverrides: [],
  }, { ...web, 'X-Planloom-Template-Version': template?.version.versionId ?? 'unconfigured',
    'X-Planloom-Service-Pid': String(pid) }, '')
  const readBack: SchedulePageVO = await data('GET', '/schedule')
  const taskId = await createTask({ name: '阅读章节', activityTagId: study })
  const businessDate = '2026-11-17'
  const path = '/days/' + businessDate
  const requestId = randomUUID()
  const item = {
    kind: 'TASK', taskId, activityTagId: study, aiReason: '早上集中阅读',
    timeRange: { start: { local: businessDate + 'T09:30' }, end: { local: businessDate + 'T10:20' } },
  }
  const payload = { businessDate, items: [item] }
  await withGoalMcpClient(service.home, async client => {
    const call = async (name: string, args = payload) => {
      const result = await client.callTool({ name, arguments: args })
      return result.structuredContent as {
        outcome?: string; code?: string; status?: number; operationId?: string;
        data?: { planId: string; versionNo: number } | null
        schedulingConflicts?: { type: string }[]
      } | undefined
    }
    const webWrite = await request('POST', path + '/plan', { items: [item] }, web, '')
    const legacyBody = { items: [item] };
    const tools = await client.listTools();
    const invalid = await call('create_day_plan', { ...payload, items: [item, item] })
    const wrongDate = await call('create_day_plan', { ...payload, businessDate: '2026-11-16' })
    const before: DayPlanVO = await data('GET', path)
    const created = await call('create_day_plan');
    expect(JSON.stringify({
      webWrite: [webWrite.status, webWrite.body.code],
      keylessSchedule: [schedule.status, schedule.body.code,
        readBack.template?.version.versionId === schedule.body.data?.versionId],
      retiredTools: tools.tools.filter(tool => /^(get_create_day_plan_result|read_(plan_item_change|day_plan_replan)_result)$/.test(tool.name)).map(tool => tool.name),
      invalid: [invalid?.status, invalid?.code, invalid?.schedulingConflicts?.map(conflict => conflict.type)],
      wrongDate: [wrongDate?.status, wrongDate?.code],
      before: before.formalPlan ?? null,
      created: [created?.outcome, created?.data?.versionNo, Boolean(created?.operationId)],
    }, null, 2) + '\n').toMatchSnapshot('create-formal-plan-mcp.json')
    if (!created?.data) throw new Error('MCP 未返回正式计划')
    const duplicate = await call('create_day_plan', payload)
    const changed = await request('POST', path + '/plan', { items: [] }, mcp)
    await service.setClock('2026-11-17T13:10:00Z')
    const oldWrite = await page.request.post(service.url + '/api' + path + '/plan', {
      headers: { ...mcp, 'Idempotency-Key': requestId }, data: legacyBody,
    });
    const retired = await page.request.post(service.url + '/api' + path + '/plan/result', {
      headers: { ...mcp, 'Idempotency-Key': requestId }, data: legacyBody,
    });
    const formal: DayPlanVO = await data('GET', path)
    const versions: PlanVersionPageVO = await data('GET', path + '/plan-versions')
    await page.goto(service.url + '/day/' + businessDate)
    const visibleTask = await page.getByRole('button', { name: '阅读章节', exact: true }).innerText()
    await page.getByRole('button', { name: '版本历史', exact: true }).click()
    const panel = page.getByRole('region', { name: '版本历史', exact: true })
    const visibleVersion = await panel.getByText('第 1 版', { exact: true }).innerText()
    await panel.getByText('查看完整计划（1 项）', { exact: true }).click()
    const visibleReason = await panel.getByText('早上集中阅读', { exact: true }).innerText()
    const horizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    const originalItem = formal.items[0]
    await data('PATCH', '/plan-items/' + originalItem.planItemId, {
      basePlanVersion: originalItem.planVersion,
      timeRange: { start: { local: businessDate + 'T11:00' }, end: { local: businessDate + 'T11:50' } },
    })
    const edited: DayPlanVO = await data('GET', path)
    const editedHistory: PlanVersionPageVO = await data('GET', path + '/plan-versions')
    expect(JSON.stringify({
      duplicate: [duplicate?.status, duplicate?.code],
      changed: [changed.status, changed.body.code],
      oldWrite: [oldWrite.status(), (await oldWrite.json()).code], retired: [retired.status(), (await retired.json()).code],
      publishedOperation: versions.items[0]?.operationId === created.operationId,
      plan: [formal.day.businessDate, formal.formalPlan?.versionNo],
      item: formal.items.map(row => [row.title, row.plannedMinutes, row.execution.status, row.execution.version]),
      history: versions.items.map(version => [
        version.versionNo, version.isCurrent, version.origin, version.change.channel,
        version.items.map(row => [row.title, row.aiReason, row.timeRange]),
      ]),
      rendered: { visibleTask, visibleVersion, visibleReason, horizontalOverflow },
      afterWebEdit: {
        sameItem: edited.items[0].planItemId === originalItem.planItemId,
        originalOperation: editedHistory.items.find(version => version.versionNo === 1)?.operationId === created.operationId,
        current: edited.formalPlan?.versionNo,
        versions: editedHistory.items.map(version => [version.versionNo, version.items[0].aiReason]),
      },
    }, null, 2) + '\n').toMatchSnapshot('create-formal-plan-readback.json')
  })
})

test('三十和二十分钟的工作共用一次专注周期', async ({ page, service }) => {
  const { createTask, data } = await goalTestSession(page, service)
  const { items: tags }: ActivityTagListVO = await data('GET', '/activity-tags')
  const activityTagId = tags.find(tag => tag.builtinCode === 'STUDY')!.activityTagId
  await data('PUT', '/schedule/template', {
    baseSlots: [{ startTime: '09:00', endTime: '10:30', activityTagId, fixedOccupied: false }],
    weekdayOverrides: [],
  })
  const businessDate = '2026-11-17'
  const place = async (name: string, start: string, end: string) => ({
    kind: 'TASK', activityTagId, aiReason: null, taskId: await createTask({ name, activityTagId }),
    timeRange: { start: { local: businessDate + 'T' + start }, end: { local: businessDate + 'T' + end } },
  })
  const items = [await place('阅读材料', '09:00', '09:30'), await place('整理要点', '09:30', '09:50'),
    await place('练习回忆', '10:00', '10:20')]
  await withGoalMcpClient(service.home, async client => {
    const create = async (scheduled: typeof items) => {
      const { structuredContent: result } = await client.callTool({ name: 'create_day_plan',
        arguments: { businessDate, items: scheduled } })
      return { outcome: result?.outcome, code: result?.code,
        conflicts: (result?.schedulingConflicts as { type: string }[] | undefined)?.map(row => row.type) }
    }
    const noBreak = await create([...items.slice(0, 2), { ...items[2], timeRange: {
      start: { local: businessDate + 'T09:50' }, end: { local: businessDate + 'T10:10' },
    } }])
    const saved = await create(items)
    const day: DayPlanVO = await data('GET', '/days/' + businessDate)
    expect(JSON.stringify({ noBreak, saved, items: day.items.map(item => [item.title, item.plannedMinutes]) }, null, 2)
      + '\n').toMatchSnapshot('create-formal-plan-focus-cycle.json')
  })
})

test('工作做满周期后不能把固定活动算作休息', async ({ page, service }) => {
  const { createTask, data } = await goalTestSession(page, service)
  const { items: tags }: ActivityTagListVO = await data('GET', '/activity-tags')
  const activityTagId = tags.find(tag => tag.builtinCode === 'WORK')!.activityTagId
  const meal = tags.find(tag => tag.builtinCode === 'MEAL')!.activityTagId
  const businessDate = '2026-11-17'
  const taskId = await createTask({ name: '核对会议材料', activityTagId })
  const place = (date: string, start: string, end: string) => ({ kind: 'TASK', taskId, activityTagId, aiReason: null,
    timeRange: { start: { local: date + 'T' + start }, end: { local: date + 'T' + end } },
  })
  const schedule = (fixedEnd: string) => data('PUT', '/schedule/template', {
    baseSlots: [
      { startTime: '09:00', endTime: '09:50', activityTagId, fixedOccupied: false },
      { startTime: '09:50', endTime: fixedEnd, activityTagId: meal, fixedOccupied: true },
      { startTime: fixedEnd, endTime: '11:00', activityTagId, fixedOccupied: false },
    ],
    weekdayOverrides: [],
  })
  await schedule('10:00')
  await withGoalMcpClient(service.home, async client => {
    const submit = async (date: string, items: ReturnType<typeof place>[]) => {
      const result = await client.callTool({ name: 'create_day_plan',
        arguments: { businessDate: date, items } })
      const conflicts = result.structuredContent?.schedulingConflicts as DayPlanVO['items'][number]['schedulingConflicts']
      return { outcome: result.structuredContent?.outcome, code: result.structuredContent?.code,
        conflicts: conflicts?.map(({ anchorAt, type, missingBreak }) => [anchorAt, type, missingBreak]) }
    }
    const cycle = (date: string) => [place(date, '09:00', '09:30'), place(date, '09:30', '09:50')]
    const fixedGap = await submit(businessDate, [...cycle(businessDate), place(businessDate, '10:00', '10:20')])
    await service.setClock('2026-11-17T19:10:00Z')
    const { settings }: SchedulePageVO = await data('GET', '/schedule')
    await data('PATCH', '/schedule/settings', { baseVersion: settings.version, requireOnTimeRest: true })
    const terminal = await submit('2026-11-18', cycle('2026-11-18'))
    expect(JSON.stringify({ fixedGap, terminal }, null, 2) + '\n')
      .toMatchSnapshot('create-formal-plan-occupied-rest.json')
  })
})

test('一次延后的休息占用确定的时段，受准点休息与固定安排约束', async ({ page, service }) => {
  const { createTask, data } = await goalTestSession(page, service)
  const { items: tags }: ActivityTagListVO = await data('GET', '/activity-tags')
  const activityTagId = tags.find(tag => tag.builtinCode === 'WORK')!.activityTagId
  const meal = tags.find(tag => tag.builtinCode === 'MEAL')!.activityTagId
  const schedule = async (fixedStart: string) => data('PUT', '/schedule/template', {
    baseSlots: [{ startTime: '09:00', endTime: fixedStart, activityTagId, fixedOccupied: false },
      { startTime: fixedStart, endTime: '11:00', activityTagId: meal, fixedOccupied: true }],
    weekdayOverrides: [],
  })
  await schedule('10:15')
  const taskId = await createTask({ name: '连续面试', activityTagId })
  const businessDate = '2026-11-17'
  const dayPath = '/days/' + businessDate
  const range = (start: string, end: string) => ({
    start: { local: businessDate + 'T' + start }, end: { local: businessDate + 'T' + end },
  })
  const item = { kind: 'TASK', taskId, activityTagId, workIntent: 'OUTCOME', aiReason: null,
    timeRange: range('09:00', '10:10') }
  await withGoalMcpClient(service.home, async client => {
    const write = async (confirmed: boolean, timeRange = item.timeRange) => {
      const confirmedDelayedRest = { delayMinutes: 20, restMinutes: 10 }
      const { structuredContent: response } = await client.callTool({ name: 'create_day_plan',
        arguments: { businessDate, items: [{ ...item, ...(confirmed ? { confirmedDelayedRest } : {}), timeRange }] } })
      const result = response as { code?: string; outcome?: string; schedulingConflicts?: DayPlanVO['items'][number]['schedulingConflicts'] }
      return { outcome: result?.outcome, code: result?.code,
        conflicts: result?.schedulingConflicts?.map(row => [row.type, row.missingBreak]) }
    }
    const unconfirmed = await write(false)
    const restOccupied = await write(true)
    const workOccupied = await write(true, range('09:10', '10:20'))
    await schedule('10:20')
    await page.goto(service.url + '/schedule')
    const preferences = page.getByRole('dialog', { name: '时长与偏好' })
    const onTime = preferences.getByRole('switch', { name: '必须准点休息' })
    const setOnTime = async () => {
      await page.getByRole('button', { name: '时长与偏好' }).click()
      await onTime.click()
      await preferences.getByRole('button', { name: '保存', exact: true }).click()
      await preferences.waitFor({ state: 'hidden' })
    }
    await setOnTime()
    const onTimePreference = async () => {
      const result = await client.callTool({ name: 'get_effective_schedule',
        arguments: { from: businessDate, to: businessDate } })
      return result.structuredContent?.requireOnTimeRest ?? false
    }
    const strictPreference = await onTimePreference()
    const strict = await write(true)
    await setOnTime()
    const setFocus = async (focusMinutes: number) => {
      const { settings }: SchedulePageVO = await data('GET', '/schedule')
      await data('PATCH', '/schedule/settings', { baseVersion: settings.version, focusMinutes })
    }
    await setFocus(55)
    const changedPreference = await write(true)
    await setFocus(50)
    const saved = await write(true)
    const relaxedPreference = await onTimePreference()
    const current: DayPlanVO = await data('GET', dayPath)
    const versions: PlanVersionPageVO = await data('GET', dayPath + '/plan-versions')
    await page.goto(service.url + '/day/' + businessDate)
    await page.getByRole('button', { name: '版本历史', exact: true }).click()
    const history = page.getByRole('region', { name: '版本历史', exact: true })
    await history.getByText('查看完整计划（1 项）', { exact: true }).click()
    const visibleRest = await history.getByText(/休息晚 20 分钟/).innerText()
    const planItemId = current.items[0].planItemId
    const move = async (timeRange: ReturnType<typeof range>) => {
      const { structuredContent: result } = await client.callTool({ name: 'apply_plan_item_change', arguments: {
        businessDate, change: { kind: 'MOVE', planItemId, timeRange },
      } })
      return [result?.outcome ?? result?.code, (result?.data as { versionNo?: number })?.versionNo ?? null]
    }
    const withoutNewConfirmation = await move(range('09:05', '10:15'))
    const shortened = await move(range('09:00', '09:50'))
    const moved: DayPlanVO = await data('GET', dayPath)
    const movedHistory: PlanVersionPageVO = await data('GET', dayPath + '/plan-versions')
    const project = (row: DayPlanVO['items'][number] | PlanVersionPageVO['items'][number]['items'][number]) =>
      [row.title, row.workIntent, row.delayedRest]
    expect(JSON.stringify({ unconfirmed, restOccupied, workOccupied, strictPreference, strict, changedPreference, saved, relaxedPreference,
      current: current.items.map(project), history: versions.items[0]?.items.map(project),
      reportedFreeSlots: current.freeSlots.filter(slot => slot.activityTag?.activityTagId === activityTagId)
        .map(slot => [slot.startAt, slot.endAt]), visibleRest,
      moved: { withoutNewConfirmation, shortened, sameItem: moved.items[0].planItemId === planItemId,
        restByVersion: movedHistory.items.map(version => [version.versionNo, version.items[0].delayedRest ?? null]) },
      horizontalOverflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    }, null, 2) + '\n').toMatchSnapshot('create-formal-plan-delayed-rest.json')
  })
})

test('MCP 省略投入方式仍需明确确认长安排的休息', async ({ page, service }) => {
  const { createTask, data } = await goalTestSession(page, service)
  const { items: tags }: ActivityTagListVO = await data('GET', '/activity-tags')
  const activityTagId = tags.find(tag => tag.builtinCode === 'WORK')!.activityTagId
  const businessDate = '2026-11-17'
  const dayPath = '/days/' + businessDate
  await data('PUT', '/schedule/template', {
    baseSlots: [{ startTime: '09:00', endTime: '15:00', activityTagId, fixedOccupied: false }], weekdayOverrides: [],
  })
  const range = (start: string, end: string) => ({
    start: { local: businessDate + 'T' + start }, end: { local: businessDate + 'T' + end },
  })
  const taskId = await createTask({ name: '核对预算', activityTagId })
  const item = { taskId, kind: 'TASK', activityTagId, aiReason: null, timeRange: range('09:00', '10:10') }
  await withGoalMcpClient(service.home, async client => {
    const create = async (items: typeof item[]) => {
      const { structuredContent: result } = await client.callTool({ name: 'create_day_plan',
        arguments: { businessDate, items } })
      return result?.outcome ?? result?.code
    }
    const omittedOnCreate = await create([item])
    const short = await create([{ ...item, timeRange: range('09:00', '09:40') }])
    const day: DayPlanVO = await data('GET', dayPath)
    const apply = async (change: object) => {
      const { structuredContent: result } = await client.callTool({ name: 'apply_plan_item_change',
        arguments: { businessDate, change } })
      return result?.outcome ?? result?.code
    }
    const omittedOnMove = await apply({ kind: 'MOVE', planItemId: day.items[0]?.planItemId,
      timeRange: range('09:10', '10:20') })
    const omittedOnAdd = await apply({ kind: 'ADD', item: { ...item, timeRange: range('11:00', '12:10') } })
    const latest: DayPlanVO = await data('GET', dayPath)
    expect(JSON.stringify({ omittedOnCreate, short, omittedOnMove, omittedOnAdd,
      version: latest.formalPlan?.versionNo, minutes: latest.items.map(row => row.plannedMinutes),
    }, null, 2) + '\n').toMatchSnapshot('create-formal-plan-omitted-confirmation.json')
  })
})

test('跨业务日的确认休息按实际覆盖的下一日作息核对', async ({ page, service }) => {
  const { createTask, data } = await goalTestSession(page, service, '2026-11-17', '00:00')
  const { items: tags }: ActivityTagListVO = await data('GET', '/activity-tags')
  const activityTagId = tags.find(tag => tag.builtinCode === 'WORK')!.activityTagId
  const meal = tags.find(tag => tag.builtinCode === 'MEAL')!.activityTagId
  const workDate = '2026-11-18'
  const restDate = '2026-11-19'
  await data('PUT', '/schedule/template', {
    baseSlots: [{ startTime: '00:00', endTime: '00:00', activityTagId, fixedOccupied: false }], weekdayOverrides: [],
  })
  const exception = await data('POST', '/schedule/exceptions', {
    businessDate: restDate,
    slots: [
      { start: null, end: { local: restDate + 'T00:10' }, activityTagId, fixedOccupied: false },
      { start: { local: restDate + 'T00:10' }, end: { local: restDate + 'T00:15' },
        activityTagId: meal, fixedOccupied: true },
    ],
  })
  const taskId = await createTask({ name: '夜间面试', activityTagId })
  const item = { taskId, kind: 'TASK', activityTagId, aiReason: null,
    confirmedDelayedRest: { delayMinutes: 20, restMinutes: 10 },
    timeRange: { start: { local: workDate + 'T22:55' }, end: { local: restDate + 'T00:05' } },
  }
  await withGoalMcpClient(service.home, async client => {
    const write = async () => {
      const { structuredContent: result } = await client.callTool({ name: 'create_day_plan',
        arguments: { businessDate: workDate, items: [item] } })
      const conflicts = result?.schedulingConflicts as DayPlanVO['items'][number]['schedulingConflicts']
      return { result: result?.outcome ?? result?.code, rest: conflicts?.map(({ anchorAt, missingBreak }) =>
        [anchorAt, missingBreak?.gapMinutes, missingBreak?.requiredMinutes, missingBreak?.delayedRestUnavailable]) }
    }
    const occupied = await write()
    await data('DELETE', '/schedule/exceptions/' + exception.exceptionId + '?baseVersion=' + exception.version)
    const available = await write()
    const day: DayPlanVO = await data('GET', '/days/' + workDate)
    await service.setClock('2026-11-18T04:00:00Z')
    const nextPlan = async () => {
      const reply = await client.callTool({ name: 'get_day_plan', arguments: { businessDate: restDate } })
      if (reply.isError) throw new Error(JSON.stringify(reply.structuredContent))
      return reply.structuredContent as unknown as DayPlanVO
    }
    const freeBefore = (await nextPlan()).freeSlots.map(({ startAt, endAt }) => [startAt, endAt])
    const morningTask = await createTask({ name: '整理面试笔记', activityTagId })
    const range = (start: string, end: string) => ({
      start: { local: restDate + 'T' + start }, end: { local: restDate + 'T' + end },
    })
    const morningWork = (start: string, end: string) => ({
      taskId: morningTask, kind: 'TASK', activityTagId, aiReason: null, timeRange: range(start, end),
    })
    const apply = async (name: string, args: object) => {
      const { structuredContent: result } = await client.callTool({ name, arguments: { businessDate: restDate, ...args } })
      const conflicts = result?.schedulingConflicts as DayPlanVO['items'][number]['schedulingConflicts'] | undefined
      return [result?.outcome ?? result?.code, conflicts?.map(({ type }) => type) ?? []]
    }
    const workOverlap = await apply('create_day_plan', { items: [morningWork('00:00', '00:05')] })
    const restOverlap = await apply('create_day_plan', { items: [morningWork('00:05', '00:15')] })
    const afterFailedCreates = (await nextPlan()).formalPlan?.versionNo ?? null
    const adjacent = await apply('create_day_plan', { items: [morningWork('00:15', '00:25')] })
    const planItemId = (await nextPlan()).items[0]?.planItemId
    const single = await apply('apply_plan_item_change', {
      change: { kind: 'MOVE', planItemId, timeRange: range('00:01', '00:04') },
    })
    const batch = await apply('apply_day_plan_replan', { changes: [
      { kind: 'ADD', item: morningWork('00:30', '00:40') },
      { kind: 'MOVE', planItemId, timeRange: range('00:06', '00:12') },
    ] })
    const next = await nextPlan()
    const previous: DayPlanVO = await data('GET', '/days/' + workDate)
    await data('PATCH', '/plan-items/' + previous.items[0].planItemId, {
      basePlanVersion: 0,
      timeRange: { start: { local: workDate + 'T22:55' }, end: { local: workDate + 'T23:40' } },
    })
    const freeAfterPriorMove = (await nextPlan()).freeSlots.map(({ startAt, endAt }) => [startAt, endAt])
    const previousHistory: PlanVersionPageVO = await data('GET', '/days/' + workDate + '/plan-versions')
    expect(JSON.stringify({ occupied, available, date: day.day.businessDate,
      items: day.items.map(row => [row.timeRange.startAt, row.timeRange.endAt, row.plannedMinutes,
        row.delayedRest, row.schedulingConflicts.map(conflict => conflict.type)]),
      nextDay: { freeBefore, workOverlap, restOverlap, afterFailedCreates, adjacent, single, batch,
        version: next.formalPlan?.versionNo, times: next.items.map(({ timeRange }) => [timeRange.startAt, timeRange.endAt]),
        previousVersion: previous.formalPlan?.versionNo, freeAfterPriorMove,
        previousRestByVersion: previousHistory.items.map(version => [version.versionNo, version.items[0].delayedRest?.restMinutes ?? null]) },
    }, null, 2) + '\n').toMatchSnapshot('create-formal-plan-cross-day-rest.json')
  })
})

test('Web 新增和移动保护已确认的休息窗口', async ({ page, service }) => {
  const { createTask, data, request } = await goalTestSession(page, service)
  const { items: tags }: ActivityTagListVO = await data('GET', '/activity-tags')
  const activityTagId = tags.find(tag => tag.builtinCode === 'WORK')!.activityTagId
  const businessDate = '2026-11-17'
  const dayPath = '/days/' + businessDate
  const range = (start: string, end: string) => ({
    start: { local: businessDate + 'T' + start }, end: { local: businessDate + 'T' + end },
  })
  await data('PUT', '/schedule/template', {
    baseSlots: [{ startTime: '09:00', endTime: '12:00', activityTagId, fixedOccupied: false }], weekdayOverrides: [],
  })
  const interview = await createTask({ name: '连续面试', activityTagId })
  const taskId = await createTask({ name: '整理材料', activityTagId })
  const task = { kind: 'TASK', activityTagId, taskId }
  const saved = await withGoalMcpClient(service.home, async client => {
    const { structuredContent } = await client.callTool({ name: 'create_day_plan',
      arguments: { businessDate, items: [
        { ...task, taskId: interview, aiReason: null, timeRange: range('09:00', '10:10'),
          confirmedDelayedRest: { delayMinutes: 20, restMinutes: 10 } },
        { ...task, aiReason: null, timeRange: range('10:30', '11:00') },
      ] } })
    return structuredContent?.outcome ?? structuredContent?.code
  })
  const initial: DayPlanVO = await data('GET', dayPath)
  const summarize = (status: number, body: { code: string; schedulingConflicts?: DayPlanVO['items'][number]['schedulingConflicts'] }) =>
    [status, body.code, body.schedulingConflicts?.map(({ type, missingBreak }) => [type, missingBreak?.delayedRestUnavailable])]
  await service.setClock('2026-11-17T01:00:00Z')
  const added = await request('POST', dayPath + '/plan-items', { ...task,
    basePlanVersion: initial.formalPlan?.planVersion, timeRange: range('10:10', '10:15'),
  })
  const other = initial.items.find(row => row.title === '整理材料')
  await page.goto(service.url + '/day/' + businessDate)
  await page.getByRole('button', { name: '整理材料', exact: true }).last().click()
  await page.getByRole('button', { name: '修改计划时段', exact: true }).click()
  const form = page.getByRole('dialog', { name: '修改计划时段' })
  await form.getByLabel('开始时刻').fill(businessDate + 'T10:15')
  await form.getByLabel('结束时刻').fill(businessDate + 'T10:30')
  const response = page.waitForResponse(res => res.url().endsWith('/plan-items/' + other?.planItemId)
    && res.request().method() === 'PATCH')
  await form.getByRole('button', { name: '保存', exact: true }).click()
  const moved = await response
  const feedback = await form.getByRole('alert').innerText()
  const latest: DayPlanVO = await data('GET', dayPath)
  const history: PlanVersionPageVO = await data('GET', dayPath + '/plan-versions')
  expect(JSON.stringify({ saved, feedback, added: summarize(added.status, added.body), moved: summarize(moved.status(), await moved.json()),
    current: latest.items.map(row => [row.title, row.timeRange.startAt, row.delayedRest ?? null]),
    versions: history.items.map(version => version.versionNo),
    horizontalOverflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  }, null, 2) + '\n').toMatchSnapshot('create-formal-plan-web-rest-protection.json')
})

test('跨周期推进保留任务、实绩及历史，今天的偏差由 Web 局部调整', async ({ page, service }) => {
  const { createTask, data, mcp } = await goalTestSession(page, service)
  const { items: tags }: ActivityTagListVO = await data('GET', '/activity-tags')
  const activityTagId = tags.find(tag => tag.builtinCode === 'WORK')!.activityTagId
  const businessDate = '2026-11-17'
  const dayPath = '/days/' + businessDate
  await data('PUT', '/schedule/template', {
    baseSlots: [{ startTime: '09:00', endTime: '12:00', activityTagId, fixedOccupied: false }], weekdayOverrides: [],
  })
  const taskId = await createTask({ name: '分析回归样本', activityTagId })
  await data('PATCH', '/tasks/' + taskId, { waitingFor: '等待后台分析生成剩余样本' }, mcp)
  const otherId = await createTask({ name: '提交测试报告', activityTagId })
  const items = [
    [taskId, '09:00', '09:50', 'PARTICIPATION'], [taskId, '10:00', '10:40', 'PARTICIPATION'],
    [otherId, '11:00', '11:30', 'OUTCOME'],
  ].map(([taskId, start, end, workIntent]) => ({ kind: 'TASK', taskId, activityTagId, workIntent, aiReason: null,
    timeRange: { start: { local: businessDate + 'T' + start }, end: { local: businessDate + 'T' + end } } }))
  const saved = await withGoalMcpClient(service.home, async client => {
    const { structuredContent } = await client.callTool({ name: 'create_day_plan',
      arguments: { businessDate, items } })
    return structuredContent?.outcome ?? structuredContent?.code
  })
  const initial: DayPlanVO = await data('GET', dayPath)
  const [first, second] = initial.items
  expect(JSON.stringify({ saved, items: initial.items.map(row => [row.title, row.workIntent]) }, null, 2) + '\n')
    .toMatchSnapshot('day-plan-focus-deviation-setup.json')
  const initialSchedule = await data('GET', '/schedule/effective?from=' + businessDate + '&to=' + businessDate) as EffectiveScheduleVO
  const act = async (item: DayPlanVO['items'][number], start: string, end: string, status: string) => {
    await service.setClock(businessDate + 'T' + start + ':00Z')
    const resource = '/plan-items/' + item.planItemId
    const segment = await data('POST', resource + '/timer', { baseVersion: item.execution.version })
    await service.setClock(businessDate + 'T' + end + ':00Z')
    const running: DayPlanVO = await data('GET', dayPath)
    const current = running.items.find(row => row.planItemId === item.planItemId)!
    await data('POST', resource + '/execution/status', { baseVersion: current.execution.version, status,
      stopRunningSegmentId: segment.segmentId })
  }
  await act(first, '01:00', '01:55', 'INCOMPLETE')
  const beforeEdit: DayPlanVO = await data('GET', dayPath)
  await page.goto(service.url + '/day/' + businessDate)
  await page.getByRole('button', { name: '分析回归样本', exact: true }).nth(1).click()
  const proposedWork = await page.getByText('按参与时间推进', { exact: true }).innerText()
  await page.getByRole('button', { name: '修改计划时段', exact: true }).click()
  const edit = page.getByRole('dialog', { name: '修改计划时段' })
  await edit.getByLabel('开始时刻').fill(businessDate + 'T10:10')
  await edit.getByLabel('结束时刻').fill(businessDate + 'T10:50')
  await edit.getByRole('button', { name: '保存', exact: true }).click()
  await edit.waitFor({ state: 'hidden' })
  const afterEdit: DayPlanVO = await data('GET', dayPath)
  await act(afterEdit.items[1], '02:10', '02:25', 'COMPLETED')
  const final: DayPlanVO = await data('GET', dayPath)
  const versions: PlanVersionPageVO = await data('GET', dayPath + '/plan-versions')
  const finalSchedule = await data('GET', '/schedule/effective?from=' + businessDate + '&to=' + businessDate) as EffectiveScheduleVO
  const task = await data('GET', '/tasks/' + taskId)
  const project = (day: DayPlanVO) => [day.formalPlan?.versionNo, day.items.map(item =>
    [item.title, item.timeRange.startAt, item.plannedMinutes, item.execution.status, item.execution.actualSeconds])]
  expect(JSON.stringify({ beforeEdit: project(beforeEdit), final: project(final), proposedWork,
    identity: [final.items[0].planItemId === first.planItemId, final.items[1].planItemId === second.planItemId,
      final.items.filter(item => item.task?.taskId === taskId).length],
    originalExecution: JSON.stringify(beforeEdit.items[0].execution) === JSON.stringify(final.items[0].execution),
    task: [task.task.status, task.task.waitingFor],
    versions: versions.items.map(version => [version.versionNo, version.change.channel,
      version.items.filter(item => item.task?.taskId === taskId).map(item => [item.timeRange.startAt, item.workIntent])]),
    sameSchedule: JSON.stringify(initialSchedule) === JSON.stringify(finalSchedule),
    horizontalOverflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  }, null, 2) + '\n').toMatchSnapshot('day-plan-focus-deviations.json')
})

test.describe('已有正式计划的规划空间升级专注周期结构', () => {
  const previousJar = process.env.PLANLOOM_TEST_PRE_FOCUS_CYCLE_JAR
  test.use({ initialJar: previousJar })
  test.skip(!previousJar, '需要包含 V23 的升级前打包服务')

  test('升级保留生活快照、原任务、执行时段及首版核实结果', async ({ page, service }) => {
    const { mcp, createTask, data } = await goalTestSession(page, service)
    const { items: tags }: ActivityTagListVO = await data('GET', '/activity-tags')
    const work = tags.find(tag => tag.builtinCode === 'WORK')!
    const meal = tags.find(tag => tag.builtinCode === 'MEAL')!
    const taskId = await createTask({ name: '旧计划中的工作', activityTagId: work.activityTagId })
    const businessDate = '2026-11-17'
    const dayPath = '/days/' + businessDate
    await data('PATCH', '/activity-tags/' + meal.activityTagId, { baseVersion: meal.version, includeInPlan: true })
    await data('PUT', '/schedule/template', {
      baseSlots: [
        { startTime: '09:00', endTime: '10:10', activityTagId: work.activityTagId, fixedOccupied: false },
        { startTime: '10:20', endTime: '10:50', activityTagId: meal.activityTagId, fixedOccupied: false },
      ], weekdayOverrides: [],
    })
    const range = (start: string, end: string) => ({
      start: { local: businessDate + 'T' + start }, end: { local: businessDate + 'T' + end },
    })
    const original = { items: [
      { kind: 'TASK', taskId, activityTagId: work.activityTagId, aiReason: '保留旧安排理由', timeRange: range('09:00', '10:10') },
      { kind: 'LIFE', activityTagId: meal.activityTagId, aiReason: null, timeRange: range('10:20', '10:50') },
    ] }
    const originalKey = randomUUID()
    const created = await page.request.post(service.url + '/api' + dayPath + '/plan', {
      headers: { ...mcp, 'Idempotency-Key': originalKey }, data: original,
    })
    if (!created.ok()) throw new Error(await created.text())
    const publishedOperationId = created.headers()['operation-id']
    await service.setClock(businessDate + 'T01:00:00Z')
    const current: DayPlanVO = await data('GET', dayPath)
    const path = '/plan-items/' + current.items[0].planItemId
    const segment = await data('POST', path + '/timer', { baseVersion: current.items[0].execution.version })
    await service.setClock(businessDate + 'T01:20:00Z')
    await data('POST', '/execution-segments/' + segment.segmentId + '/stop', { baseVersion: segment.version })
    const readPlan = async () => ({ day: await data('GET', dayPath) as DayPlanVO,
      history: await data('GET', dayPath + '/plan-versions') as PlanVersionPageVO })
    const before = await readPlan()
    await service.restartInitialized()
    const latest = await readPlan()
    const schedule: SchedulePageVO = await data('GET', '/schedule')
    // V23 的计划历史未公开操作 ID，但首版保存的回执已返回该标识。
    const historyContents = ({ items, ...page }: PlanVersionPageVO) => ({
      ...page, items: items.map(({ operationId: _operationId, ...fields }) => fields),
    })
    expect(JSON.stringify({ sameVersion: latest.day.formalPlan?.versionNo === before.day.formalPlan?.versionNo,
      sameItems: JSON.stringify(before.day.items) === JSON.stringify(latest.day.items),
      sameHistory: JSON.stringify(historyContents(before.history)) === JSON.stringify(historyContents(latest.history)),
      publishedOperationPreserved: Boolean(publishedOperationId) && latest.history.items[0]?.operationId === publishedOperationId,
      items: latest.day.items.map(item => [item.kind, item.title, item.execution.actualSeconds, item.workIntent ?? null,
        item.delayedRest ?? null, item.plannedMinutes, item.schedulingConflicts.map(conflict => conflict.type)]),
      settings: [schedule.settings.focusMinutes, schedule.settings.restMinutes, schedule.settings.requireOnTimeRest ?? false],
    }, null, 2) + '\n').toMatchSnapshot('focus-cycle-upgrade.json')
  })
})

test('正式计划提交丢响应后从业务版本辨认原始事实、其他渠道和后来修改', async ({ page, service }) => {
  const { createTask, data, request } = await goalTestSession(page, service)
  const { items: tags }: ActivityTagListVO = await data('GET', '/activity-tags')
  const activityTagId = tags.find(tag => tag.builtinCode === 'WORK')!.activityTagId
  await data('PUT', '/schedule/template', {
    baseSlots: [{ startTime: '09:00', endTime: '12:00', activityTagId, fixedOccupied: false }], weekdayOverrides: [],
  })
  const taskId = await createTask({ name: '编写发布说明', activityTagId })
  const businessDate = '2026-11-17'
  const path = '/days/' + businessDate
  const range = (start: string, end: string) => ({
    start: { local: businessDate + 'T' + start }, end: { local: businessDate + 'T' + end },
  })
  const item = { kind: 'TASK', taskId, activityTagId, aiReason: null, timeRange: range('09:00', '09:20') }
  const writes: [string, number, boolean][] = []
  let instead: unknown;
  let oneVersionPerPage = false;
  let historyPages = 0;
  const proxy = createServer(async (incoming, outgoing) => {
    try {
      const method = incoming.method!
      const headers = new Headers()
      for (const name of ['authorization', 'content-type', 'idempotency-key']) {
        const value = incoming.headers[name]
        if (typeof value === 'string') headers.set(name, value)
      }
      const chunks = []
      for await (const chunk of incoming) chunks.push(chunk)
      const url = new URL(incoming.url!, service.url);
      if (oneVersionPerPage && url.pathname.endsWith('/plan-versions')) {
        url.searchParams.set('limit', '1');
        historyPages++;
      }
      const bodySent = instead;
      if (method === 'POST') instead = undefined;
      const upstream = await fetch(url, {
        method, headers, body: method === 'POST' ? bodySent ? JSON.stringify(bodySent) : Buffer.concat(chunks) : undefined,
      })
      const body = await upstream.text()
      if (method === 'POST') {
        writes.push([incoming.url!, upstream.status, 'idempotency-key' in incoming.headers])
        if (writes.length === 1 || (upstream.ok && (
          incoming.url!.endsWith('/plan-replans') || (oneVersionPerPage && incoming.url!.endsWith('/plan-item-changes'))
        ))) {
          outgoing.destroy()
          return
        }
      }
      outgoing.writeHead(upstream.status, { 'Content-Type': upstream.headers.get('content-type')! })
      outgoing.end(body)
    } catch {
      outgoing.destroy()
    }
  }).listen(0, '127.0.0.1')
  await once(proxy, 'listening')
  try {
    const connection = await mkdtemp(join(service.userHome, 'plan-history-'))
    await writeFile(join(connection, 'config.json'), JSON.stringify({ port: (proxy.address() as AddressInfo).port }))
    await writeFile(join(connection, 'mcp-token'), await service.mcpToken(), { mode: 0o600 })
    await withGoalMcpClient(connection, async client => {
      const read = async (args: { businessDate: string; limit?: number; before?: string }) => {
        const reply = await client.callTool({ name: 'list_plan_versions', arguments: args })
        if (reply.isError) throw new Error(JSON.stringify(reply))
        return reply.structuredContent as unknown as PlanVersionPageVO
      }
      const call = async (name: string, args: Record<string, unknown>) => {
        const { structuredContent: value } = await client.callTool({ name, arguments: args })
        return value?.code ?? value?.outcome
      }
      const initiallyEmpty = await read({ businessDate })
      const payload = { businessDate, items: [item] }
      const response = await client.callTool({ name: 'create_day_plan', arguments: payload });
      const lost = response.structuredContent?.code;
      const readBack = response.structuredContent?.readBack as { goalReached: boolean; fields: { matchingVersions: { versionNo: number }[] } };
      const automatic = [readBack?.goalReached, readBack?.fields.matchingVersions.map(version => version.versionNo)];
      const confirmed = await read({ businessDate });
      const duplicate = await call('create_day_plan', payload)
      const initial: DayPlanVO = await data('GET', path)
      const [planned] = initial.items
      const failedBatch = await call('apply_day_plan_replan', { businessDate, changes: [
        { kind: 'MOVE', planItemId: planned.planItemId, timeRange: range('09:30', '09:50') },
        { kind: 'REMOVE', planItemId: '99999999', basePlanVersion: 0 },
      ] })
      const afterFailure = await read({ businessDate })
      const extraId = await createTask({ name: '补充发布校验', activityTagId })
      const batchArgs = { businessDate, changes: [
        { kind: 'ADD', item: { ...item, taskId: extraId, timeRange: range('10:30', '10:50') } },
        { kind: 'MOVE', planItemId: planned.planItemId, timeRange: range('09:40', '10:00') },
      ] };
      const lostBatchReply = await client.callTool({ name: 'apply_day_plan_replan', arguments: batchArgs });
      const observedBatch = lostBatchReply.structuredContent?.readBack as typeof readBack;
      const lostBatch = [lostBatchReply.structuredContent?.code, observedBatch?.goalReached,
        observedBatch?.fields.matchingVersions.map(version => version.versionNo)];
      const committedBatch = await read({ businessDate });
      const extraItem = (await read({ businessDate })).items[0].items.find(row => row.task?.taskId === extraId)!;
      const proposed = { kind: 'MOVE', planItemId: planned.planItemId, timeRange: range('09:10', '09:30') };
      const concurrent = { kind: 'MOVE', planItemId: extraItem.planItemId, timeRange: range('11:00', '11:20') };
      instead = { changes: [proposed, concurrent] };
      const observed = async (tool: 'apply_plan_item_change' | 'apply_day_plan_replan', change: typeof proposed) => {
        const reply = await client.callTool({ name: tool, arguments: tool === 'apply_plan_item_change'
          ? { businessDate, change } : { businessDate, changes: [change] } });
        const result = reply.structuredContent?.readBack as typeof readBack;
        return [reply.structuredContent?.code, result?.goalReached, result?.fields.matchingVersions.map(row => row.versionNo)];
      };
      const largerGroup = await observed('apply_day_plan_replan', proposed);
      // 第二次提交未送达，同值来自前面的批次，真正的匹配版本在后继页。
      const copy = { kind: 'MOVE', planItemId: planned.planItemId, timeRange: range('09:40', '10:00') };
      const reset = await call('apply_plan_item_change', { businessDate, change: copy });
      instead = { changes: [proposed] };
      await observed('apply_day_plan_replan', proposed);
      oneVersionPerPage = true;
      instead = { changes: [{ ...concurrent, timeRange: range('11:25', '11:45') }] };
      const earlierVersion = await observed('apply_day_plan_replan', proposed);
      const specifiedVersion = await observed('apply_plan_item_change', proposed);
      oneVersionPerPage = false;
      await service.setClock('2026-11-17T01:00:00Z')
      const moved = await request('PATCH', '/plan-items/' + planned.planItemId, {
        basePlanVersion: planned.planVersion, timeRange: range('09:30', '09:50'),
      })
      await service.setClock('2026-11-17T02:00:00Z')
      const latest = await read({ businessDate, limit: 1 })
      const prior = await read({ businessDate, before: latest.nextCursor ?? undefined })
      const other = await read({ businessDate: '2026-11-18' })
      const webHistory: PlanVersionPageVO = await data('GET', path + '/plan-versions')
      const snapshot = (history: PlanVersionPageVO) => history.items.map(row => ({
        version: row.versionNo, current: row.isCurrent, source: row.change.channel,
        contents: row.items.map(entry => [entry.title, entry.timeRange.startAt]),
        changes: row.changes.map(entry => [entry.kind, entry.before?.startAt, entry.after?.startAt]),
      }))
      expect(JSON.stringify({
        initiallyEmpty, lost, automatic, confirmed: snapshot(confirmed), duplicate, failedBatch,
        afterFailure: snapshot(afterFailure), lostBatch, committedBatch: snapshot(committedBatch),
        webMove: moved.status, latest: snapshot(latest), older: snapshot(prior),
        linkedOperations: [Boolean(confirmed.items[0]?.operationId),
          confirmed.items[0]?.operationId === prior.items.at(-1)?.operationId,
          latest.items[0]?.operationId === webHistory.items[0]?.operationId,
          latest.items[0]?.operationId !== prior.items[0]?.operationId],
        other, writes, largerGroup, reset, earlierVersion, specifiedVersion, historyPages,
      }, null, 2) + '\n').toMatchSnapshot('plan-versions-write-evidence.json')
    })
  } finally {
    proxy.close()
    await once(proxy, 'close')
  }
})
