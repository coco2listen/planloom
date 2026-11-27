# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: tasks-visual.spec.ts >> 任务列表按正式画板的数据与状态比较双视口布局
- Location: web/tests/tasks-visual.spec.ts:11:1

# Error details

```
Error: expect(string).toMatchSnapshot(expected) failed

  @@ -1,9 +1,9 @@
   [
     {
       "width": 1440,
  -    "withinTolerance": true
  +    "withinTolerance": false
     },
     {
       "width": 1366,
       "withinTolerance": true
     }


  Snapshot: tasks-list-formal.json

```

# Page snapshot

```yaml
- generic [ref=f2e2]:
  - banner [ref=f2e3]:
    - link "Planloom 首页" [ref=f2e4] [cursor=pointer]:
      - /url: /day
      - generic [ref=f2e5]: Planloom
    - navigation "主导航" [ref=f2e6]:
      - link "日计划" [ref=f2e7] [cursor=pointer]:
        - /url: /day
      - link "目标" [ref=f2e12] [cursor=pointer]:
        - /url: /goals
      - link "任务" [ref=f2e17] [cursor=pointer]:
        - /url: /tasks
      - link "作息" [ref=f2e21] [cursor=pointer]:
        - /url: /schedule
      - link "规则与决策" [ref=f2e24] [cursor=pointer]:
        - /url: /rules
      - link "统计" [ref=f2e29] [cursor=pointer]:
        - /url: /stats
    - generic [ref=f2e33]:
      - button "已连接，刷新状态" [ref=f2e34] [cursor=pointer]: 已连接
      - link "设置" [ref=f2e38] [cursor=pointer]:
        - /url: /settings
  - main [ref=f2e42]:
    - generic [ref=f2e43]:
      - heading "任务" [level=1] [ref=f2e44]
      - button "新建独立任务" [ref=f2e45] [cursor=pointer]
    - generic "筛选任务" [ref=f2e46]:
      - generic [ref=f2e47]:
        - searchbox "搜索名称" [ref=f2e52]
        - button "目标" [ref=f2e54] [cursor=pointer]
        - button "类型" [ref=f2e58] [cursor=pointer]
        - button "优先级" [ref=f2e62] [cursor=pointer]
        - button "期限" [ref=f2e66] [cursor=pointer]
        - generic [ref=f2e69]:
          - button "状态：待办、已暂停" [ref=f2e70] [cursor=pointer]
          - button "清除状态" [ref=f2e73] [cursor=pointer]
        - button "开始情况" [ref=f2e78] [cursor=pointer]
        - generic [ref=f2e81]:
          - switch "包含已归档" [ref=f2e82] [cursor=pointer]
          - text: 包含已归档
        - button "清除筛选" [ref=f2e83] [cursor=pointer]
      - generic [ref=f2e84]:
        - status [ref=f2e85]: 共 14 项
        - button "排序：期限（近到远）" [ref=f2e86] [cursor=pointer]
    - generic "任务列表" [ref=f2e89]:
      - generic [aria-hidden] [ref=f2e90]:
        - generic [ref=f2e91]: 任务
        - generic [ref=f2e92]: 状态 / 开始
        - generic [ref=f2e93]: 目标归属
        - generic [ref=f2e94]: 类型
        - generic [ref=f2e95]: 优先级
        - generic [ref=f2e96]: 期限
        - generic [ref=f2e97]: 本身累计 / 预计
      - link "编写订单服务单元测试 待办 未开始 Java 后端 · 项目实践 实践 高 11月14日 已逾期 2 天 未记录耗时 3 小时" [ref=f2e98] [cursor=pointer]:
        - /url: /tasks/2125929374325805057
        - strong [ref=f2e101]: 编写订单服务单元测试
        - generic [ref=f2e102]:
          - generic [ref=f2e103]: 待办
          - generic [ref=f2e104]: 未开始
        - generic [ref=f2e105]: Java 后端 · 项目实践
        - generic [ref=f2e106]: 实践
        - generic [ref=f2e109]: 高
        - generic [ref=f2e110]:
          - text: 11月14日
          - generic [ref=f2e111]: 已逾期 2 天
        - generic [ref=f2e112]:
          - text: 未记录耗时
          - generic [ref=f2e113]: 3 小时
      - link "整理面试笔记 待办 未开始 Java 后端 · 面试准备 学习 中 11月16日 今日到期 未记录耗时 40 分钟" [ref=f2e114] [cursor=pointer]:
        - /url: /tasks/2125929374413885442
        - strong [ref=f2e117]: 整理面试笔记
        - generic [ref=f2e118]:
          - generic [ref=f2e119]: 待办
          - generic [ref=f2e120]: 未开始
        - generic [ref=f2e121]: Java 后端 · 面试准备
        - generic [ref=f2e122]: 学习
        - generic [ref=f2e125]: 中
        - generic [ref=f2e126]:
          - text: 11月16日
          - generic [ref=f2e127]: 今日到期
        - generic [ref=f2e128]:
          - text: 未记录耗时
          - generic [ref=f2e129]: 40 分钟
      - link "订单服务接口文档 待办 已开始 Java 后端 · 项目实践 实践 中 11月18日 还有 2 天 1 小时 2 小时" [ref=f2e130] [cursor=pointer]:
        - /url: /tasks/2125929374447439873
        - strong [ref=f2e133]: 订单服务接口文档
        - generic [ref=f2e134]:
          - generic [ref=f2e135]: 待办
          - generic [ref=f2e136]: 已开始
        - generic [ref=f2e137]: Java 后端 · 项目实践
        - generic [ref=f2e138]: 实践
        - generic [ref=f2e141]: 中
        - generic [ref=f2e142]:
          - text: 11月18日
          - generic [ref=f2e143]: 还有 2 天
        - generic [ref=f2e144]:
          - text: 1 小时
          - generic [ref=f2e145]: 2 小时
      - link "算法练习：二叉树遍历 待办 未开始 Java 后端 · 面试准备 学习 中 11月20日 还有 4 天 未记录耗时 1 小时 30 分" [ref=f2e146] [cursor=pointer]:
        - /url: /tasks/2125929374480994305
        - strong [ref=f2e149]: 算法练习：二叉树遍历
        - generic [ref=f2e150]:
          - generic [ref=f2e151]: 待办
          - generic [ref=f2e152]: 未开始
        - generic [ref=f2e153]: Java 后端 · 面试准备
        - generic [ref=f2e154]: 学习
        - generic [ref=f2e157]: 中
        - generic [ref=f2e158]:
          - text: 11月20日
          - generic [ref=f2e159]: 还有 4 天
        - generic [ref=f2e160]:
          - text: 未记录耗时
          - generic [ref=f2e161]: 1 小时 30 分
      - link "复习 Java 集合框架 待办 未开始 Java 后端 · 面试准备 复习 中 11月22日 还有 6 天 未记录耗时 1 小时" [ref=f2e162] [cursor=pointer]:
        - /url: /tasks/2125929374522937345
        - strong [ref=f2e165]: 复习 Java 集合框架
        - generic [ref=f2e166]:
          - generic [ref=f2e167]: 待办
          - generic [ref=f2e168]: 未开始
        - generic [ref=f2e169]: Java 后端 · 面试准备
        - generic [ref=f2e170]: 复习
        - generic [ref=f2e173]: 中
        - generic [ref=f2e174]:
          - text: 11月22日
          - generic [ref=f2e175]: 还有 6 天
        - generic [ref=f2e176]:
          - text: 未记录耗时
          - generic [ref=f2e177]: 1 小时
      - link "事务、锁与 MVCC（第 16–35 题） 父任务：刷 MySQL 面试题 待办 未开始 Java 后端 · 面试准备 另 1 个：数据库专项 学习 高 11月25日 还有 9 天 未记录耗时 2 小时" [ref=f2e178] [cursor=pointer]:
        - /url: /tasks/2125929374590046210
        - generic [ref=f2e179]:
          - strong [ref=f2e181]: 事务、锁与 MVCC（第 16–35 题）
          - generic [ref=f2e182]: 父任务：刷 MySQL 面试题
        - generic [ref=f2e183]:
          - generic [ref=f2e184]: 待办
          - generic [ref=f2e185]: 未开始
        - generic [ref=f2e186]:
          - text: Java 后端 · 面试准备
          - generic [ref=f2e187]: 另 1 个：数据库专项
        - generic [ref=f2e188]: 学习
        - generic [ref=f2e191]: 高
        - generic [ref=f2e192]:
          - text: 11月25日
          - generic [ref=f2e193]: 还有 9 天
        - generic [ref=f2e194]:
          - text: 未记录耗时
          - generic [ref=f2e195]: 2 小时
      - link "刷 MySQL 面试题 待办 已开始 Java 后端 · 面试准备 另 1 个：数据库专项 学习 高 11月30日 还有 14 天 2 小时 50 分 6 小时" [ref=f2e196] [cursor=pointer]:
        - /url: /tasks/2125929374560686082
        - strong [ref=f2e199]: 刷 MySQL 面试题
        - generic [ref=f2e200]:
          - generic [ref=f2e201]: 待办
          - generic [ref=f2e202]: 已开始
        - generic [ref=f2e203]:
          - text: Java 后端 · 面试准备
          - generic [ref=f2e204]: 另 1 个：数据库专项
        - generic [ref=f2e205]: 学习
        - generic [ref=f2e208]: 高
        - generic [ref=f2e209]:
          - text: 11月30日
          - generic [ref=f2e210]: 还有 14 天
        - generic [ref=f2e211]:
          - text: 2 小时 50 分
          - generic [ref=f2e212]: 6 小时
      - link "SQL 优化与执行计划（第 36–50 题） 父任务：刷 MySQL 面试题 待办 未开始 Java 后端 · 面试准备 另 1 个：数据库专项 学习 高 11月30日 还有 14 天 未记录耗时 1 小时 30 分" [ref=f2e213] [cursor=pointer]:
        - /url: /tasks/2125929374640377857
        - generic [ref=f2e214]:
          - strong [ref=f2e216]: SQL 优化与执行计划（第 36–50 题）
          - generic [ref=f2e217]: 父任务：刷 MySQL 面试题
        - generic [ref=f2e218]:
          - generic [ref=f2e219]: 待办
          - generic [ref=f2e220]: 未开始
        - generic [ref=f2e221]:
          - text: Java 后端 · 面试准备
          - generic [ref=f2e222]: 另 1 个：数据库专项
        - generic [ref=f2e223]: 学习
        - generic [ref=f2e226]: 高
        - generic [ref=f2e227]:
          - text: 11月30日
          - generic [ref=f2e228]: 还有 14 天
        - generic [ref=f2e229]:
          - text: 未记录耗时
          - generic [ref=f2e230]: 1 小时 30 分
      - link "阅读《高性能 MySQL》第 6 章 待办 未开始 数据库专项 学习 中 12月5日 还有 19 天 未记录耗时 3 小时" [ref=f2e231] [cursor=pointer]:
        - /url: /tasks/2125929374673932290
        - strong [ref=f2e234]: 阅读《高性能 MySQL》第 6 章
        - generic [ref=f2e235]:
          - generic [ref=f2e236]: 待办
          - generic [ref=f2e237]: 未开始
        - generic [ref=f2e238]: 数据库专项
        - generic [ref=f2e239]: 学习
        - generic [ref=f2e242]: 中
        - generic [ref=f2e243]:
          - text: 12月5日
          - generic [ref=f2e244]: 还有 19 天
        - generic [ref=f2e245]:
          - text: 未记录耗时
          - generic [ref=f2e246]: 3 小时
      - link "Spring Boot 自动配置原理 待办 未开始 Java 后端 · 面试准备 学习 低 12月10日 还有 24 天 未记录耗时 2 小时" [ref=f2e247] [cursor=pointer]:
        - /url: /tasks/2125929374707486722
        - strong [ref=f2e250]: Spring Boot 自动配置原理
        - generic [ref=f2e251]:
          - generic [ref=f2e252]: 待办
          - generic [ref=f2e253]: 未开始
        - generic [ref=f2e254]: Java 后端 · 面试准备
        - generic [ref=f2e255]: 学习
        - generic [ref=f2e258]: 低
        - generic [ref=f2e259]:
          - text: 12月10日
          - generic [ref=f2e260]: 还有 24 天
        - generic [ref=f2e261]:
          - text: 未记录耗时
          - generic [ref=f2e262]: 2 小时
      - link "准备简历与投递清单 不可排程 待办 未开始 Java 后端 · 求职冲刺 规划 中 12月20日 还有 34 天 未记录耗时 4 小时" [ref=f2e263] [cursor=pointer]:
        - /url: /tasks/2125929374736846850
        - generic [ref=f2e265]:
          - strong [ref=f2e266]: 准备简历与投递清单
          - generic [ref=f2e267]: 不可排程
        - generic [ref=f2e268]:
          - generic [ref=f2e269]: 待办
          - generic [ref=f2e270]: 未开始
        - generic [ref=f2e271]: Java 后端 · 求职冲刺
        - generic [ref=f2e272]: 规划
        - generic [ref=f2e275]: 中
        - generic [ref=f2e276]:
          - text: 12月20日
          - generic [ref=f2e277]: 还有 34 天
        - generic [ref=f2e278]:
          - text: 未记录耗时
          - generic [ref=f2e279]: 4 小时
      - link "Docker 入门：镜像与容器 待办 已开始 DevOps 实践 中 无期限 6 小时 40 分 10 小时" [ref=f2e280] [cursor=pointer]:
        - /url: /tasks/2125929374766206978
        - strong [ref=f2e283]: Docker 入门：镜像与容器
        - generic [ref=f2e284]:
          - generic [ref=f2e285]: 待办
          - generic [ref=f2e286]: 已开始
        - generic [ref=f2e287]: DevOps
        - generic [ref=f2e288]: 实践
        - generic [ref=f2e291]: 中
        - generic [ref=f2e292]: 无期限
        - generic [ref=f2e293]:
          - text: 6 小时 40 分
          - generic [ref=f2e294]: 10 小时
      - link "学习 Kubernetes 基础 已暂停 已开始 DevOps 学习 低 无期限 1 小时 30 分 8 小时" [ref=f2e295] [cursor=pointer]:
        - /url: /tasks/2125929374795567106
        - strong [ref=f2e298]: 学习 Kubernetes 基础
        - generic [ref=f2e299]:
          - generic [ref=f2e300]: 已暂停
          - generic [ref=f2e301]: 已开始
        - generic [ref=f2e302]: DevOps
        - generic [ref=f2e303]: 学习
        - generic [ref=f2e306]: 低
        - generic [ref=f2e307]: 无期限
        - generic [ref=f2e308]:
          - text: 1 小时 30 分
          - generic [ref=f2e309]: 8 小时
      - link "整理电脑文件 待办 未开始 独立任务 工作 低 无期限 未记录耗时 1 小时" [ref=f2e310] [cursor=pointer]:
        - /url: /tasks/2125929374829121537
        - strong [ref=f2e313]: 整理电脑文件
        - generic [ref=f2e314]:
          - generic [ref=f2e315]: 待办
          - generic [ref=f2e316]: 未开始
        - generic [ref=f2e317]: 独立任务
        - generic [ref=f2e318]: 工作
        - generic [ref=f2e321]: 低
        - generic [ref=f2e322]: 无期限
        - generic [ref=f2e323]:
          - text: 未记录耗时
          - generic [ref=f2e324]: 1 小时
```

# Test source

```ts
  6   | const contentPixelLimit = 7_000
  7   | const viewports = [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]
  8   | 
  9   | test.use({ initialClock: '2026-11-16T14:00:00Z' })
  10  | 
  11  | test('任务列表按正式画板的数据与状态比较双视口布局', async ({ page, request, service }, info) => {
  12  |   await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  13  |   const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  14  |   const get = async (path: string) => {
  15  |     const response = await request.get(service.url + '/api/' + path, { headers: { 'Sec-Fetch-Site': 'same-origin' } })
  16  |     if (!response.ok()) throw new Error('读取画板数据失败，HTTP ' + response.status())
  17  |     return (await response.json()).data
  18  |   }
  19  |   const post = async (path: string, key: string, data: object) => {
  20  |     const response = await request.post(service.url + '/api/' + path, { headers: { ...mcp, 'Idempotency-Key': key }, data })
  21  |     if (!response.ok()) throw new Error(`创建画板数据失败，HTTP ${response.status()} ${await response.text()}`)
  22  |     return (await response.json()).data
  23  |   }
  24  |   const tags = new Map<string, string>((await get('activity-tags?category=TASK')).items
  25  |     .map(({ name, activityTagId }: { name: string; activityTagId: string }) => [name, activityTagId]))
  26  |   const phaseNames = [['project', '项目实践'], ['interview', '面试准备'], ['job', '求职冲刺']]
  27  |   const java = await post('goals', 'board-java', {
  28  |     name: 'Java 后端', phases: phaseNames.map(([clientRef, name]) => ({ clientRef, name })),
  29  |   })
  30  |   const dbGoal = (await post('goals', 'board-database', { name: '数据库专项' })).goal.goal.goalId
  31  |   const devops = (await post('goals', 'board-ops', { name: 'DevOps' })).goal.goal.goalId
  32  |   const javaGoal = { goalId: java.goal.goal.goalId as string }
  33  |   const phase = (clientRef: string) => ({ ...javaGoal, phaseId: java.idMappings.find((item: { clientRef: string }) => item.clientRef === clientRef).id as string })
  34  |   const task = (key: string, name: string, tag: string, priority: string, estimatedMinutes: number, dueDate?: string, extra?: object) =>
  35  |     post('tasks', key, { name, activityTagId: tags.get(tag), priority, estimatedMinutes, dueDate, ...extra })
  36  | 
  37  |   await task('test', '编写订单服务单元测试', '实践', 'HIGH', 180, '2026-11-14', { attributions: [phase('project')] })
  38  |   await task('notes', '整理面试笔记', '学习', 'MEDIUM', 40, '2026-11-16', { attributions: [phase('interview')] })
  39  |   const api = await task('api', '订单服务接口文档', '实践', 'MEDIUM', 120, '2026-11-18', { attributions: [phase('project')] })
  40  |   await task('algorithm', '算法练习：二叉树遍历', '学习', 'MEDIUM', 90, '2026-11-20', { attributions: [phase('interview')] })
  41  |   await task('collections', '复习 Java 集合框架', '复习', 'MEDIUM', 60, '2026-11-22', { attributions: [phase('interview')] })
  42  |   const mysql = await task('mysql', '刷 MySQL 面试题', '学习', 'HIGH', 360, '2026-11-30',
  43  |     { attributions: [phase('interview'), { goalId: dbGoal }] })
  44  |   await task('mvcc', '事务、锁与 MVCC（第 16–35 题）', '学习', 'HIGH', 120, '2026-11-25', { parentTaskId: mysql.taskId })
  45  |   await task('sql', 'SQL 优化与执行计划（第 36–50 题）', '学习', 'HIGH', 90, '2026-11-30', { parentTaskId: mysql.taskId })
  46  |   await task('read', '阅读《高性能 MySQL》第 6 章', '学习', 'MEDIUM', 180, '2026-12-05', { attributions: [{ goalId: dbGoal }] })
  47  |   await task('spring', 'Spring Boot 自动配置原理', '学习', 'LOW', 120, '2026-12-10', { attributions: [phase('interview')] })
  48  |   await task('cv', '准备简历与投递清单', '规划', 'MEDIUM', 240, '2026-12-20', { attributions: [phase('job')] })
  49  |   const docker = await task('docker', 'Docker 入门：镜像与容器', '实践', 'MEDIUM', 600, undefined, { attributions: [{ goalId: devops }] })
  50  |   const k8s = await task('k8s', '学习 Kubernetes 基础', '学习', 'LOW', 480, undefined, { attributions: [{ goalId: devops }] })
  51  |   await task('organize', '整理电脑文件', '工作', 'LOW', 60)
  52  | 
  53  |   // 画板状态与执行数据由后续票开放写入。这里仅向隔离数据库录入这些画板既有事实，页面仍由正式 API 读取。
  54  |   const db = new DatabaseSync((await service.readWorkspace()).database.path)
  55  |   try {
  56  |     db.exec('PRAGMA foreign_keys = ON; BEGIN IMMEDIATE;')
  57  |     db.prepare("UPDATE phase SET status = 'IN_PROGRESS' WHERE name IN ('项目实践', '面试准备')").run()
  58  |     db.prepare("UPDATE phase SET status = 'NOT_STARTED' WHERE name = '求职冲刺'").run()
  59  |     db.prepare("UPDATE task SET status = 'PAUSED' WHERE id = ?").run(k8s.taskId)
  60  |     const date = '2026-11-16'
  61  |     const startDay = Date.parse(date + 'T04:00:00+08:00')
  62  |     const endDay = Date.parse('2026-11-17T04:00:00+08:00')
  63  |     db.prepare(`INSERT INTO business_day (business_date, start_at, end_at, zone_id, boundary_time, day_boundary_setting_id)
  64  |       SELECT ?, ?, ?, zone_id, boundary_time, id FROM day_boundary_setting ORDER BY id DESC LIMIT 1`)
  65  |       .run(date, startDay, endDay)
  66  |     const activity = db.prepare(`INSERT INTO unplanned_activity
  67  |       (id, business_date, name, activity_tag_id, task_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
  68  |     const segment = db.prepare(`INSERT INTO execution_segment
  69  |       (id, unplanned_activity_id, business_date, started_at, ended_at, created_at, updated_at)
  70  |       VALUES (?, ?, ?, ?, ?, ?, ?)`)
  71  |     const subjects = [[api, '实践', 60], [mysql, '学习', 170], [docker, '实践', 400], [k8s, '学习', 90]] as const
  72  |     let time = startDay
  73  |     for (const [index, [item, category, minutes]] of subjects.entries()) {
  74  |       const end = time + minutes * 60_000
  75  |       activity.run(index + 1, date, item.name, tags.get(category)!, item.taskId, time, end)
  76  |       segment.run(index + 1, index + 1, date, time, end, time, end)
  77  |       time = end
  78  |     }
  79  |     db.exec('COMMIT')
  80  |   } finally {
  81  |     db.close()
  82  |   }
  83  | 
  84  |   await page.goto(service.url + '/tasks')
  85  |   await page.getByText('共 14 项', { exact: true }).waitFor()
  86  |   await page.evaluate(() => document.fonts.ready.then(() => undefined))
  87  |   const list = await page.locator('.task-row-link').evaluateAll(rows => rows.map(row =>
  88  |     [row.querySelector('strong')?.textContent, row.children[1]?.textContent?.replace(/(待办|已暂停)/, '$1 / ')]))
  89  |   const screenshots = []
  90  |   const formal = []
  91  |   for (const viewport of viewports) {
  92  |     await page.setViewportSize(viewport)
  93  |     await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  94  |     const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  95  |     const actual = await page.screenshot({ animations: 'disabled' })
  96  |     const repeat = await page.screenshot({ animations: 'disabled' })
  97  |     const measurement = await designEvidence(info, 'task-list', viewport.width, actual, 56)
  98  |     const calibration = await pixelCalibration(info, actual, repeat, {
  99  |       board: 'task-list', width: viewport.width, toleratedPixels: contentPixelLimit, shiftPixels: 1, top: 56,
  100 |     })
  101 |     screenshots.push({ width: viewport.width, overflow, ...calibration })
  102 |     formal.push({ width: viewport.width, withinTolerance: measurement.differingPixels <= contentPixelLimit })
  103 |   }
  104 |   expect.soft(JSON.stringify({ list, screenshots }, null, 2) + '\n').toMatchSnapshot('tasks-visual.json')
  105 |   if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
> 106 |     expect(JSON.stringify(formal, null, 2) + '\n').toMatchSnapshot('tasks-list-formal.json')
      |                                                    ^ Error: expect(string).toMatchSnapshot(expected) failed
  107 |   }
  108 | })
  109 | 
```