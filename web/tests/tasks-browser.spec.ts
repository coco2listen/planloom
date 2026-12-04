import { expect } from '@playwright/test'
import { prepareWorkspace, test } from './isolated-server'
import { sidebarWheel } from './sidebar-wheel'
import { goalTestSession } from './goal-detail-fixture'

test('任务比较表按目标身份区分同名目标，跨目标任务只出现一次', async ({ page, service }) => {
  const { createGoal, createTask, data } = await goalTestSession(page, service)
  const first = (await createGoal({ name: '同名目标' })).goal.goal.goalId
  const second = (await createGoal({ name: '同名目标' })).goal.goal.goalId
  await createTask({ name: '任务甲', dueDate: '2026-11-20', attributions: [{ goalId: first }] })
  const { items: tags } = await data('GET', '/activity-tags?category=TASK')
  const activityTagId = tags.find((tag: { builtinCode: string }) => tag.builtinCode === 'STUDY').activityTagId
  await createTask({ name: '任务乙', dueDate: '2026-11-21', activityTagId, attributions: [{ goalId: second }] })
  await createTask({ name: '共享任务', dueDate: '2026-11-22', attributions: [{ goalId: second }, { goalId: first }] })
  await page.goto(service.url + '/tasks')
  await page.getByText('共 3 项', { exact: true }).waitFor()
  const table = page.getByRole('table', { name: '按目标分组的任务比较表' })
  const observeEntry = async () => {
    await table.waitFor()
    return { route: new URL(page.url()).pathname, shell: await page.getByRole('navigation', { name: '主导航' }).isVisible(),
      heading: await page.getByRole('heading', { level: 1 }).textContent(), newTask: await page.getByRole('button', { name: '新建任务' }).isEnabled() }
  }
  const entries = [await observeEntry()]
  await page.reload()
  entries.push(await observeEntry())
  const mainNav = page.getByRole('navigation', { name: '主导航' })
  await mainNav.getByRole('link', { name: '目标', exact: true }).click()
  await page.getByRole('heading', { name: '目标', exact: true }).waitFor()
  await mainNav.getByRole('link', { name: '任务', exact: true }).click()
  entries.push(await observeEntry())
  const groupHeaders = table.locator('th[scope="rowgroup"]')
  const groups = await groupHeaders.allTextContents()
  const shared = groupHeaders.filter({ hasText: '同名目标（目标 1）、同名目标（目标 2）' })
  const destinations = []
  const goalIds = [first, second]
  for (const [index, open] of ['click', 'press'].entries()) {
    const link = shared.getByRole('link', { name: `同名目标（目标 ${index + 1}）`, exact: true })
    if (open === 'click') await link.click()
    else await link.press('Enter')
    const heading = await page.getByRole('heading', { name: '同名目标', exact: true }).textContent()
    const goalId = new URL(page.url()).pathname.split('/').at(-1)
    destinations.push({ goal: goalIds.findIndex(id => id === goalId) + 1, heading })
    await page.goBack()
    await shared.waitFor()
  }
  const filtered = []
  for (const label of ['同名目标（目标 1）', '同名目标（目标 2）']) {
    await page.getByRole('button', { name: '筛选', exact: true }).click()
    const filter = page.getByRole('dialog', { name: '筛选任务' })
    await filter.getByRole('combobox', { name: '目标', exact: true }).selectOption({ label })
    await filter.getByRole('button', { name: '应用', exact: true }).click()
    const unique = label.endsWith('1）') ? '任务甲' : '任务乙'
    await table.getByRole('link', { name: unique, exact: true }).waitFor()
    await table.getByRole('link', { name: unique === '任务甲' ? '任务乙' : '任务甲', exact: true }).waitFor({ state: 'hidden' })
    filtered.push(await table.locator('.task-link').allTextContents())
  }
  const currentFilters = page.getByRole('dialog', { name: '筛选任务' })
  const openFilters = () => page.getByRole('button', { name: '筛选', exact: true }).click()
  const choose = (name: string, label: string) => currentFilters.getByRole('combobox', { name, exact: true }).selectOption({ label })
  const applyFilters = () => currentFilters.getByRole('button', { name: '应用', exact: true }).click()
  await openFilters()
  await choose('目标', '不限')
  await choose('类型', '未设置')
  await applyFilters()
  await table.getByRole('link', { name: '任务甲' }).waitFor()
  const untagged = await table.locator('.task-link').allTextContents()
  await openFilters()
  await choose('类型', '不限')
  await currentFilters.getByRole('radio', { name: '自定义区间', exact: true }).check()
  await currentFilters.getByLabel('开始日期', { exact: true }).fill('2026-11-21')
  await applyFilters()
  await table.getByRole('link', { name: '任务乙' }).waitFor()
  await table.getByRole('link', { name: '任务甲' }).waitFor({ state: 'hidden' })
  const openEndedRange = await table.locator('.task-link').allTextContents()
  expect(JSON.stringify({ entries, groups, destinations, filtered, untagged, openEndedRange }, null, 2) + '\n').toMatchSnapshot('task-table-goal-groups.json')
})

test('Web 新建任务，组合筛选后返回任务列表恢复视图', async ({ page, request, service }) => {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const seeded = await request.post(service.url + '/api/goals', {
    headers: { ...mcp, 'Idempotency-Key': 'prepare-task-list' },
    data: { name: '演练用目标', tasks: Array.from({ length: 24 }, (_, index) => ({
      clientRef: 'task-' + index, name: '演练归档资料 ' + String(index).padStart(2, '0'),
      priority: 'HIGH', dueDate: '2026-11-21', attribution: {},
    })) },
  })
  if (!seeded.ok()) throw new Error('准备列表失败，HTTP ' + seeded.status())
  const extra = await request.post(service.url + '/api/goals', {
    headers: { ...mcp, 'Idempotency-Key': 'prepare-second-task-goal' }, data: { name: '资料管理' },
  })
  if (!extra.ok()) throw new Error('准备第二个目标失败，HTTP ' + extra.status())
  await page.goto(service.url + '/tasks')
  await page.getByRole('button', { name: '新建任务' }).click()
  const dialog = page.getByRole('dialog', { name: '新建任务' })
  await dialog.getByRole('textbox', { name: '名称（必填）' }).fill('演练资料备份')
  await dialog.getByLabel('优先级').selectOption('HIGH')
  await dialog.getByLabel('期限', { exact: true }).fill('2026-11-24')
  await dialog.getByLabel('预计耗时（分钟）').fill('30')
  const submit = dialog.getByRole('button', { name: '新建', exact: true })
  await submit.click()
  const missingGoal = await dialog.getByRole('alert').textContent()
  for (const name of ['演练用目标', '资料管理']) {
    await dialog.getByRole('checkbox', { name, exact: true }).check()
  }
  await submit.click()
  await dialog.waitFor({ state: 'hidden' })
  await page.getByRole('link', { name: '演练资料备份', exact: true }).waitFor()
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.getByRole('searchbox', { name: '搜索名称' }).fill('演练')
  await page.getByRole('button', { name: '筛选', exact: true }).click()
  const filters = page.getByRole('dialog', { name: '筛选任务' })
  await filters.getByRole('radio', { name: '高', exact: true }).check()
  await filters.getByRole('radio', { name: '未开始', exact: true }).check()
  await filters.getByRole('button', { name: '应用', exact: true }).click()
  const target = page.locator('.task-link').filter({ hasText: /^演练资料备份$/ })
  await target.scrollIntoViewIfNeeded()
  const before = await page.evaluate(() => ({ search: location.search, scroll: window.scrollY }))
  await page.getByRole('row').filter({ has: target }).locator('time[datetime="2026-11-24"]').click()
  await page.waitForURL(/\/tasks\/\d+\?from=task-table$/, { timeout: 5_000 })
  await page.getByRole('heading', { name: '演练资料备份', exact: true }).waitFor()
  await page.getByRole('navigation', { name: '当前位置' }).getByRole('link', { name: '任务' }).click()
  await target.and(page.locator(':focus')).waitFor()
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  const returned = await page.evaluate(view => ({
    sameSearch: location.search === view.search,
    sameScroll: window.scrollY === view.scroll,
    didScroll: window.scrollY > 0,
    selected: document.querySelector('.task-link:focus')?.textContent,
    focused: document.activeElement?.matches('.task-link'),
  }), before)
  const goals = (await page.locator('tbody').filter({ has: target })
    .locator('th[scope="rowgroup"] a').allTextContents()).sort()
  const overflow: Record<string, number> = {}
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(viewport)
    overflow[viewport.width] = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  }
  expect(JSON.stringify({ missingGoal, goals, returned, overflow }, null, 2) + '\n').toMatchSnapshot('tasks-browser.json')
})

test('新建任务的查看入口随最终筛选结果更新，并回到原筛选', async ({ page, service }, info) => {
  const { createGoal, data, mcp } = await goalTestSession(page, service)
  await createGoal({ name: '筛选测试目标' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.clock.install()
  await page.goto(service.url + '/tasks?q=原筛选')
  const firstEmpty = await page.getByText('还没有任务', { exact: true }).textContent()
  const search = page.getByRole('searchbox', { name: '搜索名称' })
  await page.getByRole('button', { name: '新建任务' }).click()
  const dialog = page.getByRole('dialog', { name: '新建任务' })
  const name = dialog.getByLabel('名称（必填）')
  const create = dialog.getByRole('button', { name: '新建', exact: true })
  await name.fill(' ')
  await create.click()
  const validation = { message: await dialog.getByRole('alert').textContent(), name: await name.inputValue() }
  await name.fill('快速筛选新任务')
  const scope = '只整理项目报告。开工前核对文件清单。'
  await dialog.getByLabel('工作范围与开工条件').fill(scope, { timeout: 5000 })
  await dialog.getByRole('checkbox', { name: '筛选测试目标' }).check()
  const dialogOverflow = await dialog.evaluate(node => node.scrollWidth - node.clientWidth)
  await dialog.screenshot({ path: info.outputPath('new-task-390.png') })
  await create.click()
  const toast = page.locator('.task-toast:not([hidden])')
  const view = toast.getByRole('link', { name: '查看', exact: true })
  await view.waitFor()
  await page.clock.fastForward(4500)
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
  const row = page.getByRole('link', { name: '快速筛选新任务', exact: true })
  await row.waitFor()
  const visible = { status: await page.getByRole('status').filter({ hasText: /^已新建任务$/ }).textContent(), actions: await view.count(),
    highlighted: await row.evaluate(node => node.closest('tr')?.getAttribute('data-highlighted')),
    focus: await search.evaluate(node => node === document.activeElement) }
  await filter('仍不匹配')
  await view.waitFor()
  await view.click()
  const destination = await page.getByRole('heading', { name: '快速筛选新任务', exact: true }).textContent()
  const scopeReadBack = await page.getByText(scope, { exact: true }).textContent()
  const { task } = await data('GET', new URL(page.url()).pathname, undefined, mcp)
  await page.getByRole('navigation', { name: '当前位置' }).getByRole('link', { name: '任务' }).click()
  const reset = page.getByRole('button', { name: '清除搜索与筛选' })
  await reset.and(page.locator(':focus')).waitFor()
  const returned = { search: await search.inputValue(), focus: await reset.evaluate(node => node === document.activeElement) }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(JSON.stringify({ firstEmpty, validation, dialogOverflow, hidden, visible, destination, scopeReadBack,
    task: [task.executionScope, task.estimatedMinutes, task.status], returned, overflow }, null, 2) + '\n')
    .toMatchSnapshot('task-created-view-context.json')
})

test('已筛选任务在详情或列表中被取消后，键盘焦点移到相邻任务', async ({ page, request, service }) => {
  await prepareWorkspace(page, service.url)
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const name = (number: number) => '游标 ' + String(number).padStart(2, '0')
  const created = await request.post(service.url + '/api/goals', {
    headers: { ...mcp, 'Idempotency-Key': 'prepare-task-list-cursor' },
    data: { name: '演练列表定位', tasks: Array.from({ length: 36 }, (_, index) => ({
      clientRef: 'task-' + index, name: name(index), priority: 'HIGH', attribution: {},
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
  const row = (number: number) => page.getByRole('link', { name: name(number), exact: true })
  const nextPaint = () => page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  const observe = () => page.evaluate(() => ({
    focus: document.activeElement?.matches('.task-link')
      ? document.activeElement.textContent : document.activeElement?.tagName,
    scrolled: window.scrollY > 0,
    focusVisible: document.activeElement?.matches('.task-link') && document.activeElement.getBoundingClientRect().top >= 0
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
      { clientRef: 'root', name: '父任务', attribution: {} },
      { clientRef: 'child', parentRef: 'root', name: '子任务', materials: '原资料', steps: '原步骤' },
    ] },
  })
  if (!created.ok()) throw new Error(await created.text())
  await page.goto(service.url + '/tasks')
  await page.getByRole('link', { name: '父任务', exact: true }).click()
  await page.getByRole('link', { name: /子任务/ }).first().click()
  await page.getByRole('heading', { name: '子任务', exact: true, level: 1 }).waitFor()
  const api = service.url + '/api' + new URL(page.url()).pathname
  const writes: unknown[] = []
  page.on('request', outgoing => {
    if (outgoing.url() === api + '/details' && outgoing.method() === 'PATCH') writes.push(outgoing.postDataJSON())
  })

  const editor = page.getByRole('dialog', { name: '编辑执行详情' })
  const edit = page.getByRole('button', { name: /^编辑执行详情/ })
  const openEditor = async () => {
    await edit.click()
    const summary = editor.locator('summary').filter({ hasText: '资料与步骤' })
    if (!await summary.evaluate(node => (node.parentElement as HTMLDetailsElement).open)) await summary.click()
  }
  const materials = editor.getByLabel('资料与出处')
  const save = editor.getByRole('button', { name: '保存', exact: true })
  const fieldState = async () => ({
    materials: await materials.inputValue(), steps: await editor.getByLabel('步骤').inputValue(),
    focus: await materials.evaluate((input: HTMLTextAreaElement) => ({ active: input === document.activeElement,
      selection: [input.selectionStart, input.selectionEnd] })),
  })
  const network = page.locator('.connection')
  await openEditor()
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
      await openEditor()
      discard = { retained, focused, materials: await materials.inputValue(), steps: await editor.getByLabel('步骤').inputValue() }
    }
  }
  if (!await editor.isVisible()) await openEditor()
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
  await page.getByRole('link', { name: '阅读技术文档', exact: true }).click()
  await page.getByRole('heading', { name: '阅读技术文档' }).waitFor()
  const edit = page.getByRole('button', { name: /^编辑执行详情/ })
  const dialog = page.getByRole('dialog', { name: '编辑执行详情' })
  await edit.click()
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  const focusAfterEscape = await edit.evaluate(node => document.activeElement === node)
  await page.locator('summary[aria-label="更多任务信息"]').click()
  const attributes = page.locator('.task-attributes-panel > summary')
  await attributes.click()
  const editAttributes = page.getByRole('button', { name: /^编辑任务属性/ })
  await editAttributes.click()
  const attributeDialog = page.getByRole('dialog', { name: '编辑任务属性' })
  await attributeDialog.waitFor()
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  await page.mouse.click(10, 10)
  await attributeDialog.waitFor({ state: 'hidden' })
  await editAttributes.and(page.locator(':focus')).waitFor()
  const attributeFocusAfterOutside = await editAttributes.evaluate(node => document.activeElement === node)
  await edit.click()
  await dialog.locator('summary').filter({ hasText: '资料与步骤' }).click()
  const materialsInput = dialog.getByLabel('资料与出处')
  await materialsInput.fill('带回的草稿')
  await page.keyboard.press('Escape')
  const leave = page.getByRole('alertdialog', { name: '放弃未保存的修改？' })
  await leave.getByRole('button', { name: '继续编辑' }).click()
  const draftAfterContinuing = await materialsInput.inputValue()
  await dialog.getByLabel(/^步骤/).fill('非冲突步骤')
  const external = await request.patch(service.url + '/api' + new URL(page.url()).pathname, {
    headers: { ...mcp, 'Idempotency-Key': 'edit-same-task-fields' },
    data: { baseVersion: 0, materials: '其他渠道资料', executionScope: '其他渠道范围' },
  })
  if (!external.ok()) throw new Error('准备并发修改失败，HTTP ' + external.status())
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
  expect(JSON.stringify({ materials, executionScope, steps }, null, 2) + '\n').toMatchSnapshot('task-detail-field-save.json')
  const evidence = { focusAfterEscape, attributeFocusAfterOutside, draftAfterContinuing,
    focusAfterSave, savedValue, blockedAction, blockedReason, viewports }
  expect(JSON.stringify(evidence, null, 2) + '\n').toMatchSnapshot('task-detail-browser.json')
})

test('新建根任务丢响应后核对同名与归属，保留输入并停止原提交', async ({ page, service }) => {
  const { createGoal, data, mcp } = await goalTestSession(page, service)
  const { goal: { goal } } = await createGoal({ name: '需求文档交付' })
  let posted = 0
  let keyless = false
  await page.route(service.url + '/api/tasks/root', async route => {
    posted++
    keyless = !route.request().headers()['idempotency-key']
    const response = await route.fetch()
    if (!response.ok()) throw new Error(await response.text())
    await route.abort('connectionreset')
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(service.url + '/tasks')
  await page.getByRole('button', { name: '新建任务', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '新建任务' })
  const name = dialog.getByRole('textbox', { name: '名称（必填）' })
  await name.fill('完成接口清单')
  const goalOption = dialog.getByRole('checkbox', { name: '需求文档交付', exact: true })
  await goalOption.check()
  const scope = dialog.getByRole('textbox', { name: '工作范围与开工条件' })
  await scope.fill('核对全部接口')
  await dialog.getByRole('button', { name: '新建', exact: true }).click()
  const observation = dialog.getByRole('status').filter({ hasText: '找到同名任务' })
  await observation.waitFor()
  const current = await data('GET', '/tasks?includeScope=true&goalIds=' + goal.goalId, undefined, mcp, '')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '新建任务', exact: true }).click()
  const afterEscape = {
    draft: await name.inputValue(), scope: await scope.inputValue(), goal: await goalOption.isChecked(),
    observed: await observation.isVisible(),
    mayResubmit: await dialog.getByRole('button', { name: '新建', exact: true }).isEnabled(),
  }
  expect(JSON.stringify(afterEscape, null, 2) + '\n').toMatchSnapshot('root-task-kept-on-reopen.json')
  const popupEvent = page.waitForEvent('popup', { timeout: 5_000 })
  await observation.getByRole('link').click()
  const candidatePage = await popupEvent
  await candidatePage.getByRole('heading', { name: '完成接口清单', exact: true }).waitFor()
  await candidatePage.close()
  const observed = {
    keyless,
    posted,
    userMessage: await observation.getByText(/找到同名任务/).textContent(),
    candidate: await observation.getByRole('link').textContent(),
    retained: await name.inputValue(),
    mayResubmit: await dialog.getByRole('button', { name: '新建', exact: true }).isEnabled(),
    mcpRead: current.items.map((row: { name: string }) => row.name),
    overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  }
  await dialog.getByRole('button', { name: '放弃草稿', exact: true }).click()
  const discard = page.getByRole('alertdialog')
  await discard.getByRole('button', { name: '保留草稿', exact: true }).click()
  const kept = { draft: await name.inputValue(), observed: await observation.isVisible() }
  await dialog.getByRole('button', { name: '放弃草稿', exact: true }).click()
  await discard.getByRole('button', { name: '放弃草稿', exact: true }).click()
  await page.getByRole('button', { name: '新建任务', exact: true }).click()
  expect(JSON.stringify({ ...observed, kept, discarded: {
    draft: await name.inputValue(), observed: await observation.isVisible(),
  } }, null, 2) + '\n').toMatchSnapshot('root-task-keyless-read-back.json')
})

test('真实创建的 201 缺少任务数据时保留草稿并只读核实', async ({ page, service }) => {
  const { createGoal, data, mcp } = await goalTestSession(page, service)
  const { goal: { goal } } = await createGoal({ name: '核实任务回执' })
  const responses: number[] = []
  let dispatched = 0
  page.on('request', request => {
    if (request.method() === 'POST' && request.url() === service.url + '/api/tasks/root') dispatched++
  })
  await page.route(service.url + '/api/tasks/root', async route => {
    const response = await route.fetch()
    responses.push(response.status())
    if (!response.ok()) throw new Error(await response.text())
    await route.fulfill({ response, json: { ...(await response.json()), data: { name: '检查数据' } } })
  }, { times: 1 })
  await page.goto(service.url + '/tasks')
  await page.getByRole('button', { name: '新建任务', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '新建任务' })
  const name = dialog.getByRole('textbox', { name: '名称（必填）' })
  await name.fill('检查数据')
  await dialog.getByRole('checkbox', { name: '核实任务回执', exact: true }).check()
  await dialog.getByRole('button', { name: '新建', exact: true }).click()
  await Promise.race([
    dialog.getByRole('status').filter({ hasText: '找到同名任务' }).waitFor(),
    dialog.waitFor({ state: 'hidden' }),
  ])
  const current = await data('GET', '/tasks?goalIds=' + goal.goalId, undefined, mcp, '')
  const open = await dialog.isVisible()
  const observed = {
    responses, open, rows: current.items.map((row: { name: string }) => row.name),
    observation: await dialog.getByRole('status').filter({ hasText: '找到同名任务' }).count(),
    input: open ? await name.inputValue() : null,
    submit: open ? await dialog.getByRole('button', { name: '新建', exact: true }).isEnabled() : null,
  }
  expect(JSON.stringify(observed, null, 2) + '\n').toMatchSnapshot('root-task-malformed-success.json')
  await dialog.getByRole('button', { name: '用草稿另建', exact: true }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: '确认另建', exact: true }).click()
  const review = { input: await name.inputValue(),
    goal: await dialog.getByRole('checkbox', { name: '核实任务回执', exact: true }).isChecked(), dispatched }
  await dialog.getByRole('button', { name: '新建', exact: true }).click()
  await dialog.waitFor({ state: 'hidden' })
  const after = await data('GET', '/tasks?goalIds=' + goal.goalId, undefined, mcp, '')
  expect(JSON.stringify({ review, dispatched, rows: after.items.map((row: { name: string }) => row.name) },
    null, 2) + '\n').toMatchSnapshot('root-task-authorized-separate-create.json')
})
