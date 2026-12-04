import { expect, type Page } from '@playwright/test'
import { goalTestSession } from './goal-detail-fixture'
import { test } from './isolated-server'

const toast = (page: Page) => page.locator('.ui-toast')
const details = (page: Page) => page.locator('.goal-detail-heading')
const activeText = (page: Page) => page.evaluate(() => document.activeElement === document.body ? 'BODY' : document.activeElement?.textContent?.trim())
const frames = (page: Page) => page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))

async function loseWriteResponse(page: Page, path: string) {
  await page.route('**/api' + path, async route => {
    const committed = await route.fetch()
    if (!committed.ok()) throw new Error(await committed.text())
    await route.abort('connectionreset')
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
  return { ...session, cancelled, completed }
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
  const visibleArchiveLabels = await listed.getByText(/^(已取消|已归档)$/).allTextContents()
  const archivedGoal = (await data('GET', cancelled)).goal
  const included = [archivedGoal.status === 'CANCELLED' && '已取消', archivedGoal.archivedAt && '已归档'].filter(Boolean)
  const differentStatus = await showList('status=completed&includeArchived=true')
  const completionOnly = await listRegion.getByRole('link', { name: '完成的方案', exact: true }).textContent()
  await undo.click()
  const undoArchive = await feedback('已撤销归档「淘汰的方案」')
  const visible = await showList('status=cancelled')
  const undoArchiveStatus = (await data('GET', cancelled)).goal.status === 'CANCELLED' ? '已取消' : null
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
  await expect(JSON.stringify({ archived, cancelledStatus, hidden, included, visibleArchiveLabels, differentStatus, completionOnly,
    undoArchive, visible, undoArchiveStatus, undoArchiveBadge, archivedActions, unarchived, availableAgain,
    completedVisible, undoUnarchive, completedStatus, completedHidden, overflow1440, overflow1366,
    dialogs: await page.getByRole('dialog').count() }, null, 2) + '\n').toMatchSnapshot('goal-archive-browser.json')
})

test('归档与独立取消归档丢失响应后只读业务事实，不生成撤销', async ({ page, service }) => {
  const { completed, data } = await seedTerminalGoals(page, service)
  await page.goto(service.url + completed)
  const attempts: { method: string; path: string; key: boolean }[] = []
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (!path.startsWith('/api' + completed) && !path.startsWith('/api/history/GOAL/')) return
    attempts.push({ method: request.method(), path: path.replace(completed, '/goals/<目标>').replace(/GOAL\/\d+$/, 'GOAL/<目标>'),
      key: 'idempotency-key' in request.headers() })
  })
  await loseWriteResponse(page, completed + '/archive')
  await details(page).getByRole('button', { name: '归档', exact: true }).click()
  const state = '归档结果待核实'
  await toast(page).getByText(state, { exact: true }).waitFor()
  const archived = await toast(page).innerText()
  const noUndo = await toast(page).getByRole('button', { name: '撤销', exact: true }).count()
  await loseWriteResponse(page, completed + '/unarchive')
  await details(page).getByRole('button', { name: '取消归档', exact: true }).click()
  await toast(page).getByText(/当前未归档/).waitFor()
  const unarchived = await toast(page).innerText()
  const header = (await data('GET', completed)).goal
  expect(JSON.stringify({ archived, unarchived, noUndo,
    writes: attempts.filter(row => row.method !== 'GET'),
    historyRead: attempts.some(row => row.method === 'GET' && row.path.startsWith('/api/history/GOAL')),
    final: { version: header.version, archived: Boolean(header.archivedAt), status: header.status } }, null, 2) + '\n')
    .toMatchSnapshot('goal-archive-readback.json')
})

test('换进程核实同一规划空间时，已提交的归档仍可撤销', async ({ page, service }) => {
  const { completed, data } = await seedTerminalGoals(page, service)
  await page.goto(service.url + completed)
  const archivedResponse = Promise.withResolvers<number>()
  const releaseArchive = Promise.withResolvers<void>()
  const planningStarted = Promise.withResolvers<void>()
  const releasePlanning = Promise.withResolvers<void>()
  const archiveUrl = service.url + '/api' + completed + '/archive'
  const originalPid = (await service.health()).pid
  const connection = page.getByRole('button', { name: '已连接，刷新状态', exact: true })
  await connection.waitFor()
  await page.route(archiveUrl, async route => {
    const response = await route.fetch()
    const body = await response.body()
    archivedResponse.resolve(response.status())
    await releaseArchive.promise
    await route.fulfill({ status: response.status(), headers: response.headers(), body })
  }, { times: 1 })
  await page.route(service.url + '/api/settings/planning-space', async route => {
    const requestPid = route.request().headers()['x-planloom-service-pid']
    if (requestPid && requestPid !== String(originalPid)) {
      planningStarted.resolve()
      await releasePlanning.promise
    }
    await route.continue()
  })
  try {
    await details(page).getByRole('button', { name: '归档', exact: true }).click()
    const archiveStatus = await archivedResponse.promise
    await service.restartInitialized()
    await planningStarted.promise
    releaseArchive.resolve()
    const message = await toast(page).locator('.ui-toast-message').textContent()
    const undo = toast(page).getByRole('button', { name: '撤销', exact: true })
    const undoWhileVerifying = await undo.count()
    releasePlanning.resolve()
    await connection.waitFor()
    const undoAfterRecovery = await undo.count()
    if (undoAfterRecovery) {
      await undo.click()
      await toast(page).getByText('已撤销归档「完成的方案」', { exact: true }).waitFor()
    }
    const final = (await data('GET', completed)).goal
    expect(JSON.stringify({ archiveStatus, changedPid: (await service.health()).pid !== originalPid, message,
      undoWhileVerifying, undoAfterRecovery, archived: Boolean(final.archivedAt), version: final.version }, null, 2) + '\n')
      .toMatchSnapshot('goal-archive-restart-inflight.json')
  } finally {
    releaseArchive.resolve()
    releasePlanning.resolve()
  }
})

test('旧进程预检响应晚到时，读取新进程的归档状态后可独立操作', async ({ page, service }) => {
  const { completed, data } = await seedTerminalGoals(page, service)
  await page.goto(service.url + completed)
  const undo = toast(page).getByRole('button', { name: '撤销', exact: true })
  await details(page).getByRole('button', { name: '归档', exact: true }).click()
  await undo.waitFor()
  const originalPid = (await service.health()).pid
  const oldPlanning = Promise.withResolvers<void>()
  const newPlanning = Promise.withResolvers<void>()
  const releaseOld = Promise.withResolvers<void>()
  const releaseNew = Promise.withResolvers<void>()
  const attempts: { path: string; baseVersion: number; key: string | undefined }[] = []
  page.on('request', request => {
    const path = request.url().slice((service.url + '/api' + completed).length)
    if (request.url().startsWith(service.url + '/api' + completed + '/') &&
        request.method() === 'POST' && path.startsWith('/unarchive')) {
      attempts.push({ path, baseVersion: request.postDataJSON().baseVersion, key: request.headers()['idempotency-key'] })
    }
  })
  await page.route(service.url + '/api/settings/planning-space', async route => {
    const requestPid = route.request().headers()['x-planloom-service-pid']
    if (requestPid === String(originalPid)) {
      const response = await route.fetch({
        headers: { ...await route.request().allHeaders(), 'sec-fetch-site': 'same-origin' },
      })
      const body = await response.body()
      oldPlanning.resolve()
      await releaseOld.promise
      return route.fulfill({ status: response.status(), headers: response.headers(), body })
    }
    if (requestPid) {
      newPlanning.resolve()
      await releaseNew.promise
    }
    await route.continue()
  })
  try {
    await undo.click()
    await oldPlanning.promise
    await service.restartInitialized()
    await newPlanning.promise
    releaseOld.resolve()
    const status = page.getByRole('group', { name: '核实归档' })
      .getByText('写入未发送。请恢复连接后再保存。', { exact: true })
    await status.waitFor()
    const pending = await status.textContent()
    releaseNew.resolve()
    await toast(page).getByText(/当前已归档/).waitFor()
    await details(page).getByRole('button', { name: '取消归档', exact: true }).click()
    await toast(page).getByText('已取消归档「完成的方案」', { exact: true }).waitFor()
    const final = (await data('GET', completed)).goal
    expect(JSON.stringify({ pending, requests: attempts.map(({ path, baseVersion }) => [path, baseVersion]),
      keyless: attempts.every(attempt => !attempt.key),
      archived: Boolean(final.archivedAt), version: final.version }, null, 2) + '\n')
      .toMatchSnapshot('goal-archive-restart-preflight.json')
  } finally {
    releaseOld.resolve()
    releaseNew.resolve()
  }
})

test('撤销遇到更新版本时读回，保留另一端写入的归档状态', async ({ page, service, browser }) => {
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

  const other = await browser.newPage()
  try {
    await other.goto(service.url + completed)
    await details(other).getByRole('button', { name: '取消归档', exact: true }).click()
    await details(other).getByRole('button', { name: '归档', exact: true }).click()
    await toast(other).getByText('已归档「完成的方案」', { exact: true }).waitFor()
  } finally {
    await other.close()
  }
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
  await frames(page)
  const afterConflict = {
    disabled: await unarchive.isDisabled(),
    archived: await details(page).getByText('已归档', { exact: true }).textContent(),
    undo: await undo.count(),
    focus: await activeText(page),
    version: (await data('GET', completed)).goal.version,
  }

  await details(page).getByRole('button', { name: '重新读取', exact: true }).click({ timeout: 4_000 })
  const alert = toast(page).and(page.getByRole('alert'))
  await alert.getByText('撤销已失效', { exact: true }).waitFor()
  const expired = await alert.locator('.ui-toast-message').locator('strong, p').allTextContents()
  await frames(page)
  const recoveredFocus = await activeText(page)
  const directRequest = page.waitForResponse(response => response.url() === detailUrl + '/unarchive')
  await unarchive.click()
  const fresh = await directRequest
  const updated = await toast(page).getByText('已取消归档「完成的方案」', { exact: true }).textContent()
  await expect(JSON.stringify({ conflict: [conflict.status(), conflictMessage, rejectedBase, versionRejected],
    afterConflict, expired, recoveredFocus, fresh: [fresh.status(), fresh.request().postDataJSON().baseVersion],
    updated }, null, 2) + '\n').toMatchSnapshot('goal-archive-conflict.json')
})

test('业务读回发现另一渠道接续改动，只陈述当前归档状态', async ({ page, service }) => {
  const { completed, data } = await seedTerminalGoals(page, service)
  await page.goto(service.url + completed)
  await loseWriteResponse(page, completed + '/archive')
  let allowReceipt!: () => void
  const holdReceipt = new Promise<void>(resolve => { allowReceipt = resolve })
  await page.route('**/api' + completed, async route => {
    await holdReceipt
    await route.continue()
  }, { times: 1 })
  const reading = page.waitForRequest(request => request.url().endsWith('/api' + completed) && request.method() === 'GET')
  await details(page).getByRole('button', { name: '归档', exact: true }).click()
  await reading
  try {
    await data('POST', completed + '/unarchive', { baseVersion: 2 })
    await data('POST', completed + '/archive', { baseVersion: 3 })
  } finally {
    allowReceipt()
  }
  const feedback = await toast(page).getByText(/当前已归档，版本 4/).textContent({ timeout: 4_000 })
  const header = (await data('GET', completed)).goal
  await expect(JSON.stringify({ feedback, undo: await toast(page).getByRole('button', { name: '撤销', exact: true }).count(),
    available: await details(page).getByRole('button', { name: '取消归档', exact: true }).textContent(),
    version: header.version }, null, 2) + '\n').toMatchSnapshot('goal-archive-superseded.json')
})

for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }, { width: 390, height: 844 }]) {
  for (const input of ['键盘', '鼠标']) {
    test(`归档后立即返回筛选列表并撤销 · ${viewport.width} ${input}`, async ({ page, service }, info) => {
      const { createGoal, data } = await goalTestSession(page, service)
      await page.setViewportSize(viewport)
      await page.emulateMedia({ reducedMotion: input === '键盘' ? 'reduce' : 'no-preference' })
      for (let number = 1; number <= 23; number++) {
        const { goal: { goal: item } } = await createGoal({ name: `归档旅程 ${String(number).padStart(2, '0')}` })
        const path = '/goals/' + item.goalId + '/cancel'
        const preview = await data('POST', path + '/preview', { baseVersion: 0 })
        await data('POST', path, { baseVersion: 0, previewBasis: preview.previewBasis })
      }
      const region = page.getByRole('region', { name: '目标列表' })
      const goal = (name: string) => region.getByRole('link', { name, exact: true })
      const selected = goal('归档旅程 15')
      const next = goal('归档旅程 16')
      const focus = () => activeText(page)
      const scroll = () => page.evaluate(() => Math.round(window.scrollY))
      const activate = (target: ReturnType<typeof goal>) => input === '键盘' ? target.press('Enter') : target.click()
      await page.goto(service.url + '/goals?q=归档旅程&status=cancelled&sort=NAME')
      await selected.waitFor()
      if (input === '键盘') {
        for (let step = 0; step < 120 && (await focus()) !== '归档旅程 15'; step++) await page.keyboard.press('Tab')
      } else {
        const card = (await selected.boundingBox())!
        await page.mouse.wheel(0, Math.round(card.y - viewport.height / 2))
        await frames(page)
      }
      const openedBy = input === '键盘' ? await focus() : '归档旅程 15'
      const originalScroll = await scroll()
      if (input === '键盘') await page.keyboard.press('Enter')
      else await selected.click()
      const archive = details(page).getByRole('button', { name: '归档', exact: true })
      await archive.and(page.locator('button:not([aria-disabled=true])')).waitFor()
      await activate(archive)
      await details(page).getByText('已归档', { exact: true }).waitFor()
      const archivedFocus = await focus()
      await activate(page.getByRole('navigation', { name: '当前位置' }).getByRole('link'))
      await next.waitFor()
      await selected.waitFor({ state: 'detached' })
      await frames(page)
      const returned = { focus: await focus(), sameScroll: await scroll() === originalScroll,
        search: await page.locator('#goal-search').inputValue(), status: new URL(page.url()).searchParams.get('status'),
        sort: new URL(page.url()).searchParams.get('sort'), undo: await page.getByRole('button', { name: '撤销', exact: true }).count() }
      const undo = page.getByRole('button', { name: '撤销', exact: true })
      let restored: unknown = null
      if (returned.undo) {
        if (input === '键盘') {
          for (let step = 0; step < 120 && (await focus()) !== '撤销'; step++) await page.keyboard.press('Tab')
          await page.keyboard.press('Enter')
        } else await undo.click()
        await selected.waitFor()
        await frames(page)
        restored = { focus: await focus(), sameScroll: await scroll() === originalScroll,
          status: (await data('GET', (await selected.getAttribute('href'))!)).goal.status === 'CANCELLED' ? '已取消' : null }
      }
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      if (input === '键盘') {
        const path = info.outputPath(`归档返回 ${viewport.width}.png`)
        await page.screenshot({ path, animations: 'disabled' })
        await info.attach(`归档返回 ${viewport.width}`, { path, contentType: 'image/png' })
      }
      expect(JSON.stringify({ openedBy, nonzeroScroll: originalScroll > 0, archivedFocus, returned, restored, overflow }, null, 2) + '\n')
        .toMatchSnapshot('goal-archive-list-return.json')
    })
  }
}

test('业务读回失败后可重新读取，旧 HTTP 客户端仍可查匹配回执', async ({ page, service }) => {
  const { cancelled, completed, request, mcp, web, data } = await seedTerminalGoals(page, service)
  await page.goto(service.url + completed)
  const path = completed + '/archive'
  await page.route('**/api' + path, route => route.abort('failed'), { times: 1 })
  await page.route('**/api' + completed, route => route.fulfill({ status: 503, body: '暂时无法核实' }), { times: 1 })
  const opening = page.waitForRequest(request => request.url().endsWith(path) && request.method() === 'POST')
  await details(page).getByRole('button', { name: '归档', exact: true }).click()
  const original = await opening
  await details(page).getByText('读回失败。请恢复连接后重新读取。', { exact: true }).waitFor()
  await details(page).getByRole('button', { name: '重新读取', exact: true }).click()
  await toast(page).getByText(/当前未归档/).waitFor()
  const observation = { message: await toast(page).innerText(), version: (await data('GET', completed)).goal.version,
    keyless: !original.headers()['idempotency-key'] }
  const key = 'archive-legacy-client'
  await data('POST', path, { baseVersion: 1 }, web, key)
  const receipt = await request('POST', path + '/result', { baseVersion: 1 }, web, key)
  const badVersion = await request('POST', path + '/result', { baseVersion: 0 }, web, key)
  const badGoal = await request('POST', cancelled + '/archive/result', { baseVersion: 1 }, web, key)
  const wrongChannel = await request('POST', path + '/result', { baseVersion: 1 }, mcp, key)
  const final = (await data('GET', completed)).goal
  expect(JSON.stringify({ observation, receipt: [receipt.status, receipt.body.data.version],
    deniedReads: [badVersion, badGoal, wrongChannel].map(({ status, body }) => [status, body.code]),
    final: { version: final.version, archived: Boolean(final.archivedAt) } }, null, 2) + '\n')
    .toMatchSnapshot('goal-archive-unconfirmed.json')
})

test('两个目标的归档反馈各自绑定原动作，筛选为空后撤销落到列表标题', async ({ page, service }) => {
  const { completed, data } = await seedTerminalGoals(page, service)
  await data('POST', completed + '/archive', { baseVersion: 1 })
  const list = page.getByRole('region', { name: '目标列表' })
  const returnToList = () => page.getByRole('navigation', { name: '当前位置' }).getByRole('link').click()
  const row = (name: string) => list.getByRole('link', { name, exact: true })
  const feedback = (name: string) => page.getByRole('region', { name: '归档操作 · ' + name })
  await page.goto(service.url + '/goals?status=all&includeArchived=true&sort=NAME')
  await row('淘汰的方案').click()
  await details(page).getByRole('button', { name: '归档', exact: true }).click()
  await toast(page).getByText('已归档「淘汰的方案」', { exact: true }).waitFor()
  await returnToList()
  await row('完成的方案').click()
  await details(page).getByRole('button', { name: '取消归档', exact: true }).click()
  await toast(page).getByText('已取消归档「完成的方案」', { exact: true }).waitFor()
  await returnToList()
  const notices = await toast(page).locator('strong').allTextContents()
  const archived = feedback('淘汰的方案')
  const unarchived = feedback('完成的方案')
  await archived.getByRole('button', { name: '撤销', exact: true }).click()
  const firstUndo = await archived.getByText('已撤销归档「淘汰的方案」', { exact: true }).textContent()
  await page.getByRole('button', { name: '筛选目标', exact: true }).click()
  await page.getByRole('checkbox', { name: '包含已归档' }).uncheck()
  await page.getByRole('button', { name: '应用筛选' }).click()
  await page.waitForURL(url => !url.searchParams.has('includeArchived'))
  await page.getByRole('searchbox', { name: '搜索名称' }).fill('完成的方案')
  await row('淘汰的方案').waitFor({ state: 'detached' })
  await unarchived.getByRole('button', { name: '撤销', exact: true }).click()
  await row('完成的方案').waitFor({ state: 'detached' })
  await frames(page)
  const empty = await list.getByRole('heading', { name: '没有匹配的目标' }).textContent()
  const focus = await activeText(page)
  expect(JSON.stringify({ notices, firstUndo, secondUndo: await unarchived.locator('strong').textContent(), empty, focus }, null, 2) + '\n')
    .toMatchSnapshot('goal-archive-separate-actions.json')
})
