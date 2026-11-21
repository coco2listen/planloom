import { DatabaseSync } from 'node:sqlite'
import { expect } from '@playwright/test'
import { test } from './isolated-server'
import { designEvidence, pixelCalibration } from './visual-evidence'

const contentPixelLimit = 7_000
const viewports = [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]

test.use({ initialClock: '2026-11-16T14:00:00Z' })

test('任务列表按正式画板的数据与状态比较双视口布局', async ({ page, request, service }, info) => {
  await page.goto(service.url + '/setup')
  await page.getByLabel('业务时区', { exact: true }).fill('Asia/Shanghai')
  await page.getByLabel('位置', { exact: true }).fill(service.workspace)
  await page.getByRole('button', { name: '确认创建' }).click()
  await page.waitForURL(/\/day\/2026-11-16$/)
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const get = async (path: string) => {
    const response = await request.get(service.url + '/api/' + path, { headers: { 'Sec-Fetch-Site': 'same-origin' } })
    if (!response.ok()) throw new Error('读取画板数据失败，HTTP ' + response.status())
    return (await response.json()).data
  }
  const post = async (path: string, key: string, data: object) => {
    const response = await request.post(service.url + '/api/' + path, { headers: { ...mcp, 'Idempotency-Key': key }, data })
    if (!response.ok()) throw new Error(`创建画板数据失败，HTTP ${response.status()} ${await response.text()}`)
    return (await response.json()).data
  }
  const tags = new Map<string, string>((await get('activity-tags?category=TASK')).items
    .map(({ name, activityTagId }: { name: string; activityTagId: string }) => [name, activityTagId]))
  const phaseNames = [['project', '项目实践'], ['interview', '面试准备'], ['job', '求职冲刺']]
  const java = await post('goals', 'board-java', {
    name: 'Java 后端', phases: phaseNames.map(([clientRef, name]) => ({ clientRef, name })),
  })
  const dbGoal = (await post('goals', 'board-database', { name: '数据库专项' })).goal.goal.goalId
  const devops = (await post('goals', 'board-ops', { name: 'DevOps' })).goal.goal.goalId
  const javaGoal = { goalId: java.goal.goal.goalId as string }
  const phase = (clientRef: string) => ({ ...javaGoal, phaseId: java.idMappings.find((item: { clientRef: string }) => item.clientRef === clientRef).id as string })
  const task = (key: string, name: string, tag: string, priority: string, estimatedMinutes: number, dueDate?: string, extra?: object) =>
    post('tasks', key, { name, activityTagId: tags.get(tag), priority, estimatedMinutes, dueDate, ...extra })

  await task('test', '编写订单服务单元测试', '实践', 'HIGH', 180, '2026-11-14', { attributions: [phase('project')] })
  await task('notes', '整理面试笔记', '学习', 'MEDIUM', 40, '2026-11-16', { attributions: [phase('interview')] })
  const api = await task('api', '订单服务接口文档', '实践', 'MEDIUM', 120, '2026-11-18', { attributions: [phase('project')] })
  await task('algorithm', '算法练习：二叉树遍历', '学习', 'MEDIUM', 90, '2026-11-20', { attributions: [phase('interview')] })
  await task('collections', '复习 Java 集合框架', '复习', 'MEDIUM', 60, '2026-11-22', { attributions: [phase('interview')] })
  const mysql = await task('mysql', '刷 MySQL 面试题', '学习', 'HIGH', 360, '2026-11-30',
    { attributions: [phase('interview'), { goalId: dbGoal }] })
  await task('mvcc', '事务、锁与 MVCC（第 16–35 题）', '学习', 'HIGH', 120, '2026-11-25', { parentTaskId: mysql.taskId })
  await task('sql', 'SQL 优化与执行计划（第 36–50 题）', '学习', 'HIGH', 90, '2026-11-30', { parentTaskId: mysql.taskId })
  await task('read', '阅读《高性能 MySQL》第 6 章', '学习', 'MEDIUM', 180, '2026-12-05', { attributions: [{ goalId: dbGoal }] })
  await task('spring', 'Spring Boot 自动配置原理', '学习', 'LOW', 120, '2026-12-10', { attributions: [phase('interview')] })
  await task('cv', '准备简历与投递清单', '规划', 'MEDIUM', 240, '2026-12-20', { attributions: [phase('job')] })
  const docker = await task('docker', 'Docker 入门：镜像与容器', '实践', 'MEDIUM', 600, undefined, { attributions: [{ goalId: devops }] })
  const k8s = await task('k8s', '学习 Kubernetes 基础', '学习', 'LOW', 480, undefined, { attributions: [{ goalId: devops }] })
  await task('organize', '整理电脑文件', '工作', 'LOW', 60)

  // 画板状态与执行数据由后续票开放写入。这里仅向隔离数据库录入这些画板既有事实，页面仍由正式 API 读取。
  const db = new DatabaseSync((await service.readWorkspace()).database.path)
  try {
    db.exec('PRAGMA foreign_keys = ON; BEGIN IMMEDIATE;')
    db.prepare("UPDATE phase SET status = 'IN_PROGRESS' WHERE name IN ('项目实践', '面试准备')").run()
    db.prepare("UPDATE phase SET status = 'NOT_STARTED' WHERE name = '求职冲刺'").run()
    db.prepare("UPDATE task SET status = 'PAUSED' WHERE id = ?").run(k8s.taskId)
    const date = '2026-11-16'
    const startDay = Date.parse(date + 'T04:00:00+08:00')
    const endDay = Date.parse('2026-11-17T04:00:00+08:00')
    db.prepare(`INSERT INTO business_day (business_date, start_at, end_at, zone_id, boundary_time, day_boundary_setting_id)
      SELECT ?, ?, ?, zone_id, boundary_time, id FROM day_boundary_setting ORDER BY id DESC LIMIT 1`)
      .run(date, startDay, endDay)
    const activity = db.prepare(`INSERT INTO unplanned_activity
      (id, business_date, name, activity_tag_id, task_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    const segment = db.prepare(`INSERT INTO execution_segment
      (id, unplanned_activity_id, business_date, started_at, ended_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`)
    const subjects = [[api, '实践', 60], [mysql, '学习', 170], [docker, '实践', 400], [k8s, '学习', 90]] as const
    let time = startDay
    for (const [index, [item, category, minutes]] of subjects.entries()) {
      const end = time + minutes * 60_000
      activity.run(index + 1, date, item.name, tags.get(category)!, item.taskId, time, end)
      segment.run(index + 1, index + 1, date, time, end, time, end)
      time = end
    }
    db.exec('COMMIT')
  } finally {
    db.close()
  }

  await page.goto(service.url + '/tasks')
  await page.getByText('共 14 项', { exact: true }).waitFor()
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  const list = await page.locator('.task-row-link').evaluateAll(rows => rows.map(row =>
    [row.querySelector('strong')?.textContent, row.children[1]?.textContent?.replace(/(待办|已暂停)/, '$1 / ')]))
  const screenshots = []
  const formal = []
  for (const viewport of viewports) {
    await page.setViewportSize(viewport)
    await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    const actual = await page.screenshot({ animations: 'disabled' })
    const repeat = await page.screenshot({ animations: 'disabled' })
    const measurement = await designEvidence(info, 'task-list', viewport.width, actual, 56)
    const calibration = await pixelCalibration(info, actual, repeat, {
      board: 'task-list', width: viewport.width, toleratedPixels: contentPixelLimit, shiftPixels: 1, top: 56,
    })
    screenshots.push({ width: viewport.width, overflow, ...calibration })
    formal.push({ width: viewport.width, withinTolerance: measurement.differingPixels <= contentPixelLimit })
  }
  expect.soft(JSON.stringify({ list, screenshots }, null, 2) + '\n').toMatchSnapshot('tasks-visual.json')
  if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
    expect(JSON.stringify(formal, null, 2) + '\n').toMatchSnapshot('tasks-list-formal.json')
  }
})
