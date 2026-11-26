import { expect } from '@playwright/test'
import { goalTestSession } from './goal-detail-fixture'
import { test } from './isolated-server'

test('日计划备注遇到另一端同字段更新时保留本地文字、选区和焦点', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service)
  const work = (await data('GET', '/activity-tags')).items.find((item: { builtinCode: string }) => item.builtinCode === 'WORK')
  const date = '2026-11-19'
  const activity = await data('POST', '/days/' + date + '/unplanned-activities', {
    name: '核对记录', activityTagId: work.activityTagId,
  })
  const path = '/unplanned-activities/' + activity.unplannedActivityId
  const initial = await data('PATCH', path, { baseVersion: activity.version, note: '原备注' })
  const other = await page.context().browser()!.newContext()
  try {
    const otherPage = await other.newPage()
    await otherPage.goto(service.url + '/welcome')
    const csrf = (await other.cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')!
    await page.goto(service.url + '/day/' + date)
    await page.getByRole('button', { name: '核对记录', exact: true }).click()
    const note = page.getByRole('textbox', { name: '备注', exact: true })
    await note.fill('正在编辑的本地备注')
    await note.evaluate(node => (node as HTMLTextAreaElement).setSelectionRange(2, 5))
    const update = await otherPage.request.patch(service.url + '/api' + path, {
      headers: { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(csrf.value),
        'Idempotency-Key': crypto.randomUUID() },
      data: { baseVersion: initial.version, note: '另一个窗口已保存的备注' },
    })
    if (!update.ok()) throw new Error(await update.text())
    const pathname = '/api/days/' + date
    await page.waitForResponse(response => new URL(response.url()).pathname === pathname && response.request().method() === 'GET')
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
    const inProgress = await note.evaluate(node => {
      const field = node as HTMLTextAreaElement
      return { text: field.value, selection: [field.selectionStart, field.selectionEnd], focused: field === document.activeElement }
    })
    expect(JSON.stringify({ inProgress, current: await page.getByText('另一个窗口已保存的备注', { exact: true }).isVisible(),
      useCurrent: await page.getByRole('button', { name: '使用当前值' }).isVisible(),
      keepMine: await page.getByRole('button', { name: '保留我的修改' }).isVisible(),
    }) + '\n').toMatchSnapshot('execution-note-keeps-local-edit.json')
  } finally { await other.close() }
})

test('复盘备注丢回执后用原请求归因，首次读取失败时保留原稿', async ({ page, service }) => {
  const session = await goalTestSession(page, service)
  const date = '2026-11-19'
  const work = (await session.data('GET', '/activity-tags')).items.find((item: { builtinCode: string }) => item.builtinCode === 'WORK')
  const activity = await session.data('POST', '/days/' + date + '/unplanned-activities', {
    name: '待核实的活动', activityTagId: work.activityTagId, note: '原备注',
  })
  const endpoint = '/unplanned-activities/' + activity.unplannedActivityId
  const url = service.url + '/api' + endpoint
  const writes: { key: string; body: string | null; status: number }[] = []
  const reads: { key: string; body: string | null; result: boolean | null }[] = []
  await page.route(url, async route => {
    const response = await route.fetch()
    writes.push({ key: route.request().headers()['idempotency-key'], body: route.request().postData(), status: response.status() })
    await route.abort('failed')
  })
  await page.route(url + '/result', async route => {
    const identity = { key: route.request().headers()['idempotency-key'], body: route.request().postData() }
    if (!reads.length) {
      reads.push({ ...identity, result: null })
      await route.abort('failed')
      return
    }
    const response = await route.fetch()
    reads.push({ ...identity, result: (await response.json()).data?.committed ?? false })
    await route.fulfill({ response })
  })
  await page.goto(service.url + '/day/' + date + '/review')
  await page.getByRole('button', { name: '待核实的活动', exact: true }).click()
  const note = page.getByRole('textbox', { name: '备注', exact: true })
  await note.fill('待核实的修改')
  await page.getByRole('button', { name: '保存备注', exact: true }).click()
  await page.getByText('读取失败：连接已中断，请检查本地服务。', { exact: true }).waitFor({ timeout: 8000 })
  const pending = await page.locator('textarea[aria-label="备注"]').inputValue()
  const retryDisabled = await page.getByRole('button', { name: '按原请求重试', exact: true }).isDisabled()
  await page.getByRole('button', { name: '读取最新结果', exact: true }).click()
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  const readBack = await session.data('GET', '/days/' + date + '/review')
  const evidence = {
    pending, retryDisabled, UI: await note.inputValue(), saveVisible: await page.getByRole('button', { name: '保存备注', exact: true }).isVisible(),
    writes: writes.map(row => row.status), reads: reads.map(row => row.result),
    sameKey: Boolean(writes[0]?.key) && reads.every(row => row.key === writes[0].key),
    sameBody: reads.every(row => row.body === writes[0]?.body),
    web: readBack.unplannedActivities[0].note.text,
  }
  expect(JSON.stringify(evidence, null, 2) + '\n').toMatchSnapshot('execution-note-result.json')
})

test('执行反馈逐字段解决冲突，干净字段读回后保留另一端修改', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service)
  const date = '2026-11-19'
  const work = (await data('GET', '/activity-tags')).items.find((item: { builtinCode: string }) => item.builtinCode === 'WORK')
  const activity = await data('POST', '/days/' + date + '/unplanned-activities', { name: '并发反馈', activityTagId: work.activityTagId })
  const endpoint = '/unplanned-activities/' + activity.unplannedActivityId
  const initial = await data('PATCH', endpoint, { baseVersion: activity.version, executionPosition: '原位置', issue: '原问题' })
  await page.goto(service.url + '/day/' + date)
  await page.getByRole('button', { name: '并发反馈', exact: true }).click()
  await page.getByRole('button', { name: '编辑估计进度', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '编辑执行反馈' })
  const progress = dialog.getByRole('spinbutton', { name: '估计进度（%）' })
  const position = dialog.getByRole('textbox', { name: '执行位置', exact: true })
  const issue = dialog.getByRole('textbox', { name: '问题', exact: true })
  await progress.fill('0')
  await position.fill('本地位置')
  await position.evaluate(node => (node as HTMLTextAreaElement).setSelectionRange(1, 3))
  const dayPath = '/api/days/' + date
  const readBack = page.waitForResponse(async response => new URL(response.url()).pathname === dayPath
    && response.request().method() === 'GET' && response.ok()
    && (await response.json()).data.unplannedActivities[0].issue === '另一端的问题')
  await data('PATCH', endpoint, { baseVersion: initial.version, executionPosition: '另一端的位置', issue: '另一端的问题' })
  await readBack
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
  const cleanField = await issue.inputValue()
  const dirtyField = await position.evaluate(node => {
    const field = node as HTMLTextAreaElement
    return { value: field.value, selection: [field.selectionStart, field.selectionEnd], focused: field === document.activeElement }
  })
  const save = dialog.getByRole('button', { name: '保存', exact: true })
  await save.click()
  const conflict = dialog.getByRole('group', { name: '执行位置冲突' })
  await conflict.waitFor({ timeout: 7000 })
  const competing = [await conflict.getByText('另一端的位置', { exact: true }).isVisible(),
    await conflict.getByText('本地位置', { exact: true }).isVisible()]
  await conflict.getByRole('button', { name: '使用当前值', exact: true }).click()
  const preservedProgress = await progress.inputValue()
  await save.click()
  await dialog.waitFor({ state: 'hidden' })
  const saved = (await data('GET', '/days/' + date + '/review')).unplannedActivities[0]
  expect(JSON.stringify({ cleanField, dirtyField, competing, preservedProgress,
    saved: { progress: saved.estimatedProgress, position: saved.executionPosition, issue: saved.issue },
  }, null, 2) + '\n').toMatchSnapshot('execution-feedback-field-conflict.json')
})
