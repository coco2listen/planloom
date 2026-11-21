import { expect } from '@playwright/test'
import { test } from './isolated-server'

test('Web 新建独立任务，组合筛选后返回任务列表恢复视图', async ({ page, request, service }) => {
  await page.goto(service.url + '/setup')
  await page.getByLabel('业务时区', { exact: true }).fill('Asia/Shanghai')
  await page.getByLabel('位置', { exact: true }).fill(service.workspace)
  await page.getByRole('button', { name: '确认创建' }).click()
  await page.waitForURL(/\/day\/2026-11-19$/)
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

test('任务详情编辑保留未保存内容、返回焦点并显示不可用操作的原因', async ({ page, request, service }) => {
  await page.goto(service.url + '/setup')
  await page.getByLabel('业务时区', { exact: true }).fill('Asia/Shanghai')
  await page.getByLabel('位置', { exact: true }).fill(service.workspace)
  await page.getByRole('button', { name: '确认创建' }).click()
  await page.waitForURL(/\/day\/2026-11-19$/)
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const seeded = await request.post(service.url + '/api/goals', {
    headers: { ...mcp, 'Idempotency-Key': 'prepare-detail-flow' },
    data: {
      name: '详情交互目标',
      tasks: [
        { clientRef: 'root', name: '阅读技术文档', completionCriteria: '阅读并验收', executionScope: '第一章',
          materials: '原始资料', steps: '阅读并整理', attribution: {} },
        ...Array.from({ length: 16 }, (_, index) => ({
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
  await dialog.getByRole('button', { name: '保存', exact: true }).click()
  await dialog.waitFor({ state: 'hidden' })
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  const focusAfterSave = await edit.evaluate(node => document.activeElement === node)
  await page.getByText('资料与执行步骤', { exact: true }).click()
  const savedValue = await page.getByText('带回的草稿', { exact: true }).textContent()
  await page.getByRole('button', { name: '更多操作' }).click()
  const blocked = page.getByRole('button', { name: '永久删除' })
  const blockedAction = await blocked.isDisabled()
  const blockedReason = await page.getByText('存在应保留的业务历史或关联引用').textContent()
  await page.keyboard.press('Escape')

  const viewports = []
  for (const size of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(size)
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
    const before = await page.locator('.task-detail-grid').evaluate(node => {
      const main = node.firstElementChild!.getBoundingClientRect()
      const aside = node.lastElementChild!.getBoundingClientRect()
      return { aligned: Math.abs(main.top - aside.top) <= 1, columns: [main.width, aside.width] }
    })
    const frame = () => page.locator('.task-detail-grid').evaluate(node => {
      const aside = node.lastElementChild as HTMLElement
      const box = aside.getBoundingClientRect()
      const workspace = node.getBoundingClientRect()
      const short = box.height <= innerHeight - 32
      const expectedTop = Math.min(Math.max(workspace.top, 16), workspace.bottom - box.height)
      return { short, stickyTop: !short || Math.abs(box.top - expectedTop) <= 1,
        contained: box.top >= workspace.top - 1 && box.bottom <= workspace.bottom + 1,
        internalOverflow: aside.scrollHeight - aside.clientHeight,
        overflow: document.documentElement.scrollWidth - innerWidth }
    })
    const observations = []
    await page.mouse.move(100, 300)
    for (const step of [100, 100, 100, -100]) {
      await page.mouse.wheel(0, step)
      await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
      observations.push(await frame())
    }
    viewports.push({ size, before, observations })
  }
  const evidence = { focusAfterEscape, draftAfterSwitch, dirtyLabel, focusAfterSave, savedValue, blockedAction, blockedReason, viewports }
  expect(JSON.stringify(evidence, null, 2) + '\n').toMatchSnapshot('task-detail-browser.json')
})
