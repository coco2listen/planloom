import { expect } from '@playwright/test'
import { test } from '../../../../web/tests/isolated-server'
import { goalTestSession } from '../../../../web/tests/goal-detail-fixture'
test('设计审查归档与删除后的落点', async ({ page, service }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { createGoal, createTask, data } = await goalTestSession(page, service)
  const goal = (await createGoal({ name: '归档后验证位置' })).goal.goal.goalId
  const goalRoute = '/goals/' + goal
  const cancellation = await data('POST', goalRoute + '/cancel/preview', { baseVersion: 0 })
  await data('POST', goalRoute + '/cancel', { baseVersion: 0, previewBasis: cancellation.previewBasis })
  await createTask({ name: '删除后验证位置' })
  const focus = () => page.evaluate(() => ({ tag: document.activeElement?.tagName, text: document.activeElement?.tagName === 'BODY' ? '' :
    document.activeElement?.textContent?.trim(), name: document.activeElement?.getAttribute('aria-label'), scroll: scrollY }))
  await page.goto(service.url + '/goals?status=cancelled&q=' + encodeURIComponent('归档后验证'))
  await page.getByRole('link', { name: '归档后验证位置' }).press('Enter')
  const archive = page.getByRole('button', { name: '归档', exact: true })
  await archive.focus()
  const goalBefore = await focus()
  await page.keyboard.press('Enter')
  const undo = page.getByRole('button', { name: '撤销', exact: true })
  await undo.waitFor()
  const goalArchived = await focus()
  const crumb = page.getByRole('navigation', { name: '当前位置' }).getByRole('link', { name: '目标' })
  await crumb.press('Enter')
  await page.getByRole('heading', { name: '没有匹配的目标' }).waitFor()
  const goalListReturn = { focus: await focus(), undo: await undo.count(), search: new URL(page.url()).searchParams.get('q') }
  await page.goBack()
  await page.getByText('已归档', { exact: true }).waitFor()
  const goalHistoryReturn = { undo: await undo.count(), reverse: await page.getByRole('button', { name: '取消归档', exact: true }).count() }
  await page.goto(service.url + '/tasks?q=' + encodeURIComponent('删除后验证'))
  await page.getByRole('link', { name: '删除后验证位置' }).press('Enter')
  await page.getByRole('button', { name: '更多操作' }).click()
  await page.getByRole('button', { name: '永久删除' }).click()
  const dialog = page.getByRole('dialog', { name: '永久删除任务「删除后验证位置」？' })
  await dialog.getByRole('button', { name: '永久删除' }).waitFor()
  const deletionBefore = await focus()
  await dialog.getByRole('button', { name: '永久删除' }).click()
  const returnLink = page.getByRole('link', { name: '返回任务列表' })
  await returnLink.focus()
  const deletionRes = await focus()
  await page.waitForURL('**/tasks?*')
  await page.getByRole('heading', { name: '任务', exact: true }).waitFor()
  await page.getByRole('link', { name: '删除后验证位置' }).waitFor({ state: 'hidden' })
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  const deletionAfter = { focus: await focus(), resultNotice: await page.getByText('已永久删除「删除后验证位置」').count() }
  expect(JSON.stringify({ goalBefore, goalArchived, goalListReturn, goalHistoryReturn, deletionBefore, deletionRes, deletionAfter }, null, 2) + '\n').toMatchSnapshot('archive-delete-focus.json')
})
