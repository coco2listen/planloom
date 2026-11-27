# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: history-business-sources.spec.ts >> 作息例外重建后可查各自历史，永久删除的阶段和里程碑只保留允许的元数据
- Location: web/tests/history-business-sources.spec.ts:80:1

# Error details

```
Error: expect(string).toMatchSnapshot(expected) failed

  @@ -1,10 +1,10 @@
   [
     {
       "width": 1440,
  -    "withinTolerance": true
  +    "withinTolerance": false
     },
     {
       "width": 1366,
  -    "withinTolerance": true
  +    "withinTolerance": false
     }
   ]


  Snapshot: history-deletion-formal.json

```

# Page snapshot

```yaml
- generic [ref=f2e1]:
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
      - navigation "当前位置" [ref=f2e43]:
        - link "任务" [ref=f2e44] [cursor=pointer]:
          - /url: /tasks
        - generic [aria-hidden] [ref=f2e45]: /
        - generic [ref=f2e46]: 刷 MySQL 面试题
      - generic [ref=f2e47]:
        - generic [ref=f2e48]:
          - heading "刷 MySQL 面试题" [level=1] [ref=f2e49]
          - generic [ref=f2e50]: 待办
        - generic "任务操作" [ref=f2e51]:
          - button "暂停任务" [ref=f2e52] [cursor=pointer]
          - button "取消任务" [ref=f2e53] [cursor=pointer]
          - button "确认任务完成" [ref=f2e54] [cursor=pointer]
          - button "更多操作" [ref=f2e55] [cursor=pointer]
        - generic [ref=f2e60]:
          - generic [ref=f2e61]: 优先级 高
          - generic [ref=f2e62]: 期限 2026-11-30
          - generic [ref=f2e65]: 未开始
      - generic [ref=f2e66]:
        - generic [ref=f2e67]:
          - generic [ref=f2e68]:
            - generic [ref=f2e69]:
              - heading "完成标准与执行详情" [level=2] [ref=f2e70]
              - generic [ref=f2e71]:
                - generic [ref=f2e72]: 确认完成后锁定
                - button "编辑执行详情" [ref=f2e73] [cursor=pointer]
            - generic [ref=f2e77]:
              - generic [ref=f2e78]:
                - term [ref=f2e79]: 完成标准
                - definition [ref=f2e80]: 未填写
              - generic [ref=f2e81]:
                - term [ref=f2e82]: 范围
                - definition [ref=f2e83]: 未填写
            - group [ref=f2e84]:
              - generic "资料与执行步骤" [ref=f2e85] [cursor=pointer]
          - generic [ref=f2e88]:
            - generic [ref=f2e89]:
              - heading "子任务与依赖" [level=2] [ref=f2e90]
              - generic [ref=f2e91]: 在 Goal Planning 维护关系
            - generic [ref=f2e92]:
              - heading "子任务" [level=3] [ref=f2e93]
              - paragraph [ref=f2e94]: 没有子任务
            - generic [ref=f2e95]:
              - heading "前置任务" [level=3] [ref=f2e96]
              - paragraph [ref=f2e97]: 没有前置任务
            - generic [ref=f2e98]:
              - heading "后续任务" [level=3] [ref=f2e99]
              - paragraph [ref=f2e100]: 没有后续任务
          - generic [ref=f2e101]:
            - generic [ref=f2e102]:
              - heading "执行历史 没有执行记录" [level=2] [ref=f2e103]
              - generic [ref=f2e104]: 执行状态与反馈在日计划中修改
            - generic [ref=f2e105]:
              - paragraph [ref=f2e106]: 还没有执行记录
              - text: 安排进日计划或记录计划外活动后，这里按日期显示执行时段、耗时与反馈。
        - complementary "投入、目标归属及任务属性" [ref=f2e107]:
          - generic [ref=f2e108]:
            - heading "投入" [level=2] [ref=f2e109]
            - generic [ref=f2e110]:
              - generic [ref=f2e111]:
                - term [ref=f2e112]: 预计耗时
                - definition [ref=f2e113]: 6 小时
              - generic [ref=f2e114]:
                - term [ref=f2e115]: 累计耗时
                - definition [ref=f2e116]: 未记录
          - generic [ref=f2e117]:
            - heading "目标归属" [level=2] [ref=f2e118]
            - list [ref=f2e119]:
              - listitem [ref=f2e120]:
                - generic [ref=f2e123]:
                  - link "Java 后端" [ref=f2e124] [cursor=pointer]:
                    - /url: /goals/2125946328033923073
                  - generic [ref=f2e125]: 未指定阶段或里程碑
                - generic [ref=f2e126]: 进行中
            - paragraph [ref=f2e127]: 可排程：任务为待办，1 条归属路径有效
            - generic [ref=f2e131]:
              - generic [ref=f2e132]: 历史投入按执行时段发生时的归属统计
              - button "更正历史归属" [ref=f2e133] [cursor=pointer]
          - generic [ref=f2e134]:
            - heading "复习" [level=2] [ref=f2e135]
            - generic [ref=f2e137]:
              - term [ref=f2e138]: 需要复习
              - definition [ref=f2e139]: 否
            - generic [ref=f2e140]: 设为「是」后，确认任务完成时开启复习序列。
          - group [ref=f2e141]:
            - generic "任务属性与编辑" [ref=f2e142] [cursor=pointer]
          - generic [ref=f2e145]:
            - heading "变更历史" [level=2] [ref=f2e146]
            - list [ref=f2e147]:
              - listitem [ref=f2e148]:
                - generic [ref=f2e149]:
                  - time [ref=f2e150]: 11月19日 12:00
                  - generic [aria-hidden] [ref=f2e151]: ·
                  - generic [ref=f2e152]: AI 经 MCP
                - paragraph [ref=f2e153]: 更新任务归属「刷 MySQL 面试题」
              - listitem [ref=f2e154]:
                - generic [ref=f2e155]:
                  - time [ref=f2e156]: 11月19日 12:00
                  - generic [aria-hidden] [ref=f2e157]: ·
                  - generic [ref=f2e158]: AI 经 MCP
                - paragraph [ref=f2e159]: 创建任务「刷 MySQL 面试题」
            - button "查看全部" [expanded] [ref=f2e160] [cursor=pointer]
  - dialog "变更历史" [ref=f2e161]:
    - banner [ref=f2e162]:
      - heading "变更历史" [level=2] [ref=f2e163]
      - button "关闭" [active] [ref=f2e164] [cursor=pointer]
    - list [ref=f2e169]:
      - listitem [ref=f2e170]:
        - generic [ref=f2e171]:
          - time [ref=f2e172]: 11月19日 12:00
          - generic [aria-hidden] [ref=f2e173]: ·
          - generic [ref=f2e174]: AI 经 MCP
        - paragraph [ref=f2e175]: 更新任务归属「刷 MySQL 面试题」
        - list [ref=f2e176]:
          - listitem [ref=f2e177]: 目标归属 Java 后端、已删除的阶段 → Java 后端
      - listitem [ref=f2e178]:
        - generic [ref=f2e179]:
          - time [ref=f2e180]: 11月19日 12:00
          - generic [aria-hidden] [ref=f2e181]: ·
          - generic [ref=f2e182]: AI 经 MCP
        - paragraph [ref=f2e183]: 创建任务「刷 MySQL 面试题」
        - list [ref=f2e184]:
          - listitem [ref=f2e185]: 名称 — → 刷 MySQL 面试题
          - listitem [ref=f2e186]: 优先级 — → 高
          - listitem [ref=f2e187]: 状态 — → 待办
          - listitem [ref=f2e188]: 期限 — → 2026-11-30
          - listitem [ref=f2e189]: 预计耗时 — → 360
          - listitem [ref=f2e190]: 需要复习 — → 否
          - listitem [ref=f2e191]: 目标归属 — → Java 后端、已删除的阶段
```

# Test source

```ts
  51  |   const tasks: HistoryPage = await data('GET', '/history/TASK/' + taskId)
  52  |   const detail = await data('GET', taskPath)
  53  |   const traced = await Promise.all([fromGoalId, toGoalId, outside].map(goalId => data('GET', '/history/GOAL/' + goalId))) as HistoryPage[]
  54  |   const extract = (entries: HistoryPage) => entries.items.filter(entry => entry.operationType === 'CORRECT_TASK_ATTRIBUTION_HISTORY')
  55  |     .map(entry => ({
  56  |       channel: entry.channel,
  57  |       via: entry.viaPendingChange?.proposedChannel ?? null,
  58  |       proposal: entry.proposal?.status ?? null,
  59  |       subject: entry.subject,
  60  |       changes: entry.changes,
  61  |     }))
  62  |   const rows = [...reviewPage.items, ...next.items]
  63  |   await page.goto(service.url + taskPath)
  64  |   await page.locator('.entity-history-card').getByRole('button', { name: '查看全部' }).click()
  65  |   const history = page.getByRole('dialog', { name: '变更历史' })
  66  |   await history.getByText('撤销复习达标', { exact: true }).waitFor()
  67  |   const ui = await history.locator('.entity-history-line').filter({ hasText: /确认复习达标|撤销复习达标/ }).allTextContents()
  68  |   expect(snapshot({
  69  |     passOrder: rows.filter(entry => passOperations.includes(entry.operationType)).map(passView),
  70  |     counts: [reviewPage.total, rows.length, new Set(rows.map(entry => entry.operationId)).size, next.nextCursor],
  71  |     sameRead: JSON.stringify(review.items) === JSON.stringify(rows),
  72  |     sameTaskPasses: JSON.stringify(tasks.items.filter(entry => passOperations.includes(entry.operationType)))
  73  |       === JSON.stringify(rows.filter(entry => passOperations.includes(entry.operationType))),
  74  |     sameTaskRecent: JSON.stringify(detail.recentHistory) === JSON.stringify(tasks.items.slice(0, 2)),
  75  |     corrections: [extract(tasks), ...traced.map(extract)],
  76  |     ui,
  77  |   })).toMatchSnapshot('history-business-sources.json')
  78  | })
  79  | 
  80  | test('作息例外重建后可查各自历史，永久删除的阶段和里程碑只保留允许的元数据', async ({ page, service }, info) => {
  81  |   await service.setClock('2026-11-19T04:00:00Z')
  82  |   const { data, request, createGoal, createTask, mcp } = await goalTestSession(page, service)
  83  |   const target = (await createGoal({ name: 'Java 后端', phases: [
  84  |     { clientRef: 'prior', name: '应清理阶段', description: '阶段私有字段', exitConditions: [{ content: '退出条件私有字段' }] },
  85  |     { clientRef: 'remaining', name: '保留阶段', predecessorRefs: ['prior'] },
  86  |   ], milestones: [
  87  |     { clientRef: 'purged', name: '应清理里程碑', conditions: [{ content: '成果条件私有字段' }] },
  88  |   ] })).goal
  89  |   const goalId = target.goal.goalId
  90  |   const phaseId = target.phases[0].phaseId
  91  |   const milestoneId = target.milestones[0].milestoneId
  92  |   const taskId = await createTask({ name: '刷 MySQL 面试题', priority: 'HIGH', dueDate: '2026-11-30',
  93  |     estimatedMinutes: 360, attributions: [{ goalId, phaseId }] })
  94  |   await data('PUT', '/tasks/' + taskId + '/attributions', { baseVersion: 0, attributions: [{ goalId }] }, mcp)
  95  |   const paths = ['/phases/' + phaseId, '/milestones/' + milestoneId]
  96  |   for (const path of paths) {
  97  |     const preview = await data('POST', path + '/deletion-preview')
  98  |     await data('DELETE', path + '?' + new URLSearchParams({ baseVersion: '0', previewBasis: preview.previewBasis }))
  99  |   }
  100 |   const direct = await Promise.all(paths.map(path => request('POST', path + '/deletion-preview')))
  101 |   const history = await data('GET', '/history/GOAL/' + goalId) as HistoryPage
  102 |   const task = await data('GET', '/history/TASK/' + taskId) as HistoryPage
  103 |   const removed = history.items.filter(entry => entry.deletion === 'PERMANENT').map(entry =>
  104 |     [entry.operationType, entry.channel, entry.subject, entry.changes])
  105 |   const references = task.items.flatMap(entry => entry.changes)
  106 |     .filter(change => change.field === 'ATTRIBUTIONS').map(change => [change.oldValue, change.newValue])
  107 |   const stillPrivate = ['应清理阶段', '阶段私有字段', '退出条件私有字段', '应清理里程碑', '成果条件私有字段']
  108 |     .filter(text => JSON.stringify([history, task]).includes(text))
  109 |   const study = (await data('GET', '/activity-tags')).items.find((row: { builtinCode: string }) => row.builtinCode === 'STUDY').activityTagId
  110 |   const day = '2026-11-20'
  111 |   const slot = { fixedOccupied: false, activityTagId: study }
  112 |   await data('PUT', '/schedule/template', { baseSlots: [{ ...slot, startTime: '04:00', endTime: '04:00' }],
  113 |     weekdayOverrides: [] })
  114 |   const makeException = () => data('POST', '/schedule/exceptions', { businessDate: day,
  115 |     slots: [{ ...slot, start: null, end: null }] })
  116 |   const prior = await makeException()
  117 |   await data('DELETE', '/schedule/exceptions/' + prior.exceptionId + '?baseVersion=0')
  118 |   const replacement = await makeException()
  119 |   const exception = (id: string) => data('GET', '/history/SCHEDULE_EXCEPTION/' + id) as Promise<HistoryPage>
  120 |   const exceptionView = (result: HistoryPage) => [result.total, result.items.map(entry =>
  121 |     [entry.operationType, entry.channel, entry.deletion, entry.changes.map(change => [change.field, change.oldValue?.type, change.newValue?.type])])]
  122 |   const oldRows = await exception(prior.exceptionId)
  123 |   const newRows = await exception(replacement.exceptionId)
  124 |   await page.goto(service.url + '/tasks/' + taskId)
  125 |   const card = page.locator('.entity-history-card')
  126 |   await card.getByRole('heading', { name: '变更历史' }).waitFor()
  127 |   const formal = []
  128 |   const overflow = []
  129 |   for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
  130 |     await page.setViewportSize(viewport)
  131 |     const folder = viewport.width === 1440 ? 'wide-formal' : 'narrow-formal'
  132 |     const reference = await readFile(new URL('../../.scratch/planloom-figma-ia/assets/review/' + folder
  133 |       + '/task-detail_变体_变更历史_子任务已永久删除.png', import.meta.url))
  134 |     await page.evaluate(() => document.fonts.ready)
  135 |     const measured = await variantEvidence(info, '任务历史删除占位-' + viewport.width,
  136 |       await page.screenshot({ animations: 'disabled' }), reference, { left: viewport.width - 472, right: viewport.width - 32, top: 176 })
  137 |     formal.push({ width: viewport.width, withinTolerance: measured.differingPixels <= 7_000 })
  138 |     overflow.push(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
  139 |   }
  140 |   await card.getByRole('button', { name: '查看全部' }).click()
  141 |   const popup = page.getByRole('dialog', { name: '变更历史' })
  142 |   await popup.getByText(/已删除的阶段/).last().waitFor()
  143 |   const placeholder = (await popup.getByText(/已删除的阶段/).allTextContents()).join('\n')
  144 |   expect(snapshot({
  145 |     removed, references, stillPrivate, direct: direct.map(response => [response.status, response.body.code]),
  146 |     ownerTotal: [history.total, new Set(history.items.map(entry => entry.operationId)).size],
  147 |     oldId: exceptionView(oldRows), newId: exceptionView(newRows), reusesId: prior.exceptionId === replacement.exceptionId,
  148 |     placeholder, overflow,
  149 |   })).toMatchSnapshot('history-deletion-sources.json')
  150 |   if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
> 151 |     expect(snapshot(formal)).toMatchSnapshot('history-deletion-formal.json')
      |                              ^ Error: expect(string).toMatchSnapshot(expected) failed
  152 |   }
  153 | })
  154 | 
```