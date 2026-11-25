import { expect, type Page } from '@playwright/test'
import { goalTestSession } from './goal-detail-fixture'
import { test } from './isolated-server'

const toast = (page: Page) => page.locator('.ui-toast')
const details = (page: Page) => page.locator('.goal-detail-heading')

async function loseWriteResponse(page: Page, path: string) {
  await page.route('**/api' + path, async route => {
    const committed = await route.fetch()
    if (!committed.ok()) throw new Error(await committed.text())
    await route.fulfill({ response: committed, contentType: 'text/plain', body: '响应丢失' })
  }, { times: 1 })
}

async function seedTerminalGoals(page: Page, service: Parameters<typeof goalTestSession>[1]) {
  const session = await goalTestSession(page, service)
  const { createGoal, data, preview } = session
  const cancelled = '/goals/' + (await createGoal({ name: '淘汰的方案' })).goal.goal.goalId
  const completed = '/goals/' + (await createGoal({ name: '完成的方案' })).goal.goal.goalId
  const cancellation = await data('POST', cancelled + '/cancel/preview', { baseVersion: 0 })
  await data('POST', cancelled + '/cancel', { baseVersion: 0, previewBasis: cancellation.previewBasis })
  const completion = await preview(completed, 0)
  await data('POST', completed + '/complete', { baseVersion: 0, previewBasis: completion.previewBasis })
  return { cancelled, completed, data }
}

test('已取消和已完成目标直接改变归档范围，并可从成功反馈撤销', async ({ page, service }, info) => {
  const { cancelled, completed, data } = await seedTerminalGoals(page, service)
  const list = await page.context().newPage()
  const listRegion = list.getByRole('region', { name: '目标列表' })
  const summary = () => listRegion.getByRole('status').textContent()
  async function showList(search: string) {
    await list.goto(service.url + '/goals?' + search)
    await listRegion.locator('[role="status"]').filter({ hasText: /^共 \d+ 个$/ }).waitFor()
    return summary()
  }
  async function feedback(message: string) {
    return toast(page).getByText(message, { exact: true }).textContent()
  }
  async function capture(name: string) {
    const path = info.outputPath(name + '.png')
    await page.screenshot({ path, animations: 'disabled' })
    await info.attach(name, { path, contentType: 'image/png' })
    return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  }
  const archive = details(page).getByRole('button', { name: '归档', exact: true })
  const unarchive = details(page).getByRole('button', { name: '取消归档', exact: true })
  const undoCompletion = details(page).getByRole('button', { name: '撤销完成', exact: true })
  const undo = toast(page).getByRole('button', { name: '撤销', exact: true })
  const archivedBadge = details(page).getByText('已归档', { exact: true })
  await page.goto(service.url + cancelled)
  await archive.click({ timeout: 4_000 })
  const archived = await feedback('已归档「淘汰的方案」')
  const cancelledStatus = await details(page).getByText('已取消', { exact: true }).textContent()
  const overflow1440 = await capture('已取消目标归档 1440')
  const hidden = await showList('status=cancelled')
  await list.getByRole('button', { name: '筛选目标', exact: true }).click()
  await list.getByRole('checkbox', { name: '包含已归档' }).check()
  await list.getByRole('button', { name: '应用筛选' }).click()
  const listed = listRegion.getByRole('listitem').filter({ hasText: '淘汰的方案' })
  await listed.waitFor()
  const included = await listed.getByText(/^(已取消|已归档)$/).allTextContents()
  const differentStatus = await showList('status=completed&includeArchived=true')
  const completionOnly = await listRegion.getByRole('link', { name: '完成的方案', exact: true }).textContent()
  await undo.click()
  const undoArchive = await feedback('已撤销归档「淘汰的方案」')
  const visible = await showList('status=cancelled')
  const undoArchiveStatus = await listed.getByText('已取消', { exact: true }).textContent()
  const undoArchiveBadge = await listed.getByText('已归档', { exact: true }).count()

  await data('POST', completed + '/archive', { baseVersion: 1 })
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto(service.url + completed)
  await archivedBadge.waitFor()
  const archivedActions = await undoCompletion.count()
  await unarchive.click()
  const unarchived = await feedback('已取消归档「完成的方案」')
  await undoCompletion.waitFor()
  const availableAgain = await undoCompletion.textContent()
  const overflow1366 = await capture('已完成目标取消归档 1366')
  const completedVisible = await showList('status=completed')
  await undo.click()
  const undoUnarchive = await feedback('已重新归档「完成的方案」')
  const completedStatus = await details(page).getByText('已完成', { exact: true }).textContent()
  const completedHidden = await showList('status=completed')
  await expect(JSON.stringify({ archived, cancelledStatus, hidden, included, differentStatus, completionOnly,
    undoArchive, visible, undoArchiveStatus, undoArchiveBadge, archivedActions, unarchived, availableAgain,
    completedVisible, undoUnarchive, completedStatus, completedHidden, overflow1440, overflow1366,
    dialogs: await page.getByRole('dialog').count() }, null, 2) + '\n').toMatchSnapshot('goal-archive-browser.json')
})

test('撤销的响应丢失时先读回，再以原版本与幂等键重试', async ({ page, service }) => {
  const { completed, data } = await seedTerminalGoals(page, service)
  await data('POST', completed + '/archive', { baseVersion: 1 })
  await page.goto(service.url + completed)
  const undoCompletion = details(page).getByRole('button', { name: '撤销完成', exact: true })
  const archive = details(page).getByRole('button', { name: '归档', exact: true })
  const archivedBadge = details(page).getByText('已归档', { exact: true })
  const undo = toast(page).getByRole('button', { name: '撤销', exact: true })
  const read = page.getByRole('button', { name: '重新读取', exact: true })
  const retry = page.getByRole('button', { name: '按原请求重试', exact: true })
  const attempts: { action: string; baseVersion: number; key: string | undefined }[] = []
  page.on('request', request => {
    if (!request.url().startsWith(service.url + '/api' + completed + '/') || request.method() !== 'POST') return
    attempts.push({ action: request.url().split('/').at(-1)!, baseVersion: request.postDataJSON().baseVersion,
      key: request.headers()['idempotency-key'] })
  })
  await loseWriteResponse(page, completed + '/archive')

  await details(page).getByRole('button', { name: '取消归档', exact: true }).click()
  await undoCompletion.waitFor()
  await undo.click()
  const uncertain = await page.getByText('结果待核实，请刷新读回后再重试。', { exact: true }).textContent()
  const beforeReading = {
    archiveDisabled: await archive.isDisabled(),
    undoCompletionDisabled: await undoCompletion.isDisabled(),
    retryDisabled: await retry.isDisabled({ timeout: 4_000 }),
    archivedBadge: await archivedBadge.count(),
    success: await toast(page).count(),
  }
  const readResponse = page.waitForResponse(response => response.url() === service.url + '/api' + completed)
  await read.click()
  await readResponse
  await page.locator('button:not([disabled])').filter({ hasText: /^按原请求重试$/ }).waitFor()
  const afterReading = {
    undoCompletionDisabled: await undoCompletion.isDisabled(),
    archivedBadge: await archivedBadge.count(),
    attempts: attempts.length,
  }
  await retry.click()
  const result = await toast(page).getByText('已重新归档「完成的方案」', { exact: true }).textContent()
  await archivedBadge.waitFor()
  const header = (await data('GET', completed)).goal
  const keys = attempts.map(({ key }) => key)
  await expect(JSON.stringify({ uncertain, beforeReading, afterReading, result,
    attempts: attempts.map(({ action, baseVersion }) => [action, baseVersion]),
    newKeyForUndo: Boolean(keys[0] && keys[1] && keys[0] !== keys[1]),
    originalKeyOnRetry: Boolean(keys[1] && keys[1] === keys[2]),
    finalVersion: header.version, finalActions: await undoCompletion.count() }, null, 2) + '\n')
    .toMatchSnapshot('goal-archive-readback.json')
})

test('撤销遇到更新版本时读回，保留另一端写入的归档状态', async ({ page, service }) => {
  const { completed, data } = await seedTerminalGoals(page, service)
  const detailUrl = service.url + '/api' + completed
  const archive = details(page).getByRole('button', { name: '归档', exact: true })
  const unarchive = details(page).getByRole('button', { name: '取消归档', exact: true })
  const undo = toast(page).getByRole('button', { name: '撤销', exact: true })
  await page.goto(service.url + completed)
  await archive.waitFor()
  const firstRead = page.waitForResponse(response => response.url() === detailUrl)
  await archive.click()
  await undo.waitFor()
  await firstRead

  await data('POST', completed + '/unarchive', { baseVersion: 2 })
  await data('POST', completed + '/archive', { baseVersion: 3 })
  let failRead = false
  await page.route('**/api' + completed, async route => {
    if (!failRead) return route.continue()
    failRead = false
    await route.fulfill({ status: 503, contentType: 'text/plain', body: '读取暂未完成' })
  })
  await page.route('**/api' + completed + '/unarchive', async route => {
    const conflict = await route.fetch()
    failRead = true
    await route.fulfill({ response: conflict })
  }, { times: 1 })
  const undoRequest = page.waitForResponse(response => response.url() === detailUrl + '/unarchive')
  const failedRead = page.waitForResponse(response => response.url() === detailUrl && response.status() === 503)
  await undo.click()
  const conflict = await undoRequest
  await failedRead
  const conflictMessage = await details(page).getByText('对象版本已更新', { exact: true }).textContent()
  const versionRejected = (await conflict.json()).versionConflict.currentVersion
  const rejectedBase = conflict.request().postDataJSON().baseVersion
  const afterConflict = {
    disabled: await unarchive.isDisabled(),
    archived: await details(page).getByText('已归档', { exact: true }).textContent(),
    undo: await undo.count(),
    version: (await data('GET', completed)).goal.version,
  }

  await details(page).getByRole('button', { name: '重新读取', exact: true }).click({ timeout: 4_000 })
  const directRequest = page.waitForResponse(response => response.url() === detailUrl + '/unarchive')
  await unarchive.click()
  const fresh = await directRequest
  const updated = await toast(page).getByText('已取消归档「完成的方案」', { exact: true }).textContent()
  await expect(JSON.stringify({ conflict: [conflict.status(), conflictMessage, rejectedBase, versionRejected],
    afterConflict, fresh: [fresh.status(), fresh.request().postDataJSON().baseVersion],
    updated }, null, 2) + '\n').toMatchSnapshot('goal-archive-conflict.json')
})

test('幂等重放读取到后续版本时不提供旧操作的撤销', async ({ page, service }) => {
  const { completed, data } = await seedTerminalGoals(page, service)
  await page.goto(service.url + completed)
  const archive = details(page).getByRole('button', { name: '归档', exact: true })
  await loseWriteResponse(page, completed + '/archive')
  await archive.click()
  const retry = page.getByRole('button', { name: '按原请求重试', exact: true })
  await retry.waitFor()
  await data('POST', completed + '/unarchive', { baseVersion: 2 })
  await data('POST', completed + '/archive', { baseVersion: 3 })
  await details(page).getByRole('button', { name: '重新读取', exact: true }).click()
  await retry.click()
  const feedback = await toast(page).getByText('「完成的方案」已有后续变更', { exact: true }).textContent({ timeout: 4_000 })
  const header = (await data('GET', completed)).goal
  await expect(JSON.stringify({ feedback, undo: await toast(page).getByRole('button', { name: '撤销', exact: true }).count(),
    available: await details(page).getByRole('button', { name: '取消归档', exact: true }).textContent(),
    version: header.version }, null, 2) + '\n').toMatchSnapshot('goal-archive-superseded.json')
})
