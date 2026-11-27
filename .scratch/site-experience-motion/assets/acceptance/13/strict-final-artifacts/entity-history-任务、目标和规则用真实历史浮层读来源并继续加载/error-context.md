# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: entity-history.spec.ts >> 任务、目标和规则用真实历史浮层读来源并继续加载
- Location: web/tests/entity-history.spec.ts:143:1

# Error details

```
Error: expect(string).toMatchSnapshot(expected) failed

  @@ -1,12 +1,12 @@
   [
     {
       "board": "rules_变体_变更历史",
       "width": 1440,
  -    "withinTolerance": true
  +    "withinTolerance": false
     },
     {
       "board": "rules_变体_变更历史",
       "width": 1366,
  -    "withinTolerance": true
  +    "withinTolerance": false
     }
   ]


  Snapshot: entity-history-formal.json

```

# Page snapshot

```yaml
- generic [ref=f4e2]:
  - banner [ref=f4e3]:
    - link "Planloom 首页" [ref=f4e4] [cursor=pointer]:
      - /url: /day
      - generic [ref=f4e5]: Planloom
    - navigation "主导航" [ref=f4e6]:
      - link "日计划" [ref=f4e7] [cursor=pointer]:
        - /url: /day
      - link "目标" [ref=f4e12] [cursor=pointer]:
        - /url: /goals
      - link "任务" [ref=f4e17] [cursor=pointer]:
        - /url: /tasks
      - link "作息" [ref=f4e21] [cursor=pointer]:
        - /url: /schedule
      - link "规则与决策" [ref=f4e24] [cursor=pointer]:
        - /url: /rules
      - link "统计" [ref=f4e29] [cursor=pointer]:
        - /url: /stats
    - generic [ref=f4e33]:
      - button "已连接，刷新状态" [ref=f4e34] [cursor=pointer]: 已连接
      - link "设置" [ref=f4e38] [cursor=pointer]:
        - /url: /settings
  - main [ref=f4e42]:
    - heading "规则与决策" [level=1] [ref=f4e43]
    - region "规则" [ref=f4e44]:
      - generic [ref=f4e45]:
        - generic [ref=f4e46]:
          - heading "规则" [level=2] [ref=f4e47]
          - paragraph [ref=f4e48]: 1 条生效中 · 0 条已过期 · 0 条已停用
        - generic [ref=f4e49] [cursor=pointer]:
          - switch "显示已停用" [ref=f4e50]
          - text: 显示已停用
      - region "临时规则" [ref=f4e51]:
        - article "数据库专项本周只安排复习。" [ref=f4e52]:
          - generic [ref=f4e53]:
            - generic [ref=f4e54]:
              - generic [ref=f4e55]: 生效中
              - generic [ref=f4e56]: 更新于 11月19日 12:00 · Web
            - paragraph [ref=f4e57]: 数据库专项本周只安排复习。
            - generic [ref=f4e58]:
              - generic [ref=f4e59]:
                - generic [ref=f4e60]:
                  - text: 目标
                  - generic [ref=f4e63]: Java 后端
                - generic [ref=f4e64]:
                  - text: 日期
                  - generic [ref=f4e67]: 11月19日 至 11月22日
                - generic [ref=f4e68]: 临时规则
              - generic [ref=f4e69]:
                - button "编辑正文" [ref=f4e70] [cursor=pointer]
                - button "更多操作" [ref=f4e71] [cursor=pointer]
                - button "变更历史" [active] [ref=f4e72] [cursor=pointer]
    - region "决策" [ref=f4e73]:
      - generic [ref=f4e74]:
        - heading "决策" [level=2] [ref=f4e75]
        - generic [ref=f4e76]: 共 0 项
        - generic [ref=f4e77]: 只读
      - paragraph [ref=f4e81]: 由规划对话记录，页面不提供修改。已确认只表示规划结论已定，不是重大操作的真实确认；待处理决策不计入导航的待确认数量。
      - generic [ref=f4e82]:
        - strong [ref=f4e84]: 还没有决策
        - paragraph [ref=f4e85]: 在规划对话中记录决策后，可在这里查看。
```

# Test source

```ts
  111 |   await data('PATCH', '/repetition/settings', { baseVersion: 0, round1Days: 2, round2Days: 4, round3Days: 8, round4Days: 15, round5Days: 31 })
  112 |   await configureTomorrow(data, tagId)
  113 |   const exception = await data('POST', '/schedule/exceptions', {
  114 |     businessDate: '2026-11-20', slots: [{ start: null, end: null, activityTagId: tagId,
  115 |       fixedOccupied: false }],
  116 |   })
  117 |   const all = await Promise.all([
  118 |     data('GET', '/history/GOAL/' + goalId), data('GET', '/history/TASK/' + task),
  119 |     data('GET', '/history/DECISION/' + decision.decisionId), data('GET', '/history/RULE/' + applied.target.id),
  120 |     data('GET', '/history/SCHEDULE_SETTING/current'), data('GET', '/history/REPETITION_SETTING/current'),
  121 |     data('GET', '/history/SCHEDULE_EXCEPTION/' + exception.exceptionId),
  122 |     data('GET', '/history/TASK/' + archived),
  123 |     data('GET', '/history/TASK/' + child),
  124 |     data('GET', '/history/REVIEW_SEQUENCE/' + reviewSequenceId),
  125 |     data('GET', '/history/ACTIVITY_TAG/' + activityTag.activityTagId),
  126 |   ]) as HistoryPage[]
  127 |   const goalDetail = await data('GET', '/goals/' + goalId)
  128 |   const normalize = (value: unknown) => JSON.stringify(value, (key, matched) =>
  129 |     key === 'id' && typeof matched === 'string' && /^\d+$/.test(matched) ? '<id>' : matched)
  130 |   const observed = {
  131 |     sameGoalStream: JSON.stringify(goalDetail.recentHistory) === JSON.stringify(all[0].items.slice(0, 2)),
  132 |     independentSources: all.map(({ items, total }) => ({
  133 |       total, entries: items.map(entry => ({
  134 |         operation: entry.operationType, channel: entry.channel, applied: entry.viaPendingChange?.proposedChannel ?? null,
  135 |         status: entry.proposal?.status ?? null,
  136 |         changes: entry.changes.map(change => [change.subject.type, change.field, change.oldValue, change.newValue]),
  137 |       })),
  138 |     })),
  139 |   }
  140 |   expect(JSON.stringify(JSON.parse(normalize(observed)), null, 2) + '\n').toMatchSnapshot('entity-history-values.json')
  141 | })
  142 | 
  143 | test('任务、目标和规则用真实历史浮层读来源并继续加载', async ({ page, service }, info) => {
  144 |   const { data, createGoal, createTask, mcp } = await goalTestSession(page, service)
  145 |   const goalId = (await createGoal({ name: 'Java 后端', deadlineDate: '2027-02-28' })).goal.goal.goalId
  146 |   await data('PATCH', '/goals/' + goalId, { baseVersion: 0, deadlineDate: '2027-03-31' })
  147 |   const task = await createTask({ name: '刷 MySQL 面试题', estimatedMinutes: 300 })
  148 |   for (let i = 0; i < 50; i++) {
  149 |     await data('PATCH', '/tasks/' + task, { baseVersion: i, estimatedMinutes: 301 + i }, mcp)
  150 |   }
  151 |   const rule = await data('POST', '/rules', { body: '数据库专项在本周不安排新任务，只复习已完成内容。', goalIds: [goalId],
  152 |     dateFrom: '2026-11-19', dateTo: '2026-11-22' }, mcp)
  153 |   const ruleId = rule.rule?.ruleId ?? (await data('POST', '/pending-changes/' + rule.pendingChange.pendingChangeId + '/confirm')).target.id
  154 |   await data('PATCH', '/rules/' + ruleId, { baseVersion: 0, body: '数据库专项本周只安排复习。' })
  155 |   const scenarios = [
  156 |     { route: '/goals/' + goalId, trigger: '变更历史', board: null, label: '更新目标' },
  157 |     { route: '/tasks/' + task, trigger: '查看全部', board: null, label: '更新任务' },
  158 |     { route: '/rules', trigger: '变更历史', board: 'rules_变体_变更历史', label: '修改正文' },
  159 |   ];
  160 |   const overflow: { route: string; width: number; value: number[] }[] = []
  161 |   const formal: { board: string; width: number; withinTolerance: boolean }[] = []
  162 |   const observed = []
  163 |   for (const scenario of scenarios) {
  164 |     await page.goto(service.url + scenario.route)
  165 |     await page.getByRole('button', { name: scenario.trigger, exact: true }).click()
  166 |     const dialog = page.getByRole('dialog', { name: '变更历史' })
  167 |     await dialog.getByText(new RegExp('^' + scenario.label)).first().waitFor()
  168 |     const history = dialog.locator('.entity-history-list > li')
  169 |     const route = scenario.route.split('/')[1]
  170 |     const latest = await history.first().locator('.entity-history-source').textContent()
  171 |     const count = await history.count()
  172 |     for (const size of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
  173 |       await page.setViewportSize(size)
  174 |       await page.evaluate(() => document.fonts.ready.then(() => undefined))
  175 |       overflow.push({ route, width: size.width, value: await dialog.evaluate(node => [
  176 |         document.documentElement.scrollWidth - document.documentElement.clientWidth, node.scrollWidth - node.clientWidth,
  177 |       ]) })
  178 |       if (scenario.board) {
  179 |         const folder = size.width === 1440 ? 'formal' : 'narrow-formal'
  180 |         const path = new URL('../../.scratch/planloom-figma-ia/assets/review/' + folder + '/' + scenario.board + '.png', import.meta.url)
  181 |         const evidence = await variantEvidence(info, route + '-' + size.width, await page.screenshot({ animations: 'disabled' }),
  182 |           await readFile(path), { top: 56 })
  183 |         formal.push({ board: scenario.board, width: size.width, withinTolerance: evidence.differingPixels <= 7_000 })
  184 |       }
  185 |     }
  186 |     if (route === 'tasks') {
  187 |       const gate = Promise.withResolvers<void>()
  188 |       await page.route('**/api/history/TASK/*?before=*', async delayed => {
  189 |         const result = await delayed.fetch({ headers: { 'Sec-Fetch-Site': 'same-origin' }, maxRetries: 0 })
  190 |         await gate.promise
  191 |         await delayed.fulfill({ response: result })
  192 |       }, { times: 1 })
  193 |       const more = dialog.getByRole('button', { name: '加载更多', exact: true })
  194 |       await more.focus()
  195 |       await page.keyboard.press('Enter')
  196 |       const loading = dialog.getByRole('button', { name: '正在加载…', exact: true })
  197 |       await loading.waitFor()
  198 |       const inProgress = await loading.evaluate(node => ({ focusStayed: node === document.activeElement,
  199 |         disabled: node.getAttribute('aria-disabled'), items: node.closest('[role="dialog"]')?.querySelectorAll('.entity-history-list > li').length }))
  200 |       gate.resolve()
  201 |       await history.getByText(/创建任务/).waitFor()
  202 |       const finalPage = await history.nth(count).evaluate(node => ({ focused: node === document.activeElement,
  203 |         text: node.querySelector('p')?.textContent }))
  204 |       expect(JSON.stringify({ inProgress, finalPage }, null, 2) + '\n').toMatchSnapshot('entity-history-pagination-focus.json')
  205 |     }
  206 |     observed.push({ route, latest, count, last: await history.last().locator('p').first().textContent(), viewed: await history.count() })
  207 |     await dialog.getByRole('button', { name: '关闭', exact: true }).click()
  208 |   }
  209 |   expect(JSON.stringify({ observed, overflow }, null, 2) + '\n').toMatchSnapshot('entity-history-browser.json')
  210 |   if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
> 211 |     expect(JSON.stringify(formal, null, 2) + '\n').toMatchSnapshot('entity-history-formal.json')
      |                                                    ^ Error: expect(string).toMatchSnapshot(expected) failed
  212 |   }
  213 | })
  214 | 
  215 | test('计划配置、执行专用历史和重启不生成对象历史条目', async ({ page, service }) => {
  216 |   const { data, createTask } = await goalTestSession(page, service)
  217 |   const date = '2026-11-19'
  218 |   const taskId = await createTask({ name: '补录到原任务' })
  219 |   const tagId = (await data('GET', '/activity-tags')).items.find((tag: { builtinCode: string }) => tag.builtinCode === 'STUDY').activityTagId
  220 |   const paths = ['/history/TASK/' + taskId, '/history/ACTIVITY_TAG/' + tagId,
  221 |     '/history/SCHEDULE_SETTING/current', '/history/REPETITION_SETTING/current']
  222 |   async function history() {
  223 |     return await Promise.all(paths.map(path => data('GET', path)))
  224 |   }
  225 |   const before = await history()
  226 |   const templateSaved = await configureTomorrow(data, tagId)
  227 |   const { version } = await data('GET', '/settings/business-day')
  228 |   const businessDaySaved = await data('PUT', '/settings/business-day', { boundaryTime: '05:00', zoneId: 'Asia/Shanghai', baseVersion: version })
  229 |   const name = '补录任务用时'
  230 |   const activity = await data('POST', '/days/' + date + '/unplanned-activities', {
  231 |     name, activityTagId: tagId, taskId, timeRange: { start: { local: date + 'T10:00' }, end: { local: date + 'T10:10' } },
  232 |   })
  233 |   const voided = await data('POST', '/unplanned-activities/' + activity.unplannedActivityId + '/void', {
  234 |     baseVersion: activity.version,
  235 |   })
  236 |   const restored = await data('POST', '/unplanned-activities/' + activity.unplannedActivityId + '/restore', {
  237 |     baseVersion: voided.version,
  238 |   })
  239 |   const after = await history()
  240 |   const execution = (await data('GET', '/tasks/' + taskId)).recentExecutionDays
  241 |   await service.restartInitialized()
  242 |   const reopened = await service.health()
  243 |   const reopenedHistories = await history()
  244 |   const observed = {
  245 |     normalWrites: { template: Boolean(templateSaved), boundary: Boolean(businessDaySaved.outcome),
  246 |       activity: [activity.version, voided.voided, restored.voided, execution[0]?.entries[0]?.title] },
  247 |     sameHistory: JSON.stringify(before) === JSON.stringify(after),
  248 |     reopened: reopened.status,
  249 |     sameHistoryAfterRestart: JSON.stringify(after) === JSON.stringify(reopenedHistories),
  250 |   }
  251 |   expect(JSON.stringify(observed, null, 2) + '\n').toMatchSnapshot('entity-history-exclusions.json')
  252 | })
  253 | 
```