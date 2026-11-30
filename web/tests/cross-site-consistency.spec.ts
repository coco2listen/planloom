import { expect, type Locator } from '@playwright/test'
import { goalTestSession } from './goal-detail-fixture'
import { test } from './isolated-server'

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`开关、保存忙态和下一次作息编辑维持同一语义 · ${reducedMotion}`, async ({ page, service }, info) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.emulateMedia({ reducedMotion, colorScheme: 'light' })
    const { data, createTask } = await goalTestSession(page, service)
    const taskId = await createTask({ name: '开关联验任务' })
    const { items } = await data('GET', '/activity-tags')
    const work = items.find((tag: { builtinCode: string }) => tag.builtinCode === 'WORK')
    await data('PUT', '/schedule/template', { baseSlots: [
      { startTime: '09:00', endTime: '10:00', activityTagId: work.activityTagId, fixedOccupied: false },
    ], weekdayOverrides: [] })
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    const thumb = (control: Locator) => control.evaluate(input => getComputedStyle(input, '::before').transitionDuration)
    const focus = (control: Locator) => control.evaluate(node => ({
      active: node === document.activeElement,
      ring: node.matches(':focus-visible') && getComputedStyle(node).outlineStyle !== 'none',
    }))
    await page.goto(service.url + '/tasks')
    const filter = page.getByRole('button', { name: '筛选', exact: true })
    const taskFilter = page.getByRole('dialog', { name: '筛选任务' })
    const archive = taskFilter.getByRole('checkbox', { name: '包含已归档' })
    await filter.press('Enter')
    await archive.press('Space')
    await page.emulateMedia({ colorScheme: 'dark' })
    const archiveChecked = {
      ax: await archive.ariaSnapshot(), keyboard: await focus(archive), overflow: await overflow(),
    }
    const apply = taskFilter.getByRole('button', { name: '应用', exact: true })
    await apply.click()
    await page.waitForURL(url => url.searchParams.get('includeArchived') === 'true')
    await filter.click()
    await archive.click()
    const checked = await archive.isChecked()
    await apply.click()
    await page.waitForURL(url => !url.searchParams.has('includeArchived'))
    await taskFilter.waitFor({ state: 'hidden' })
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
    const archiveAfterClick = { checked, focus: (await focus(filter)).active }

    await page.goto(service.url + '/day/2026-11-19')
    const create = page.getByRole('button', { name: '记录计划外活动', exact: true })
    await create.click()
    const dialog = page.getByRole('dialog', { name: '记录计划外活动' })
    const review = dialog.getByRole('switch', { name: '标记为复习' })
    const initiallyDisabled = await review.isDisabled()
    await dialog.getByRole('combobox', { name: '关联任务（选填）' }).selectOption(taskId)
    await review.press('Space')
    const reviewChecked = {
      ax: await review.ariaSnapshot(), keyboard: await focus(review), duration: await thumb(review),
      roundControl: await dialog.getByRole('combobox', { name: '复习序列与轮次' }).isVisible(), overflow: await overflow(),
    }
    await review.click()
    const pointerDuration = await thumb(review)
    await page.keyboard.press('Escape')
    const discard = await dialog.getByRole('status').ariaSnapshot()
    await dialog.getByRole('button', { name: '放弃修改' }).press('Enter')
    await dialog.waitFor({ state: 'hidden' })
    await create.click()
    const reopened = { count: await dialog.count(), checked: await review.isChecked(), blockedWithoutTask: await review.isDisabled() }
    await page.keyboard.press('Escape')

    await page.goto(service.url + '/schedule')
    await page.getByRole('button', { name: '打开时间网格' }).click()
    const cell = page.getByRole('button', { name: /^基础模板 09:00 –/ })
    await cell.click()
    const editor = page.getByRole('dialog', { name: '编辑作息格子' })
    await editor.getByRole('switch', { name: '固定占用' }).click()
    await editor.getByRole('button', { name: '应用到草稿', exact: true }).click()
    await editor.waitFor({ state: 'hidden' })
    const sent = Promise.withResolvers<number>()
    const release = Promise.withResolvers<void>()
    await page.route('**/api/schedule/template', async route => {
      if (route.request().method() !== 'PUT') return route.continue()
      const reply = await route.fetch()
      sent.resolve(reply.status())
      await release.promise
      await route.fulfill({ response: reply })
    })
    const saveBar = page.getByRole('region', { name: '保存作息' })
    const status = page.locator('.schedule-title-group > [role="status"]')
    const statusNode = await status.elementHandle()
    const announcement = () => status.evaluate((region, initial) => ({
      sameRegion: region === initial, live: region.matches('[role="status"]'), text: region.textContent,
    }), statusNode)
    const save = saveBar.getByRole('button', { name: '保存作息' })
    const preferences = page.getByRole('button', { name: '时长与偏好' })
    async function observeSaving() {
      try {
        await save.click()
        await saveBar.getByText('正在保存', { exact: true }).waitFor()
        const persisted = await sent.promise
        const busy = {
          ax: await saveBar.ariaSnapshot(), announcement: await announcement(),
          spinner: await saveBar.locator('svg').evaluate(el => ({
            name: getComputedStyle(el).animationName, duration: getComputedStyle(el).animationDuration,
          })),
          overflow: await overflow(),
        }
        await preferences.click()
        const panel = page.getByRole('dialog', { name: '时长与偏好' })
        await panel.getByRole('button', { name: '取消' }).click()
        await panel.waitFor({ state: 'hidden' })
        await page.evaluate(async () => {
          await new Promise(requestAnimationFrame)
          await new Promise(requestAnimationFrame)
        })
        return { persisted, busy: { ...busy, preferencesRestoredFocus: (await focus(preferences)).active } }
      } finally {
        release.resolve()
      }
    }
    const { persisted, busy } = await observeSaving()
    await page.getByText('已保存', { exact: true }).waitFor()
    await cell.click()
    const afterSave = {
      persisted, announcement: await announcement(), fixed: await editor.getByRole('switch', { name: '固定占用' }).isChecked(),
      dialogs: await page.getByRole('dialog', { name: '编辑作息格子' }).count(), overflow: await overflow(),
    }
    await page.screenshot({ path: info.outputPath('schedule-after-save.png') })
    expect(JSON.stringify({ archiveChecked, archiveAfterClick, initiallyDisabled, reviewChecked, pointerDuration, discard, reopened, busy, afterSave }, null, 2) + '\n')
      .toMatchSnapshot(`cross-site-motion-${reducedMotion}.json`)
  })
}
