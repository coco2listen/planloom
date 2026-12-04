import { expect } from '@playwright/test'
import { goalTestSession, withGoalMcp } from './goal-detail-fixture'
import { test } from './isolated-server'

test.use({ initialClock: '2026-10-08T14:00:00Z' })

test('任务和具名内部阶段的备注独立续写，子任务使用自己的备注', async ({ page, service }) => {
  const { createTask, data, mcp, request, web } = await goalTestSession(page, service, '2026-10-08')
  const taskId = await createTask({ name: '写报告', executionScope: '提交三章调研报告' })
  const childId = await createTask({ name: '定稿数据表', parentTaskId: taskId })
  const path = '/tasks/' + taskId + '/notes'
  const childPath = '/tasks/' + childId + '/notes'
  const fact = { kind: 'FACT', content: '初稿已存档。' }
  const stage = { kind: 'FACT', stageName: '核对数据', content: '发现样本编号重复。' }
  const first = await request('PUT', path, fact, web, '')
  const older = await request('PUT', path, stage, mcp, '')
  const excluded = await request('PUT', childPath, { ...stage, content: '子任务已核对表头。' }, web, '')
  const result = first.status === 200 && older.status === 200 && excluded.status === 200 ? await (async () => {
    await service.setClock('2026-10-15T14:00:00Z')
    const stagePath = path + '?' + new URLSearchParams({ stageName: stage.stageName })
    const initial = await data('GET', stagePath, undefined, mcp)
    await data('PUT', path, { ...stage, content: initial.items[0].content + '\n已去重，仍需核对来源。' })
    const experience = await withGoalMcp(service.home, call => call('update_task_note', {
      taskId, kind: 'EXPERIENCE', stageName: stage.stageName, content: '核对外部来源至少需要 30 分钟。',
    }))
    const notes = await data('GET', path)
    const child = await data('GET', childPath)
    const detail = await data('GET', '/tasks/' + taskId)
    const summarize = ({ items }: { items: { stageName: string | null; kind: string; content: string }[] }) =>
      items.map(({ stageName, kind, content }) => [stageName, kind, content])
    const clear = await withGoalMcp(service.home, call => call('update_task_note', { ...stage, taskId: childId, content: '' }))
    const remaining = await data('GET', childPath)
    return { notes: summarize(notes), child: summarize(child), task: [detail.task.executionScope, detail.task.status],
      outcomes: [experience.outcome, clear.outcome, clear.data.content, remaining.total] }
  })() : null

  expect(JSON.stringify({ writes: [first.status, older.status, excluded.status], result }, null, 2) + '\n')
    .toMatchSnapshot('planning-notes-task.json')
})

test('跨日只读相关备注，复盘同时读出旧执行事实和当天备注', async ({ page, service }) => {
  const { data, mcp, request, web } = await goalTestSession(page, service, '2026-10-08')
  const early = '/days/2026-10-08'
  const today = '/days/2026-12-15'
  const tomorrow = '/days/2026-12-16'
  const newNote = (kind: string, content: string) => ({ kind, content })
  const old = await request('PUT', early + '/notes', newNote('EXPERIENCE', '核对数据的外部链接耗时 30 分钟。'), mcp, '')
  await service.setClock('2026-12-15T14:00:00Z')
  const dayFact = await request('PUT', today + '/notes', newNote('FACT', '核对数据时发现问卷编号重复。'), web, '')
  const demand = await request('PUT', tomorrow + '/notes', newNote('DATE_REQUIREMENT', '午后留 30 分钟核对数据。'), mcp, '')
  const futureFact = await request('PUT', tomorrow + '/notes', newNote('FACT', '提前写成已经完成'), mcp, '')
  const preference = await request('PUT', today + '/notes', newNote('LONG_TERM_PREFERENCE', '以后固定下午工作'), mcp, '')
  const result = old.status === 200 && dayFact.status === 200 && demand.status === 200 ? await (async () => {
    const { items: tags } = await data('GET', '/activity-tags?category=TASK')
    const activityTagId = tags.find((tag: { builtinCode: string }) => tag.builtinCode === 'STUDY').activityTagId
    await data('POST', today + '/unplanned-activities', {
      name: '临时核对链接', activityTagId, note: '打开了三个数据源。',
      timeRange: { start: { local: '2026-12-15T15:45' }, end: { local: '2026-12-15T16:00' } },
    })
    const { relevant, estimate, update } = await withGoalMcp(service.home, async call => {
      const update = await call('update_day_note', { businessDate: '2026-12-15', kind: 'EXPERIENCE', content: '写提纲用时十分钟。' })
      const q = '核对数据'
      const relevant = await call('search_day_notes', { q })
      const estimate = await call('search_day_notes', { q, dateTo: '2026-12-15', kind: 'EXPERIENCE' })
      return { relevant, estimate, update }
    })
    const review = await data('GET', today + '/review', undefined, mcp)
    const summarize = (items: { businessDate: string; kind: string; content: string }[]) =>
      items.map(({ businessDate, kind, content }) => [businessDate, kind, content])
    return { updated: update.outcome, matched: summarize(relevant.items), estimate: summarize(estimate.items),
      daily: summarize(review.dayNotes), actual: review.unplannedActivities.map(
        ({ name, note, actualSeconds }: { name: string; note: { text: string; voided: boolean }; actualSeconds: number }) => [name, note.text, actualSeconds]),
      searchWithoutCriteria: (await request('GET', '/day-notes', undefined, mcp)).body.code,
    }
  })() : null

  expect(JSON.stringify({ writes: [old.status, dayFact.status, demand.status],
    futureFact: [futureFact.status, futureFact.body.code], preference: [preference.status, preference.body.code], result,
  }, null, 2) + '\n').toMatchSnapshot('planning-notes-day.json')
})

test('窄屏可在任务与日计划编辑备注，丢失写入响应后按正文核实', async ({ page, service }, info) => {
  const { createTask } = await goalTestSession(page, service, '2026-10-08')
  const taskId = await createTask({ name: '浏览器续写报告' })
  await page.setViewportSize({ width: 390, height: 850 })
  await page.goto(service.url + '/tasks/' + taskId)
  await page.getByRole('button', { name: '添加任务备注' }).click({ timeout: 5000 })
  const editor = page.getByRole('dialog', { name: '添加任务备注' })
  await editor.getByLabel('内部阶段（可选）').fill('核对数据')
  const content = '数据源已经核对。'
  await editor.getByLabel('备注正文').fill(content)
  const dialogOverflow = await editor.evaluate(node => node.scrollWidth - node.clientWidth)
  const taskOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  await editor.screenshot({ path: info.outputPath('task-note-editor-390.png') })
  let sent = 0
  await page.route(service.url + '/api/tasks/' + taskId + '/notes', async route => {
    if (route.request().method() !== 'PUT') return route.continue()
    sent++
    if (sent === 1) return route.abort()
    await route.fetch()
    return route.abort()
  })
  await editor.getByRole('button', { name: '保存备注', exact: true }).click()
  await editor.getByText('当前备注与本次输入不同。').waitFor()
  const retained = await editor.getByLabel('备注正文').inputValue()
  await editor.getByRole('button', { name: '再次保存备注' }).click()
  const taskNotes = page.getByRole('region', { name: '任务备注', exact: true })
  await taskNotes.getByText(content, { exact: true }).waitFor()
  await editor.waitFor({ state: 'hidden' })
  await page.unroute(service.url + '/api/tasks/' + taskId + '/notes')
  await page.getByRole('button', { name: '编辑 核对数据 一次事实' }).click()
  const existing = page.getByRole('dialog', { name: '编辑任务备注 · 核对数据' })
  const original = await existing.getByLabel('备注正文').inputValue()
  const revised = original + '\n继续补核上季度样本。'
  await existing.getByLabel('备注正文').fill(revised)
  await existing.getByRole('button', { name: '保存备注', exact: true }).click()
  await taskNotes.getByText('继续补核上季度样本。', { exact: false }).waitFor()
  const toolTask = await withGoalMcp(service.home, call => call('list_task_notes', { taskId, stageName: '核对数据' }))

  const date = '2026-10-08'
  await page.goto(service.url + '/day/' + date)
  await page.getByRole('button', { name: '添加每日备注' }).click()
  const dayEditor = page.getByRole('dialog', { name: '添加每日备注' })
  await dayEditor.getByLabel('用途').selectOption('DATE_REQUIREMENT')
  await dayEditor.getByLabel('备注正文').fill('下午留出时间核对问卷。')
  await dayEditor.getByRole('button', { name: '保存备注', exact: true }).click()
  await page.getByText('下午留出时间核对问卷。', { exact: true }).waitFor()
  const dayOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  await page.getByRole('link', { name: '查看复盘', exact: true }).click()
  const reviewNote = page.getByText('下午留出时间核对问卷。', { exact: true })
  await reviewNote.waitFor()
  const reviewOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  const toolDay = await withGoalMcp(service.home, call => call('get_day_review', { businessDate: date }))
  expect(JSON.stringify({
    overflow: [dialogOverflow, taskOverflow, dayOverflow, reviewOverflow],
    sent, retained, original, stage: toolTask.items.map(({ stageName, content }: { stageName: string; content: string }) => [stageName, content]),
    daily: [await reviewNote.textContent(), toolDay.dayNotes[0].kind, toolDay.dayNotes[0].content],
  }, null, 2) + '\n').toMatchSnapshot('planning-notes-browser.json')
})

test('永久删除任务前重新核对新增备注，删除不影响当日备注', async ({ page, service }) => {
  const { createTask, data, mcp, request } = await goalTestSession(page, service, '2026-10-08')
  const taskId = await createTask({ name: '待删除的报告草稿' })
  const path = '/tasks/' + taskId
  const note = { kind: 'FACT', content: '报告草稿暂存。' }
  const dailyPath = '/days/2026-10-08/notes'
  await data('PUT', dailyPath, { kind: 'FACT', content: '上午已梳理其他材料。' })
  const before = await data('POST', path + '/deletion-preview')
  await data('PUT', path + '/notes', note, mcp)
  const after = await data('POST', path + '/deletion-preview')
  const deleteTask = (previewBasis: string) => request('DELETE', path + '?' + new URLSearchParams({ baseVersion: '0', previewBasis }))
  const stale = await deleteTask(before.previewBasis)
  const current = stale.status < 300 ? null : await deleteTask(after.previewBasis)
  const inactive = await request('GET', path + '/notes', undefined, mcp)
  const day = await data('GET', dailyPath)
  expect(JSON.stringify({ preview: [before.noteCount ?? null, after.noteCount ?? null],
    stale: [stale.status, stale.body.code], current: current?.status ?? null, gone: [inactive.status, inactive.body.code],
    daily: day.items.map(({ content }: { content: string }) => content),
  }, null, 2) + '\n').toMatchSnapshot('planning-notes-delete.json')
})

test.describe('备注迁移', () => {
  test.use({ initialJar: process.env.PLANLOOM_TEST_PRE_NOTES_JAR })
  test('重启升级后仍能读到原任务说明和执行备注', async ({ page, service }) => {
    const { createTask, data } = await goalTestSession(page, service, '2026-10-08')
    const taskId = await createTask({ name: '存量报告', description: '沿用原任务说明。' })
    const { items: tags } = await data('GET', '/activity-tags?category=TASK')
    const activityTagId = tags.find((tag: { builtinCode: string }) => tag.builtinCode === 'STUDY').activityTagId
    const early = '2026-10-08'
    await data('POST', '/days/' + early + '/unplanned-activities', {
      taskId, name: '核对旧数据源', activityTagId, note: '保留上次核对结论。',
      timeRange: { start: { local: early + 'T15:45' }, end: { local: early + 'T16:00' } },
    })
    await service.restartInitialized()
    const upgraded = await withGoalMcp(service.home, async call => {
      const before = await call('get_task_detail', { taskId })
      const notes = await call('list_task_notes', { taskId })
      const day = await call('get_day_review', { businessDate: early })
      await call('update_task_note', { taskId, stageName: '核对数据', kind: 'FACT', content: '今天已核对第二组数据。' })
      const after = await call('list_task_notes', { taskId, stageName: '核对数据' })
      return { original: [before.task.description, day.unplannedActivities[0].note.text],
        before: [notes.total, day.dayNotes ?? null], after: after.items[0].content }
    })
    expect(JSON.stringify(upgraded, null, 2) + '\n').toMatchSnapshot('planning-notes-upgrade.json')
  })
})
