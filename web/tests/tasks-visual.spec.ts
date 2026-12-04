import { DatabaseSync } from 'node:sqlite'
import { expect } from '@playwright/test'
import { prepareWorkspace, test } from './isolated-server'

const viewports = [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 320, height: 844 }]

test.use({ initialClock: '2026-11-16T14:00:00Z' })

test('任务表保留归属分组和投入读数，窄屏可在紧凑和完整比较间切换', async ({ page, request, service }, info) => {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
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
  await task('organize', '整理电脑文件', '工作', 'LOW', 60, undefined, { attributions: [{ goalId: devops }] })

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
  const groups = await page.locator('.comparison-table tbody').evaluateAll(bodies => bodies.map(body => ({
    goal: body.querySelector('th[scope=rowgroup]')?.textContent,
    tasks: Array.from(body.querySelectorAll('tr[data-id]'), row => ({
      name: row.querySelector('a.task-link')?.textContent,
      reading: Array.from(row.querySelectorAll('.comparison-time-values [role=img]'), value => value.getAttribute('aria-label')),
    })),
  })))
  const scroller = page.getByRole('region', { name: /任务比较表/ })
  const layout = []
  const compact = []
  for (const viewport of viewports) {
    await page.setViewportSize(viewport)
    await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
    if (viewport.width < 640) {
      const known = page.getByRole('row').filter({ hasText: '订单服务接口文档' });
      const noDeadline = page.getByRole('row').filter({ hasText: 'Docker 入门：镜像与容器' });
      const actual = known.getByRole('img', { name: '已用 60 分钟', exact: true });
      const bounds = (await actual.boundingBox())!;
      compact.push({
        width: viewport.width,
        horizontalOverflow: await scroller.evaluate(element => element.scrollWidth - element.clientWidth),
        actual: await actual.textContent(),
        actualInViewport: bounds.x >= 0 && bounds.x + bounds.width <= viewport.width,
        displaysEmptyDeadline: await noDeadline.getByText('无期限').isVisible(),
      });
      await page.screenshot({ path: info.outputPath(`compact-tasks-${viewport.width}.png`), animations: 'disabled' });
      await page.getByRole('button', { name: '完整对比', exact: true }).press('Enter');
    }
    const geometry = await scroller.evaluate(element => {
      const name = element.querySelector('tbody th[scope=row]')!
      const end = element.querySelector('tbody tr[data-id] td:last-child')!
      const startX = name.getBoundingClientRect().left
      element.scrollLeft = element.scrollWidth
      return {
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        scrolled: element.scrollLeft > 0,
        nameStayedVisible: Math.abs(name.getBoundingClientRect().left - startX) <= 1,
        endVisible: end.getBoundingClientRect().right <= element.getBoundingClientRect().right + 1,
      }
    })
    layout.push({ width: viewport.width, ...geometry })
    await info.attach('任务表 ' + viewport.width, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' })
    if (viewport.width < 640) await page.getByRole('button', { name: '紧凑列表', exact: true }).press('Enter');
  }
  expect(JSON.stringify({ groups, layout, compact }, null, 2) + '\n').toMatchSnapshot('tasks-visual.json')
})
