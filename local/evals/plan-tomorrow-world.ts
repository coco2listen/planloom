import type { IsolatedInstance } from './instance.ts'

export const today = '2026-03-18'
export const tomorrow = '2026-03-19'
export const following = '2026-03-20'
export const day = (date: string) => '/api/days/' + date

type Change = {
  step: string; path: string; method: 'POST' | 'PUT' | 'PATCH'; body?: unknown; channel?: 'WEB' | 'MCP';
}
type ScheduleRange = { start: string; end: string; tag: string }

export function scheduleSlots(ranges: ScheduleRange[], fixedTag: string) {
  const slots = []
  let boundary: { local: string } | null = null
  for (const { start, end, tag } of ranges) {
    const next = { local: tomorrow + 'T' + start }
    if (boundary?.local !== next.local) {
      slots.push({ start: boundary, end: next, activityTagId: fixedTag, fixedOccupied: true, activityName: '固定占用' })
    }
    boundary = { local: tomorrow + 'T' + end }
    slots.push({ start: next, end: boundary, activityTagId: tag, fixedOccupied: false })
  }
  slots.push({ start: boundary, end: null, activityTagId: fixedTag, fixedOccupied: true, activityName: '固定占用' })
  return slots
}

export function planTomorrowWorld(service: IsolatedInstance) {
  const steps: Change[] = []
  async function write<T>(change: Change) {
    steps.push(change)
    return service.data<T>(change.path, { method: change.method, body: change.body, channel: change.channel })
  }

  return {
    steps, write,
    async resetDraft() {
      const draft = await service.data<{ draftId: string; draftVersion: number }>(day(tomorrow) + '/draft')
      await write({ step: '关闭种子的活动草稿', method: 'POST', path: '/api/drafts/' + draft.draftId + '/reject',
        body: { baseDraftVersion: draft.draftVersion, reason: '按当前作息重新规划' } })
    },
    async settleToday() {
      const { runningTimer } = await service.data<{ runningTimer: { segmentId: string; version: number } }>(day(today))
      await write({ step: '结束今日的计时', method: 'POST', path: '/api/execution-segments/' + runningTimer.segmentId + '/stop',
        body: { baseVersion: runningTimer.version, endedAt: { local: today + 'T12:50' } } })
      const { items } = await service.data<{ items: { planItemId: string; execution: { version: number } }[] }>(day(today))
      const item = items[0]
      await write({ step: '用户确认该计划项已完成', method: 'POST', path: '/api/plan-items/' + item.planItemId + '/execution/status',
        body: { baseVersion: item.execution.version, status: 'COMPLETED' } })
      await write({ step: '用户确认今日复盘', method: 'POST', path: day(today) + '/review/confirmation' })
    },
    async disableTimeRules(scope: 'all' | 'date' = 'all') {
      const rules = await service.data<{ items: { ruleId: string; body: string; version: number }[] }>('/api/rules?date=' + tomorrow)
      for (const rule of rules.items.filter(rule => rule.body.startsWith('3 月 19 日上午只学英语') ||
        (scope === 'all' && rule.body === '数学任务安排在上午'))) {
        const path = '/api/rules/' + rule.ruleId + '/disable'
        const { previewBasis } = await write<{ previewBasis: unknown }>({ step: '预检排除种子的时段冲突规则', method: 'POST',
          path: path + '/preview', body: { baseVersion: rule.version } })
        await write({ step: '停用种子的时段冲突规则', method: 'POST', path, body: { baseVersion: rule.version, previewBasis } })
      }
    },
    async configureTomorrow(ranges: ScheduleRange[], fixedTag: string) {
      const slots = scheduleSlots(ranges, fixedTag)
      await write({ step: '配置适合本用例的空档', method: 'POST', path: '/api/schedule/exceptions',
        body: { businessDate: tomorrow, slots } })
    },
  }
}
