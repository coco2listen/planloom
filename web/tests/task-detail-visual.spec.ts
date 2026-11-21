import { DatabaseSync } from 'node:sqlite'
import { expect } from '@playwright/test'
import { test } from './isolated-server'
import { designEvidence } from './visual-evidence'

test.use({ initialClock: '2026-11-16T14:00:00Z' })

test('任务详情用正式画板的任务、执行与投入记录两个视口的差异', async ({ page, request, service }, info) => {
  await page.goto(service.url + '/setup')
  await page.getByLabel('业务时区', { exact: true }).fill('Asia/Shanghai')
  await page.getByLabel('位置', { exact: true }).fill(service.workspace)
  await page.getByRole('button', { name: '确认创建' }).click()
  await page.waitForURL(/\/day\/2026-11-16$/)
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const tags = await request.get(service.url + '/api/activity-tags?category=TASK', {
    headers: { 'Sec-Fetch-Site': 'same-origin' },
  })
  const study: string = (await tags.json()).data.items.find((item: { name: string }) => item.name === '学习').activityTagId
  const post = async (path: 'goals' | 'tasks', key: string, input: object) => {
    const response = await request.post(service.url + '/api/' + path, {
      headers: { ...mcp, 'Idempotency-Key': key }, data: input,
    })
    if (!response.ok()) throw new Error(`画板数据写入失败，HTTP ${response.status()} ${await response.text()}`)
    return (await response.json()).data
  }
  const java = await post('goals', 'java', {
    name: 'Java 后端', phases: [{ clientRef: 'interview', name: '面试准备' }],
  })
  const interview: string = java.idMappings[0].id
  const database = await post('goals', 'database', { name: '数据库专项' })
  const prerequisite = await post('tasks', 'prerequisite', { name: 'MySQL 索引原理', activityTagId: study })
  const task = await post('tasks', 'mysql', {
    name: '刷 MySQL 面试题', activityTagId: study, priority: 'HIGH', dueDate: '2026-11-30',
    estimatedMinutes: 360, needsReview: true,
    completionCriteria: '50 道题全部独立作答，每题能讲清原理并写出示例 SQL；错题隔天重做全部正确',
    executionScope: '《MySQL 面试题精选》第 1–50 题（保留原题、编号与完整回答要求）：索引与 B+ 树 1–15、事务锁与 MVCC 16–35、SQL 优化与执行计划 36–50',
    dependencies: [{ dependsOnTaskId: prerequisite.taskId }],
    attributions: [{ goalId: java.goal.goal.goalId, phaseId: interview }, { goalId: database.goal.goal.goalId }],
  })
  const finished = await post('tasks', 'child-indexes', { name: '索引与 B+ 树（第 1–15 题）', parentTaskId: task.taskId })
  await post('tasks', 'child-transactions', { name: '事务、锁与 MVCC（第 16–35 题）', parentTaskId: task.taskId })
  await post('tasks', 'child-sql', { name: 'SQL 优化与执行计划（第 36–50 题）', parentTaskId: task.taskId })
  await post('tasks', 'successor', {
    name: '阅读《高性能 MySQL》第 6 章', dependencies: [{ dependsOnTaskId: task.taskId }],
  })

  // 历史正式快照和任务完成是画板的前置状态，使用隔离库准备。页面通过正常 HTTP 读取所有记录。
  const db = new DatabaseSync((await service.readWorkspace()).database.path)
  try {
    db.exec('PRAGMA foreign_keys = ON; BEGIN IMMEDIATE;')
    db.prepare("UPDATE phase SET status = 'IN_PROGRESS' WHERE id = ?").run(interview)
    for (const date of ['2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15', '2026-11-16']) {
      const start = Date.parse(date + 'T04:00:00+08:00')
      db.prepare(`INSERT OR IGNORE INTO business_day (business_date, start_at, end_at, zone_id, boundary_time, day_boundary_setting_id)
        SELECT ?, ?, ?, zone_id, boundary_time, id FROM day_boundary_setting ORDER BY effective_from_date DESC LIMIT 1`)
        .run(date, start, start + 86_400_000)
    }
    db.prepare("UPDATE task SET status = 'COMPLETED', completed_at = ?, completed_business_date = ? WHERE id IN (?, ?)")
      .run(Date.parse('2026-11-12T21:00:00+08:00'), '2026-11-12', prerequisite.taskId, finished.taskId)
    const savedTask = BigInt(task.taskId)
    const planned = [
      { id: 1, date: '2026-11-12', time: '19:30', minutes: 50, actual: 50, status: 'COMPLETED', progress: 10, position: '第 1–8 题' },
      { id: 2, date: '2026-11-15', time: '11:10', minutes: 50, actual: 45, status: 'INCOMPLETE', progress: 25, position: '第 16 题' },
      { id: 3, date: '2026-11-16', time: '11:10', minutes: 50, actual: 45, status: 'INCOMPLETE', progress: 40, position: '讲到 MVCC' },
    ]
    for (const row of planned) {
      const start = Date.parse(`${row.date}T${row.time}:00+08:00`)
      const { id, date, minutes, actual, status, progress, position } = row
      db.prepare("INSERT INTO operation_record VALUES (?, 'WEB', NULL, 'PUBLISH_DRAFT', ?)").run(id, start)
      db.prepare(`INSERT INTO draft (id, business_date, status, resolved_at, created_at, updated_at)
        VALUES (?, ?, 'PUBLISHED', ?, ?, ?)`).run(id, date, start, start, start)
      db.prepare(`INSERT INTO draft_revision (id, draft_id, business_date, revision_no, operation_id, created_at)
        VALUES (?, ?, ?, 1, ?, ?)`).run(id, id, date, id, start)
      db.prepare(`INSERT INTO day_plan (id, business_date, published_draft_revision_id, current_version_no, published_at, updated_at)
        VALUES (?, ?, ?, 1, ?, ?)`).run(id, date, id, start, start)
      db.prepare(`INSERT INTO plan_version (id, day_plan_id, business_date, version_no, operation_id, created_at)
        VALUES (?, ?, ?, 1, ?, ?)`).run(id, id, date, id, start)
      db.prepare('INSERT INTO plan_item VALUES (?, ?, ?)').run(id, date, start)
      db.prepare(`INSERT INTO plan_version_item (plan_version_id, plan_item_id, business_date, kind, task_id, activity_tag_id, start_at, end_at)
        VALUES (?, ?, ?, 'TASK', ?, ?, ?, ?)`).run(id, id, date, savedTask, study, start, start + minutes * 60_000)
      db.prepare(`INSERT INTO plan_item_execution
        (plan_item_id, status, estimated_progress, execution_position, issue, note, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(id, status, progress, position,
          id === 3 ? '间隙锁的加锁范围还不清楚' : null, id === 3 ? '明天先做两道锁相关的题' : null, start, start)
      db.prepare(`INSERT INTO execution_segment
        (id, plan_item_id, business_date, started_at, ended_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
        .run(id, id, date, start, start + actual * 60_000, start, start)
      if (id !== 1) db.prepare(`INSERT INTO disposition
        (id, plan_item_id, business_date, kind, created_at, updated_at) VALUES (?, ?, ?, 'CONTINUE', ?, ?)`)
        .run(id, id, date, start, start)
      if (id === 3) db.prepare(`INSERT INTO quick_feedback
        (id, plan_item_id, kind, created_at, updated_at) VALUES (?, ?, 'TIME_SHORT', ?, ?)`).run(id, id, start, start)
    }
    const unplanned = [
      [4, savedTask, '2026-11-13', '21:00', 30, '看 MySQL 锁的文章'],
      [5, BigInt(finished.taskId), '2026-11-12', '09:00', 70, '索引与 B+ 树（第 1–15 题）'],
    ] as const
    for (const [id, taskId, date, time, minutes, name] of unplanned) {
      const start = Date.parse(`${date}T${time}:00+08:00`)
      db.prepare(`INSERT INTO unplanned_activity
        (id, business_date, name, activity_tag_id, task_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
        .run(id, date, name, study, taskId, start, start)
      db.prepare(`INSERT INTO execution_segment
        (id, unplanned_activity_id, business_date, started_at, ended_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
        .run(id, id, date, start, start + minutes * 60_000, start, start)
    }
    db.exec('COMMIT;')
  } finally {
    db.close()
  }

  const viewports = []
  let executionSummary: unknown
  const formal = []
  for (const size of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(size)
    await page.goto(service.url + '/tasks/' + task.taskId)
    await page.getByRole('heading', { name: '刷 MySQL 面试题', exact: true }).waitFor()
    await page.evaluate(async () => { await document.fonts.ready })
    executionSummary ??= {
      investment: (await page.locator('.task-detail-investment > div').allTextContents()),
      estimate: await page.locator('.task-detail-estimate').innerText(),
      dates: await page.locator('.task-history-day time').allTextContents(),
      facts: await page.locator('.task-history-entry').allTextContents(),
      links: await page.getByRole('link', { name: '查看当日', exact: true }).count(),
    }
    const image = await page.screenshot({ animations: 'disabled' })
    const comparison = await designEvidence(info, 'task-detail', size.width, image, 56)
    formal.push({ width: size.width, withinTolerance: comparison.differingPixels <= 7_000 })
    const layout = await page.locator('.task-detail-grid').evaluate(node => {
      const main = node.firstElementChild!.getBoundingClientRect()
      const aside = node.lastElementChild!.getBoundingClientRect()
      return { columns: [main.width, aside.width], aligned: main.top === aside.top,
        overflow: document.documentElement.scrollWidth - innerWidth }
    })
    viewports.push({ size, layout })
  }
  expect(JSON.stringify(executionSummary, null, 2) + '\n').toMatchSnapshot('task-detail-execution-board.json')
  expect(JSON.stringify(viewports, null, 2) + '\n').toMatchSnapshot('task-detail-visual.json')
  if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
    expect(JSON.stringify(formal, null, 2) + '\n').toMatchSnapshot('task-detail-formal.json')
  }
})
