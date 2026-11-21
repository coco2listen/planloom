import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { expect } from '@playwright/test'
import type { DueReviewRoundListVO } from '../src/features/repetition/types/repetition'
import { test } from './isolated-server'
import { designEvidence } from './visual-evidence'

test.use({ initialClock: '2026-11-16T04:00:00Z' })

test('到期复习轮次按原任务与完整归属路径判定，Web 和 MCP 读取同一事实', async ({ page, service }, info) => {
  await page.goto(service.url + '/setup')
  await page.getByLabel('业务时区', { exact: true }).fill('Asia/Shanghai')
  await page.getByLabel('位置', { exact: true }).fill(service.workspace)
  await page.getByRole('button', { name: '确认创建' }).click()
  await page.waitForURL('**/day/2026-11-16')
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')!
  const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(csrf.value) }
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  async function post(path: string, data: object, headers = mcp) {
    const response = await page.request.post(service.url + '/api' + path, {
      data, headers: { ...headers, 'Idempotency-Key': randomUUID() },
    })
    if (!response.ok()) throw new Error(path + ' ' + await response.text())
    return (await response.json()).data
  }
  async function task(name: string, input: object = {}, review = true) {
    const row = await post('/tasks', { name, needsReview: review, ...input })
    if (review) {
      const path = '/tasks/' + row.taskId + '/complete'
      const { previewBasis } = await post(path + '/preview', { baseVersion: row.version }, web)
      await post(path, { baseVersion: row.version, previewBasis }, web)
    }
    return String(row.taskId)
  }
  const independent = await task('独立任务', { executionScope: '第 1–10 题', completionCriteria: '全部独立完成' })
  const parent = await task('父任务', {}, false)
  await task('上级已暂停', { parentTaskId: parent })
  const predecessor = await task('前置任务', {}, false)
  const noDependencyCheck = await task('前置依赖未完成')
  const pausedSequence = await task('序列已暂停')
  const goal = await post('/goals', {
    name: '复习归属', phases: [{ clientRef: 'phase', name: '未开始阶段' }],
  })
  const goalId = String(goal.goal.goal.goalId)
  const phaseId = String(goal.idMappings[0].id)
  await task('有效目标归属', { attributions: [{ goalId }] })
  const paused = await task('里程碑已暂停', { attributions: [{ goalId }] })
  const cancelled = await task('里程碑已取消', { attributions: [{ goalId }] })
  const phaseBlocked = await task('里程碑的阶段未开始', { attributions: [{ goalId }] })

  // 用真实迁移约束准备任务完成后变化的历史关系。读值经正常 HTTP 验收。
  const db = new DatabaseSync((await service.readWorkspace()).database.path)
  try {
    db.exec('PRAGMA foreign_keys = ON; BEGIN IMMEDIATE')
    db.prepare("UPDATE task SET status = 'PAUSED' WHERE id = ?").run(parent)
    db.prepare("UPDATE review_sequence SET status = 'PAUSED' WHERE task_id = ?").run(pausedSequence)
    db.prepare("UPDATE review_sequence SET interval_days_1 = 3 WHERE task_id = ?").run(independent)
    db.prepare('INSERT INTO task_dependency (task_id, depends_on_task_id, created_at) VALUES (?, ?, 0)')
      .run(noDependencyCheck, predecessor)
    for (const [taskId, milestoneId, phase, status] of [
      [paused, 1, null, 'PAUSED'],
      [cancelled, 2, null, 'CANCELLED'],
      [phaseBlocked, 3, phaseId, 'NOT_ACHIEVED'],
    ] as const) {
      db.prepare('INSERT INTO milestone (id, goal_id, phase_id, name, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 0, 0)')
        .run(milestoneId, goalId, phase, status, status)
      db.prepare('UPDATE task_goal_link SET milestone_id = ? WHERE task_id = ?').run(milestoneId, taskId)
    }
    db.exec('COMMIT')
  } finally {
    db.close()
  }
  async function due(date: string, headers: Record<string, string>) {
    const response = await page.request.get(service.url + '/api/review-rounds/due?' + new URLSearchParams({ date }), { headers })
    return { status: response.status(), body: await response.json() }
  }
  async function rows(headers: Record<string, string>) {
    const { status, body } = await due('2026-11-19', headers)
    const data = body.data as DueReviewRoundListVO | undefined
    return { status, code: body.code, total: data?.total, rows: data?.items.map(row => ({
      task: row.task.name, round: row.round, due: row.dueDate, overdue: row.overdueDays,
      interval: row.intervalDays, schedulability: row.reviewSchedulable,
      scope: row.lockedScope, criteria: row.completionCriteria,
    })).sort((a, b) => a.task < b.task ? -1 : a.task > b.task ? 1 : 0) }
  }
  const invalid = await due('2026-02-30', web)
  const token = await due('2026-11-19', { Authorization: 'Bearer invalid' })
  expect(JSON.stringify({
    web: await rows(web), mcp: await rows(mcp), invalid: [invalid.status, invalid.body.code],
    invalidBearer: [token.status, token.body.code],
  }, null, 2) + '\n').toMatchSnapshot('s3-due-review-rounds.json')

  await test.step('草稿页面显示到期轮次与排程原因', async () => {
    const date = '2026-11-19'
    await service.setClock('2026-11-18T04:00:00Z')
    const created = await page.request.put(service.url + '/api/days/' + date + '/draft', {
      headers: { ...mcp, 'Idempotency-Key': randomUUID() },
      data: { draftId: null, baseDraftVersion: null, aiSummary: null, items: [], unscheduledTasks: [] },
    })
    if (!created.ok()) throw new Error(await created.text())
    const layout = []
    const formal = []
    const tolerance = 7_000
    for (const size of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
      await page.setViewportSize(size)
      await page.goto(service.url + '/day/' + date + '/draft')
      const panel = page.locator('section', { has: page.getByRole('heading', { name: '到期复习' }) })
      await panel.waitFor()
      const labels = (await panel.locator('li').allInnerTexts()).map(text => text.replace(/\s*\n\s*/g, ' '))
        .sort()
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      layout.push({ ...size, overflow, labels })
      await page.evaluate(async () => { await document.fonts.ready })
      const comparison = await designEvidence(info, 'day-draft', size.width, await page.screenshot({ animations: 'disabled' }), 56)
      formal.push({ width: size.width, withinTolerance: comparison.differingPixels <= tolerance })
    }
    expect(JSON.stringify(layout, null, 2) + '\n').toMatchSnapshot('s3-due-review-draft-layout.json')
    if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
      expect(JSON.stringify(formal, null, 2) + '\n').toMatchSnapshot('s3-due-review-draft-formal.json')
    }
  })

})
