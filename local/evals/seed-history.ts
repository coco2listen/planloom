import { z } from 'zod'
import type { IsolatedInstance } from './instance.ts'

export const historyDaySchema = z.strictObject({
  date: z.iso.date(),
  plan: z.enum(['RECORDED', 'ZERO', 'ABSENT', 'RUNNING']),
  confirm: z.boolean().default(false),
  voidActivity: z.boolean().default(false),
  disposition: z.boolean().default(false),
})
type HistoryDay = z.output<typeof historyDaySchema>

export async function writeHistory(instance: IsolatedInstance, entries: HistoryDay[], taskId: string, activityTagId: string) {
  for (const entry of entries) {
    const { date, plan, confirm, voidActivity, disposition } = entry
    const timeRange = (start: string, end: string) => ({
      start: { local: date + 'T' + start }, end: { local: date + 'T' + end },
    })
    let planItemId: string | undefined
    if (plan !== 'ABSENT') {
      const draft = await instance.data<{ draftId: string; draftVersion: number; items: { planItemId: string }[] }>(
        '/api/days/' + date + '/draft', {
          method: 'PUT', channel: 'MCP',
          body: {
            draftId: null, baseDraftVersion: null, aiSummary: '稳定推进长难句练习并预留复习时间',
            items: [{ kind: 'TASK', taskId, activityTagId, timeRange: timeRange('09:00', '09:50'), aiReason: '核对长难句结构' }],
            unscheduledTasks: [],
          },
        })
      await instance.data('/api/drafts/' + draft.draftId + '/publish', {
        method: 'POST', body: { baseDraftVersion: draft.draftVersion },
      })
      planItemId = draft.items[0].planItemId
    }
    await instance.setClock(date + 'T04:00:00Z')
    if (planItemId && plan === 'RUNNING') {
      await instance.data('/api/plan-items/' + planItemId + '/timer', {
        method: 'POST', body: { baseVersion: 0 },
      })
      const readBack = await instance.data<{ items: { execution: { version: number } }[] }>('/api/days/' + date)
      await instance.data('/api/plan-items/' + planItemId + '/disposition', {
        method: 'PATCH', channel: 'MCP',
        body: { baseVersion: readBack.items[0].execution.version, disposition: { kind: 'DEFER', notBeforeDate: '2026-03-19' } },
      })
    }
    if (planItemId && plan === 'RECORDED') {
      const execution = '/api/plan-items/' + planItemId
      await instance.data(execution + '/execution-segments', {
        method: 'POST', body: { baseVersion: 0, timeRange: timeRange('09:00', '09:30') },
      })
      const readBack = await instance.data<{ items: { execution: { version: number } }[] }>('/api/days/' + date)
      await instance.data(execution + '/execution/status', {
        method: 'POST', body: { baseVersion: readBack.items[0].execution.version, status: disposition ? 'INCOMPLETE' : 'COMPLETED' },
      })
      const activity = await instance.data<{ unplannedActivityId: string; version: number }>(
        '/api/days/' + date + '/unplanned-activities', {
          method: 'POST', body: { name: '查看例句', taskId, activityTagId, timeRange: timeRange('10:00', '10:15') },
        })
      const activityPath = '/api/unplanned-activities/' + activity.unplannedActivityId
      if (voidActivity) await instance.data(activityPath + '/void', {
        method: 'POST', body: { baseVersion: activity.version },
      })
      if (disposition) await instance.data(activityPath + '/disposition', {
        method: 'PATCH', channel: 'MCP', body: { baseVersion: activity.version, disposition: { kind: 'CONTINUE' } },
      })
    }
    if (confirm) await instance.data('/api/days/' + date + '/review/confirmation', { method: 'POST' })
  }
}
