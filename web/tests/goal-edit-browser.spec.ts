import { expect } from '@playwright/test'
import { test } from './isolated-server'

test('目标详情提示影响，保留冲突草稿并阻止重复保存', async ({ page, request, service }) => {
  await page.goto(service.url + '/setup')
  await page.getByLabel('业务时区', { exact: true }).fill('Asia/Shanghai')
  await page.getByLabel('位置', { exact: true }).fill(service.workspace)
  await page.getByRole('button', { name: '确认创建' }).click()
  await page.waitForURL(/\/day\/2026-11-19$/)
  const bearer = { Authorization: 'Bearer ' + await service.mcpToken() }
  const create = await request.post(service.url + '/api/goals', {
    headers: { ...bearer, 'Idempotency-Key': 'create' }, data: { name: '练习演讲',
      deadlineDate: '2026-11-29', milestones: [{ clientRef: 'practice', name: '模拟演讲' }] },
  })
  const seed = (await create.json()).data
  const id = seed.goal.goal.goalId
  const milestoneId = seed.idMappings[0].id
  const detailUrl = service.url + '/goals/' + id
  const api = service.url + '/api/goals/' + id
  await page.goto(detailUrl)
  await page.getByRole('button', { name: '查看全部属性' }).click()
  const goalEdit = page.getByRole('button', { name: '编辑目标属性' })
  await goalEdit.click()
  const goalDialog = page.getByRole('dialog', { name: '编辑目标属性' })
  await goalDialog.getByLabel('截止日期').fill('2026-12-02')
  await goalDialog.getByRole('button', { name: '保存', exact: true }).click()
  const impact = await page.getByText(/已保存.*未达成的里程碑/).textContent()
  await goalEdit.click()
  await goalDialog.getByLabel('名称', { exact: true }).fill('我的演讲计划')
  await goalDialog.getByLabel('说明', { exact: true }).fill('每周练习')
  const conflictWriter = await request.patch(api, {
    headers: { ...bearer, 'Idempotency-Key': 'other-client' }, data: { baseVersion: 1, name: 'AI 演讲计划' },
  })
  if (!conflictWriter.ok()) throw new Error('无法准备并发修改')
  const conflictingRequest = page.waitForRequest(candidate => candidate.url() === api && candidate.method() === 'PATCH')
  await goalDialog.getByRole('button', { name: '保存', exact: true }).click()
  const rejected = await conflictingRequest
  const local = goalDialog.getByRole('button', { name: '保留我的值：我的演讲计划' })
  await local.waitFor()
  const choices = await goalDialog.getByRole('status').filter({ hasText: '其他渠道修改' }).getByRole('button').allTextContents()
  const dialogOverflow = await goalDialog.evaluate(node => node.scrollWidth - node.clientWidth)
  await page.keyboard.press('Escape')
  await goalDialog.waitFor({ state: 'hidden' })
  const focusReturned = await goalEdit.evaluate(async node => {
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
    return node === document.activeElement
  })
  await goalEdit.click()
  const restored = [await goalDialog.getByLabel('名称', { exact: true }).inputValue(),
    await goalDialog.getByLabel('说明', { exact: true }).inputValue()]
  await local.click()

  let writes = 0
  let releaseWrite!: () => void
  const stalled = new Promise<void>(resolve => { releaseWrite = resolve })
  await page.route(api, async route => {
    if (route.request().method() === 'PATCH') {
      writes++
      await stalled
    }
    await route.continue()
  })
  const save = goalDialog.getByRole('button', { name: '保存', exact: true })
  const resolvedRequest = page.waitForRequest(candidate => candidate.url() === api && candidate.method() === 'PATCH')
  await save.click()
  const accepted = await resolvedRequest
  const decision = {
    previousBaseVersion: rejected.postDataJSON().baseVersion,
    resolvedBaseVersion: accepted.postDataJSON().baseVersion,
    newKey: (await rejected.allHeaders())['idempotency-key'] !== (await accepted.allHeaders())['idempotency-key'],
  }
  const pendingButton = goalDialog.getByRole('button', { name: '正在保存…' })
  await pendingButton.waitFor()
  const pendingDisabled = await pendingButton.isDisabled()
  await goalDialog.locator('form').evaluate(node => (node as HTMLFormElement).requestSubmit())
  releaseWrite()
  await goalDialog.waitFor({ state: 'hidden' })

  const milestone = page.getByRole('button', { name: '里程碑「模拟演讲」更多操作' })
  await milestone.click()
  await page.getByRole('menuitem', { name: '编辑名称与说明' }).click()
  const milestoneDialog = page.getByRole('dialog', { name: '编辑里程碑' })
  await milestoneDialog.getByLabel('名称', { exact: true }).fill('小组演讲')
  await milestoneDialog.getByLabel('说明', { exact: true }).fill('准备讲义')
  const otherMilestone = await request.patch(service.url + '/api/milestones/' + milestoneId, {
    headers: { ...bearer, 'Idempotency-Key': 'other-milestone' }, data: { baseVersion: 0, name: '课堂演讲' },
  })
  if (!otherMilestone.ok()) throw new Error('无法准备里程碑并发修改')
  const milestoneSave = milestoneDialog.getByRole('button', { name: '保存', exact: true })
  await milestoneSave.click()
  await milestoneDialog.getByRole('button', { name: '保留当前值：课堂演讲' }).click()
  await milestoneSave.click()
  await milestoneDialog.waitFor({ state: 'hidden' })
  const milestoneDescription = await page.getByText('准备讲义', { exact: true }).textContent()
  const observed = { impact, choices, focusReturned, restored, pendingDisabled, writes, decision,
    heading: await page.getByRole('heading', { level: 1 }).textContent(),
    milestone: await page.getByRole('button', { name: '里程碑「课堂演讲」更多操作' }).getAttribute('aria-label'),
    milestoneDescription,
    dialogOverflow,
  }
  expect(JSON.stringify(observed, null, 2) + '\n').toMatchSnapshot('goal-edit-browser.json')
})
