import { expect, type Page } from '@playwright/test'
import { test } from '../../../../web/tests/isolated-server'
import { goalTestSession } from '../../../../web/tests/goal-detail-fixture'

const frame = (page: Page) => page.evaluate(async () => {
  await new Promise(requestAnimationFrame)
  await new Promise(requestAnimationFrame)
})

function focus(page: Page) {
  return page.evaluate(() => {
    const node = document.activeElement
    return node?.tagName === 'BODY' ? { tag: 'BODY' } : {
      tag: node?.tagName,
      label: node?.getAttribute('aria-label') ?? node?.textContent?.trim().replace(/\s+/g, ' ').slice(0, 90),
    }
  })
}

test('待确认变更真实提交期间，已转移的注意力与后台结果的焦点竞争', async ({ page, service }) => {
  const { createGoal, data, mcp } = await goalTestSession(page, service)
  const evidence: Record<string, unknown> = {}
  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    await page.emulateMedia({ reducedMotion })
    const { goal: { goal, milestones: [milestone] } } = await createGoal({
      name: '交付订单服务 ' + reducedMotion,
      milestones: [{ clientRef: 'order', name: '完成订单接口', expectedDate: '2026-11-30' }],
    })
    const proposal = (await data('PATCH', '/milestones/' + milestone.milestoneId, {
      baseVersion: 0, expectedDate: '2026-12-20', aiNote: '等待接口测试结果。',
    }, mcp)).pendingChange
    const proposalPath = '/pending-changes/' + proposal.pendingChangeId
    const path = '**/api' + proposalPath + '/confirm'
    await page.goto(service.url + '/goals/' + goal.goalId)
    const trigger = page.getByRole('button', { name: '待确认变更 1', exact: true })
    await trigger.press('Enter')
    const review = page.getByRole('region', { name: '待确认变更', exact: true })
    const confirm = review.getByRole('button', { name: '确认执行', exact: true })
    const submitting = review.getByRole('button', { name: '执行中…', exact: true })
    let captured!: () => void
    let release!: () => void
    const fetched = new Promise<void>(resolve => { captured = resolve })
    const held = new Promise<void>(resolve => { release = resolve })
    const writes: number[] = []
    await page.route(path, async route => {
      const response = await route.fetch()
      writes.push(response.status())
      captured()
      await held
      await route.fulfill({ response })
    })
    await confirm.press('Enter')
    await fetched
    await submitting.waitFor()
    await frame(page)
    const atSubmit = { focus: await focus(page), loading: await review.getAttribute('aria-busy'),
      closeDisabled: await review.getByRole('button', { name: '关闭', exact: true }).isDisabled(),
      buttonDisabled: await submitting.isDisabled() }
    const reviewAria = await review.ariaSnapshot()
    await page.keyboard.press('Escape')
    await page.keyboard.press('Enter')
    const stillPending = await review.isVisible()
    const elsewhere = page.getByRole('link', { name: '设置', exact: true })
    for (let index = 0; index < 40; index++) {
      if (await elsewhere.evaluate(node => node === document.activeElement)) break
      await page.keyboard.press('Tab')
    }
    const beforeCompletion = await focus(page)
    const backendBeforeCompletion = await data('GET', proposalPath)
    release()
    const result = page.getByRole('status').filter({ hasText: /已执行.*完成订单接口/ })
    await result.waitFor()
    await review.waitFor({ state: 'hidden' })
    await frame(page)
    const afterCompletion = await focus(page)
    const beforeNextTab = await elsewhere.evaluate(node => node === document.activeElement)
    await page.keyboard.press('Tab')
    evidence[reducedMotion] = { atSubmit, reviewShowsBusyText: reviewAria.includes('执行中'), stillPending,
      beforeCompletion, backend: backendBeforeCompletion.status,
      writes, result: await result.innerText(), afterCompletion, focusStayed: beforeNextTab, afterTab: await focus(page) }
    await page.unroute(path)
  }
  expect(JSON.stringify(evidence, null, 2) + '\n').toMatchSnapshot('focus-during-confirmation.json')
})

test('版本历史读取中退出并立即重开，晚到响应与新输入顺序', async ({ page, service }) => {
  const { data, mcp } = await goalTestSession(page, service)
  const meal = (await data('GET', '/activity-tags')).items.find((tag: { builtinCode: string }) => tag.builtinCode === 'MEAL')
  if (!meal) throw new Error('缺少用餐标签')
  await data('PATCH', '/activity-tags/' + meal.activityTagId, { baseVersion: meal.version, includeInPlan: true })
  await data('PUT', '/schedule/template', {
    baseSlots: [{ startTime: '12:00', endTime: '13:00', activityTagId: meal.activityTagId, fixedOccupied: false }],
    weekdayOverrides: [],
  })
  const date = '2026-11-20'
  const draft = await data('PUT', '/days/' + date + '/draft', {
    draftId: null, baseDraftVersion: null, aiSummary: '按有效作息安排用餐。', unscheduledTasks: [],
    items: [{ kind: 'LIFE', activityTagId: meal.activityTagId, aiReason: '沿用用餐时段。',
      timeRange: { start: { local: date + 'T12:00' }, end: { local: date + 'T12:10' } } }],
  }, mcp)
  await data('POST', '/drafts/' + draft.draftId + '/publish', { baseDraftVersion: draft.draftVersion })
  const evidence: Record<string, unknown> = {}
  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    await page.emulateMedia({ reducedMotion })
    await page.goto(service.url + '/day/' + date)
    const path = '**/api/days/' + date + '/plan-versions'
    let captured!: () => void
    let release!: () => void
    const fetched = new Promise<void>(resolve => { captured = resolve })
    const held = new Promise<void>(resolve => { release = resolve })
    let readCount = 0
    const failures: (string | undefined)[] = []
    const onFailure = (request: import('@playwright/test').Request) => {
      if (new URL(request.url()).pathname.endsWith('/plan-versions')) failures.push(request.failure()?.errorText)
    }
    page.on('requestfailed', onFailure)
    const delayed: Promise<void>[] = []
    await page.route(path, route => {
      readCount++
      const delivery = (async () => {
        captured()
        await held
        await route.continue()
      })()
      delayed.push(delivery)
      return delivery
    })
    const trigger = page.getByRole('button', { name: '版本历史', exact: true })
    const panel = page.getByRole('region', { name: '版本历史', exact: true })
    const close = panel.getByRole('button', { name: '关闭版本历史', exact: true })
    const loading = panel.getByRole('status', { name: '正在读取版本历史' })
    await trigger.press('Enter')
    await fetched
    await loading.waitFor()
    await frame(page)
    const first = { focus: await focus(page), animation: await loading.locator('i').first().evaluate(node => getComputedStyle(node).animationName) }
    await page.keyboard.press('Escape')
    await panel.waitFor({ state: 'hidden' })
    await frame(page)
    const closed = await focus(page)
    await page.keyboard.press('Enter')
    await loading.waitFor()
    await frame(page)
    const reopened = await focus(page)
    await page.keyboard.press('Escape')
    await panel.waitFor({ state: 'hidden' })
    await page.getByRole('link', { name: '设置', exact: true }).focus()
    await frame(page)
    release()
    await Promise.allSettled(delayed)
    await frame(page)
    const afterLateResult = { focus: await focus(page), panel: await panel.count(), readCount, failures: [...failures] }
    await page.unroute(path)
    await trigger.press('Enter')
    await panel.getByText('由草稿发布 · 共 1 项', { exact: true }).waitFor()
    await close.waitFor()
    const again = { focus: await focus(page), panels: await panel.count(), presented: await panel.getByText('第 1 版', { exact: true }).count() }
    page.off('requestfailed', onFailure)
    evidence[reducedMotion] = { first, closed, reopened, afterLateResult, again }
  }
  expect(JSON.stringify(evidence, null, 2) + '\n').toMatchSnapshot('version-history-interruption.json')
})
