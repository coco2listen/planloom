import { expect } from '@playwright/test'
import { prepareWorkspace, test } from './isolated-server'
import { sidebarWheel } from './sidebar-wheel'

test('Web 新建独立任务，组合筛选后返回任务列表恢复视图', async ({ page, request, service }) => {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const seeded = await request.post(service.url + '/api/goals', {
    headers: { ...mcp, 'Idempotency-Key': 'prepare-task-list' },
    data: { name: '演练用目标', tasks: Array.from({ length: 24 }, (_, index) => ({
      clientRef: 'task-' + index, name: '演练归档资料 ' + String(index).padStart(2, '0'),
      priority: 'HIGH', dueDate: '2026-11-21',
    })) },
  })
  if (!seeded.ok()) throw new Error('准备列表失败，HTTP ' + seeded.status())
  await page.goto(service.url + '/tasks')
  await page.getByRole('button', { name: '新建独立任务' }).click()
  const dialog = page.getByRole('dialog', { name: '新建独立任务' })
  await dialog.getByRole('textbox', { name: '名称（必填）' }).fill('演练资料备份')
  await dialog.getByLabel('优先级').selectOption('HIGH')
  await dialog.getByLabel('期限', { exact: true }).fill('2026-11-24')
  await dialog.getByLabel('预计耗时（分钟）').fill('30')
  await dialog.getByRole('button', { name: '新建', exact: true }).click()
  await dialog.waitFor({ state: 'hidden' })
  await page.getByRole('link', { name: /演练资料备份/ }).waitFor()
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.getByRole('searchbox', { name: '搜索名称' }).fill('演练')
  await page.getByRole('button', { name: '优先级', exact: true }).click()
  await page.getByRole('menuitemcheckbox', { name: '高', exact: true }).click()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '开始情况', exact: true }).click()
  await page.getByRole('menuitemradio', { name: '未开始', exact: true }).click()
  const target = page.getByRole('link', { name: /演练资料备份/ })
  await target.scrollIntoViewIfNeeded()
  const before = await page.evaluate(() => ({ search: location.search, scroll: window.scrollY }))
  await target.click()
  await page.waitForURL(/\/tasks\/\d+$/)
  await page.getByRole('heading', { name: '演练资料备份', exact: true }).waitFor()
  await page.getByRole('navigation', { name: '当前位置' }).getByRole('link', { name: '任务' }).click()
  await page.locator('.task-row[data-selected="true"]').waitFor()
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  const returned = await page.evaluate(view => ({
    sameSearch: location.search === view.search,
    sameScroll: window.scrollY === view.scroll,
    didScroll: window.scrollY > 0,
    selected: document.querySelector('.task-row[data-selected="true"] strong')?.textContent,
    focused: document.activeElement?.matches('.task-row[data-selected="true"]'),
  }), before)
  const overflow: Record<string, number> = {}
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(viewport)
    overflow[viewport.width] = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  }
  expect(JSON.stringify({ returned, overflow }, null, 2) + '\n').toMatchSnapshot('tasks-browser.json')
})

test('新建任务的查看入口随最终筛选结果更新，并回到原筛选', async ({ page, service }) => {
  await prepareWorkspace(page, service.url)
  await page.setViewportSize({ width: 390, height: 740 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(service.url + '/tasks')
  const firstEmpty = await page.getByText('还没有任务', { exact: true }).textContent()
  const search = page.getByRole('searchbox', { name: '搜索名称' })
  await search.fill('原筛选')
  await page.getByRole('button', { name: '新建独立任务' }).click()
  const dialog = page.getByRole('dialog', { name: '新建独立任务' })
  const name = dialog.getByLabel('名称（必填）')
  const create = dialog.getByRole('button', { name: '新建', exact: true })
  await name.fill(' ')
  await create.click()
  const validation = { message: await dialog.getByRole('alert').textContent(), name: await name.inputValue() }
  await name.fill('快速筛选新任务')
  await create.click()
  const toast = page.locator('.task-toast')
  const view = toast.getByRole('link', { name: '查看', exact: true })
  await view.waitFor()
  const hidden = await toast.getByRole('status').textContent()
  const filter = async (value: string) => {
    const read = page.waitForResponse(response => {
      const url = new URL(response.url())
      return response.ok() && url.pathname === '/api/tasks' && url.searchParams.get('q') === value
    })
    await search.fill(value)
    await read
  }
  await search.fill('快速')
  await filter('新任务')
  const row = page.getByRole('link', { name: /快速筛选新任务/ })
  await row.waitFor()
  const visible = { status: await toast.getByRole('status').textContent(), actions: await view.count(),
    focus: await search.evaluate(node => node === document.activeElement) }
  await filter('仍不匹配')
  await view.waitFor()
  await view.click()
  const destination = await page.getByRole('heading', { name: '快速筛选新任务', exact: true }).textContent()
  await page.getByRole('navigation', { name: '当前位置' }).getByRole('link', { name: '任务' }).click()
  await page.getByText('没有符合搜索与筛选条件的任务', { exact: true }).waitFor()
  const returned = { search: await search.inputValue(), focus: await page.getByRole('heading', { name: '任务', exact: true })
    .evaluate(node => node === document.activeElement) }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(JSON.stringify({ firstEmpty, validation, hidden, visible, destination, returned, overflow }, null, 2) + '\n')
    .toMatchSnapshot('task-created-view-context.json')
})

test('已筛选任务在详情或列表中被取消后，键盘焦点移到相邻任务', async ({ page, request, service }) => {
  await prepareWorkspace(page, service.url)
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const name = (number: number) => '游标 ' + String(number).padStart(2, '0')
  const created = await request.post(service.url + '/api/goals', {
    headers: { ...mcp, 'Idempotency-Key': 'prepare-task-list-cursor' },
    data: { name: '演练列表定位', tasks: Array.from({ length: 36 }, (_, index) => ({
      clientRef: 'task-' + index, name: name(index), priority: 'HIGH',
    })) },
  })
  if (!created.ok()) throw new Error(await created.text())
  const { idMappings }: { idMappings: { clientRef: string; id: string }[] } = (await created.json()).data
  const cancel = async (number: number) => {
    const id = idMappings.find(mapping => mapping.clientRef === 'task-' + number)?.id
    const response = await request.post(service.url + '/api/tasks/' + id + '/cancel', {
      headers: { ...mcp, 'Idempotency-Key': 'external-cancel-' + number }, data: { baseVersion: 0 },
    })
    if (!response.ok()) throw new Error(await response.text())
  }
  const location = service.url + '/tasks?status=TODO&priority=HIGH&sort=NAME'
  const row = (number: number) => page.getByRole('link', { name: new RegExp(name(number)) })
  const nextPaint = () => page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  const observe = () => page.evaluate(() => ({
    focus: document.activeElement?.matches('.task-row-link')
      ? document.activeElement.querySelector('strong')?.textContent : document.activeElement?.tagName,
    scrolled: window.scrollY > 0,
    focusVisible: document.activeElement?.matches('.task-row-link') && document.activeElement.getBoundingClientRect().top >= 0
      && document.activeElement.getBoundingClientRect().bottom <= window.innerHeight,
  }))
  await page.goto(location)
  await row(18).scrollIntoViewIfNeeded()
  await row(18).focus()
  await page.keyboard.press('Enter')
  await page.getByRole('heading', { name: name(18), exact: true }).waitFor()
  await cancel(18)
  await page.getByRole('navigation', { name: '当前位置' }).getByRole('link', { name: '任务' }).click()
  await page.getByRole('status').getByText('共 35 项', { exact: true }).waitFor()
  await nextPaint()
  const returned = { ...await observe(), retainedSearch: new URL(page.url()).search === new URL(location).search }

  await row(19).focus()
  await cancel(19)
  await page.getByRole('status').getByText('共 34 项', { exact: true }).waitFor()
  await nextPaint()
  const refreshed = await observe()
  expect(JSON.stringify({ returned, refreshed }, null, 2) + '\n').toMatchSnapshot('task-list-missing-anchor.json')
})

test('子任务编辑在断线和换进程后保留输入，明确放弃才清掉草稿', async ({ page, request, service }, info) => {
  await prepareWorkspace(page, service.url)
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const created = await request.post(service.url + '/api/goals', {
    headers: { ...mcp, 'Idempotency-Key': 'prepare-task-restart' },
    data: { name: '练习保稿', tasks: [
      { clientRef: 'root', name: '父任务' },
      { clientRef: 'child', parentRef: 'root', name: '子任务', materials: '原资料', steps: '原步骤' },
    ] },
  })
  if (!created.ok()) throw new Error(await created.text())
  await page.goto(service.url + '/tasks')
  await page.getByRole('link', { name: /父任务/ }).first().click()
  await page.getByRole('link', { name: /子任务/ }).first().click()
  await page.getByRole('heading', { name: '子任务', exact: true, level: 1 }).waitFor()
  const api = service.url + '/api' + new URL(page.url()).pathname
  const writes: unknown[] = []
  page.on('request', outgoing => {
    if (outgoing.url() === api + '/details' && outgoing.method() === 'PATCH') writes.push(outgoing.postDataJSON())
  })

  const editor = page.getByRole('dialog', { name: '编辑执行详情' })
  const edit = page.getByRole('button', { name: /^编辑执行详情/ })
  const materials = editor.getByLabel('资料与出处')
  const save = editor.getByRole('button', { name: '保存', exact: true })
  const fieldState = async () => ({
    materials: await materials.inputValue(), steps: await editor.getByLabel('步骤').inputValue(),
    focus: await materials.evaluate((input: HTMLTextAreaElement) => ({ active: input === document.activeElement,
      selection: [input.selectionStart, input.selectionEnd] })),
  })
  const network = page.locator('.connection')
  await edit.click()
  await materials.fill('应保留的输入')
  await materials.press('Shift+ArrowLeft')
  await materials.press('Shift+ArrowLeft')
  await page.context().setOffline(true)
  await network.filter({ hasText: '服务不可用' }).waitFor({ timeout: 24000 })
  const offline = { ...await fieldState(), saveDisabled: await save.isDisabled() }
  const external = await request.patch(api, {
    headers: { ...mcp, 'Idempotency-Key': 'change-clean-steps' }, data: { baseVersion: 0, steps: '新的步骤' },
  })
  if (!external.ok()) throw new Error(await external.text())
  const recoveredRead = page.waitForResponse(response => response.url() === api && response.ok())
  await page.context().setOffline(false)
  await network.filter({ hasText: '已连接' }).waitFor({ timeout: 24000 })
  await recoveredRead
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  const recovered = await fieldState()
  const originalDialog = await editor.elementHandle()

  const oldPid = (await service.health()).pid
  await service.stopProcess()
  await network.filter({ hasText: '服务不可用' }).waitFor({ timeout: 24000 })
  const detailRead = page.waitForResponse(response => response.url() === api && response.ok())
  await service.restartInitialized()
  await detailRead
  await editor.waitFor({ timeout: 2500 }).catch(() => undefined)
  const restarted = { differentPid: (await service.health()).pid !== oldPid,
    fields: await editor.isVisible() ? await fieldState() : null }
  await info.attach('编辑浮层的进程恢复轨迹', { body: JSON.stringify({
    originalDialogStillMounted: await originalDialog.evaluate(node => node.isConnected), recovered, restarted,
  }, null, 2), contentType: 'application/json' })
  let discard = null
  if (await editor.isVisible()) {
    await editor.getByRole('button', { name: '关闭', exact: true }).click()
    const confirmation = page.getByRole('alertdialog', { name: '放弃未保存的修改？' })
    if (await confirmation.isVisible()) {
      await confirmation.getByRole('button', { name: '继续编辑' }).click()
      const retained = await materials.inputValue()
      await editor.getByRole('button', { name: '关闭', exact: true }).click()
      await confirmation.getByRole('button', { name: '放弃修改' }).click()
      await editor.waitFor({ state: 'hidden' })
      const focused = await edit.evaluate(async node => {
        await new Promise(requestAnimationFrame)
        await new Promise(requestAnimationFrame)
        return document.activeElement === node
      })
      await edit.click()
      discard = { retained, focused, materials: await materials.inputValue(), steps: await editor.getByLabel('步骤').inputValue() }
    }
  }
  if (!await editor.isVisible()) await edit.click()
  await materials.fill('最终资料')
  await save.click()
  await editor.waitFor({ state: 'hidden' })
  const result = await request.get(api, { headers: { Authorization: 'Bearer ' + await service.mcpToken() } })
  if (!result.ok()) throw new Error(await result.text())
  const { task: { materials: savedMaterials, steps } } = (await result.json()).data
  expect(JSON.stringify({ offline, recovered, restarted, discard, writes, savedMaterials, steps }, null, 2) + '\n')
    .toMatchSnapshot('task-edit-reconnect.json')
})

test('任务详情编辑保留未保存内容、返回焦点并显示不可用操作的原因', async ({ page, request, service }) => {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const seeded = await request.post(service.url + '/api/goals', {
    headers: { ...mcp, 'Idempotency-Key': 'prepare-detail-flow' },
    data: {
      name: '详情交互目标',
      tasks: [
        { clientRef: 'root', name: '阅读技术文档', completionCriteria: '阅读并验收', executionScope: '第一章',
          materials: '原始资料', steps: '阅读并整理', attribution: {},
          description: '用于验证长侧栏和工作区边界的任务说明。\n'.repeat(42) },
        ...Array.from({ length: 40 }, (_, index) => ({
          clientRef: 'child-' + index, name: '阅读工作 ' + index, parentRef: 'root',
        })),
      ],
    },
  })
  if (!seeded.ok()) throw new Error('准备详情失败，HTTP ' + seeded.status())
  await page.goto(service.url + '/tasks')
  await page.getByRole('link', { name: /阅读技术文档/, exact: false }).first().click()
  await page.getByRole('heading', { name: '阅读技术文档' }).waitFor()
  const edit = page.getByRole('button', { name: /^编辑执行详情/ })
  const dialog = page.getByRole('dialog', { name: '编辑执行详情' })
  await edit.click()
  await dialog.getByLabel('资料与出处').fill('带回的草稿')
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  const focusAfterEscape = await edit.evaluate(node => document.activeElement === node)
  await page.getByText('任务属性与编辑', { exact: true }).click()
  await page.getByRole('button', { name: /^编辑任务属性/ }).click()
  await page.keyboard.press('Escape')
  await edit.click()
  const draftAfterSwitch = await dialog.getByLabel('资料与出处').inputValue()
  const dirtyLabel = await dialog.getByText('有未保存的修改').textContent()
  await dialog.getByLabel(/^范围/).fill('保留我的范围')
  await dialog.getByLabel(/^步骤/).fill('非冲突步骤')
  const external = await request.patch(service.url + '/api' + new URL(page.url()).pathname, {
    headers: { ...mcp, 'Idempotency-Key': 'edit-same-task-fields' },
    data: { baseVersion: 0, materials: '其他渠道资料', executionScope: '其他渠道范围' },
  })
  if (!external.ok()) throw new Error('准备并发修改失败，HTTP ' + external.status())
  await dialog.getByRole('button', { name: '保存', exact: true }).click()
  const conflicts = dialog.getByRole('status').filter({ hasText: '已被其他渠道修改' })
  await conflicts.first().waitFor({ timeout: 3000 })
  const conflicted = {
    drafts: [await dialog.getByLabel('资料与出处').inputValue(), await dialog.getByLabel(/^范围/).inputValue()],
    saveDisabled: await dialog.getByRole('button', { name: '保存', exact: true }).isDisabled(),
  }
  await dialog.getByRole('button', { name: '保留我的值：带回的草稿' }).click()
  await dialog.getByRole('button', { name: '保留当前值：其他渠道范围' }).click()
  await dialog.getByRole('button', { name: '保存', exact: true }).click()
  await dialog.waitFor({ state: 'hidden' })
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  const focusAfterSave = await edit.evaluate(node => document.activeElement === node)
  await page.getByText('资料与执行步骤', { exact: true }).click()
  const savedValue = await page.getByText('带回的草稿', { exact: true }).textContent()
  await page.getByRole('button', { name: '更多操作' }).click()
  await page.getByRole('button', { name: '永久删除' }).click()
  const deletion = page.getByRole('dialog', { name: /^不能永久删除任务/ })
  await deletion.getByRole('button', { name: '知道了' }).waitFor()
  const blockedAction = await deletion.getByRole('button', { name: '永久删除' }).count()
  const blockedReason = await deletion.getByRole('heading').allTextContents()
  await deletion.getByRole('button', { name: '知道了' }).click()

  const viewports = []
  const attributes = page.getByText('任务属性与编辑', { exact: true })
  const selector = '.task-detail-sidebar'
  await attributes.click()
  for (const size of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(size)
    await sidebarWheel(page, selector, 'up')
    const collapsed = await sidebarWheel(page, selector, 'down')
    await sidebarWheel(page, selector, 'up')
    await sidebarWheel(page, selector, 'down', 3)
    await attributes.click()
    const down = await sidebarWheel(page, selector, 'down')
    const reverse = await sidebarWheel(page, selector, 'up', 2)
    const forward = await sidebarWheel(page, selector, 'down', 1)
    const up = await sidebarWheel(page, selector, 'up')
    viewports.push({ size, collapsed, down, reverse, forward, up })
    await attributes.click()
  }
  const readBack = await request.get(service.url + '/api' + new URL(page.url()).pathname, { headers: mcp })
  if (!readBack.ok()) throw new Error('回读任务失败，HTTP ' + readBack.status())
  const { materials, executionScope, steps } = (await readBack.json()).data.task
  expect(JSON.stringify({ conflicted, materials, executionScope, steps }, null, 2) + '\n').toMatchSnapshot('task-detail-conflict.json')
  const evidence = { focusAfterEscape, draftAfterSwitch, dirtyLabel, focusAfterSave, savedValue, blockedAction, blockedReason, viewports }
  expect(JSON.stringify(evidence, null, 2) + '\n').toMatchSnapshot('task-detail-browser.json')
})
