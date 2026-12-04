import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import type { DayPlanVO, PlanVersionPageVO } from '../src/features/dayplan/types/dayplan'
import type { ActivityTagListVO, EffectiveScheduleVO, SchedulePageVO } from '../src/features/schedule/types/schedule'
import { goalTestSession } from './goal-detail-fixture'
import { test } from './isolated-server'

test.use({ initialClock: '2026-11-16T19:10:00Z' })

test('下一业务日使用当日例外，并按拟排起点报告连续容量', async ({ page, service }) => {
  const { createTask, data } = await goalTestSession(page, service, '2026-11-16', '04:00')
  const client = new Client({ name: 'planloom-expect-test', version: '1.0.0' })
  try {
    await client.connect(new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL('../../local/dist/planloom-mcp.js', import.meta.url))],
      env: { PLANLOOM_HOME: service.home },
    }))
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
        arguments: { businessDate: date, requestId: randomUUID(), items: [{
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
  } finally {
    await client.close()
  }
})

test('MCP 保存下一业务日正式首版，Web 和历史读回且原请求可重放', async ({ page, service }) => {
  const { createTask, data, mcp, request } = await goalTestSession(page, service)
  const tags: ActivityTagListVO = await data('GET', '/activity-tags')
  const study = tags.items.find(tag => tag.builtinCode === 'STUDY')!.activityTagId
  await data('PUT', '/schedule/template', {
    baseSlots: [{ startTime: '04:00', endTime: '04:00', activityTagId: study, fixedOccupied: false }],
    weekdayOverrides: [],
  })
  const taskId = await createTask({ name: '阅读章节', activityTagId: study })
  const businessDate = '2026-11-17'
  const path = '/days/' + businessDate
  const requestId = randomUUID()
  const item = {
    kind: 'TASK', taskId, activityTagId: study, aiReason: '早上集中阅读',
    timeRange: { start: { local: businessDate + 'T09:30' }, end: { local: businessDate + 'T10:20' } },
  }
  const payload = { businessDate, requestId, items: [item] }
  const client = new Client({ name: 'planloom-expect-test', version: '1.0.0' })
  try {
    await client.connect(new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL('../../local/dist/planloom-mcp.js', import.meta.url))],
      env: { PLANLOOM_HOME: service.home },
    }))
    const call = async (name: string, args = payload) => {
      const result = await client.callTool({ name, arguments: args })
      return result.structuredContent as {
        outcome?: string; code?: string; status?: number; operationId?: string;
        data?: { planId: string; versionNo: number } | null
        schedulingConflicts?: { type: string }[]
      } | undefined
    }
    const webWrite = await request('POST', path + '/plan', { items: [item] })
    const unchecked = await call('get_create_day_plan_result')
    const invalid = await call('create_day_plan', { ...payload, requestId: randomUUID(), items: [item, item] })
    const wrongDate = await call('create_day_plan', { ...payload, requestId: randomUUID(), businessDate: '2026-11-16' })
    const before: DayPlanVO = await data('GET', path)
    const created = await call('create_day_plan')
    expect(JSON.stringify({
      webWrite: [webWrite.status, webWrite.body.code],
      unchecked: unchecked?.data,
      invalid: [invalid?.status, invalid?.code, invalid?.schedulingConflicts?.map(conflict => conflict.type)],
      wrongDate: [wrongDate?.status, wrongDate?.code],
      before: before.formalPlan ?? null,
      created: [created?.outcome, created?.data?.versionNo, Boolean(created?.operationId)],
    }, null, 2) + '\n').toMatchSnapshot('create-formal-plan-mcp.json')
    if (!created?.data) throw new Error('MCP 未返回正式计划回执')
    const duplicate = await call('create_day_plan', { ...payload, requestId: randomUUID() })
    const changed = await call('create_day_plan', { ...payload, items: [] })
    await service.setClock('2026-11-17T13:10:00Z')
    const replayed = await call('create_day_plan')
    const queried = await call('get_create_day_plan_result')
    const http = await page.request.post(service.url + '/api' + path + '/plan/result', {
      headers: { ...mcp, 'Idempotency-Key': requestId }, data: { items: [item] },
    })
    const check = await http.json()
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
    const retained = await call('create_day_plan')
    const edited: DayPlanVO = await data('GET', path)
    const editedHistory: PlanVersionPageVO = await data('GET', path + '/plan-versions')
    expect(JSON.stringify({
      duplicate: [duplicate?.status, duplicate?.code],
      changed: [changed?.status, changed?.code],
      receipt: [JSON.stringify(replayed) === JSON.stringify(created), JSON.stringify(queried) === JSON.stringify(created),
        http.status(), http.headers()['operation-id'] === created.operationId, check.data?.planId === created.data.planId],
      plan: [formal.day.businessDate, formal.formalPlan?.versionNo],
      item: formal.items.map(row => [row.title, row.plannedMinutes, row.execution.status, row.execution.version]),
      history: versions.items.map(version => [
        version.versionNo, version.isCurrent, version.origin, version.change.channel,
        version.items.map(row => [row.title, row.aiReason, row.timeRange]),
      ]),
      rendered: { visibleTask, visibleVersion, visibleReason, horizontalOverflow },
      afterWebEdit: {
        originalReceipt: JSON.stringify(retained) === JSON.stringify(created),
        current: edited.formalPlan?.versionNo,
        versions: editedHistory.items.map(version => [version.versionNo, version.items[0].aiReason]),
      },
    }, null, 2) + '\n').toMatchSnapshot('create-formal-plan-readback.json')
  } finally {
    await client.close()
  }
})
