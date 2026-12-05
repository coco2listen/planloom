import { expect } from '@playwright/test'
import { test } from './isolated-server'

test('阶段任务确认完成后更新目标进度并可直接删除', async ({ page, request, service }) => {
  const headers = { 'X-Planloom-Request': '1' }
  const created = await request.post(service.url + '/api/goals', { headers, data: { name: '练习目标' } })
  expect(created.status()).toBe(201)
  const { data: { goal: { goal: { goalId } } } } = await created.json()
  const phase = await request.post(service.url + '/api/goals/' + goalId + '/phases', {
    headers, data: { name: '第一阶段', description: '阶段说明', expectedDate: '2030-02-12' },
  })
  expect(phase.status()).toBe(201)

  await page.goto(service.url + '/tasks')
  await page.getByRole('button', { name: '新建任务' }).click()
  await page.getByRole('textbox', { name: '名称（必填）' }).fill('阶段任务')
  await page.getByRole('combobox', { name: '目标', exact: true }).selectOption({ label: '练习目标' })
  await page.getByRole('combobox', { name: '阶段', exact: true }).selectOption({ label: '第一阶段' })
  await page.getByRole('button', { name: '新建', exact: true }).click()
  await page.getByRole('link', { name: '阶段任务', exact: true }).click()
  const taskUrl = page.url()
  await expect(page.getByText('第一阶段', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: '确认任务完成' }).click()
  await page.getByRole('button', { name: '查看影响' }).click()
  await expect(page.getByText(/^完成日期 \d{4}-\d{2}-\d{2}$/)).toBeVisible()
  await page.getByRole('button', { name: '确认完成', exact: true }).click()
  await expect(page.getByRole('button', { name: '撤销完成', exact: true })).toBeVisible()

  await page.getByRole('link', { name: '练习目标', exact: true }).click()
  await expect(page.getByText('阶段完成 1 / 1 · 任务完成 1 / 1')).toBeVisible()
  await page.getByRole('button', { name: /第一阶段.*已完成/ }).click()
  await expect(page.getByText('阶段说明')).toBeVisible()
  await expect(page.getByText('2030 年 2 月 12 日')).toBeVisible()

  await page.goto(taskUrl)
  await page.getByRole('button', { name: '更多操作' }).click()
  const deletionRequests: string[] = []
  page.on('request', request => {
    if (request.method() === 'DELETE' || request.url().includes('deletion-preview')) {
      deletionRequests.push(request.method() + ' ' + new URL(request.url()).pathname)
    }
  })
  await page.getByRole('button', { name: '永久删除' }).click()
  await page.getByRole('button', { name: '确认删除' }).click()
  await expect(page).toHaveURL(/\/tasks\/?$/)
  const deletedPath = '/api' + new URL(taskUrl).pathname
  expect(deletionRequests).toEqual(['DELETE ' + deletedPath])
  expect((await request.get(service.url + deletedPath, { headers })).status()).toBe(404)
})

test('目标和阶段编辑只在响应包含已提交字段时显示成功', async ({ page, request, service }) => {
  const headers = { 'X-Planloom-Request': '1' }
  const created = await request.post(service.url + '/api/goals', { headers, data: { name: '学习计划' } })
  expect(created.status()).toBe(201)
  const { data: { goal: { goal: { goalId } } } } = await created.json()
  const phase = await request.post(service.url + '/api/goals/' + goalId + '/phases', {
    headers, data: { name: '第一阶段', description: '待清除的说明' },
  })
  expect(phase.status()).toBe(201)
  const { data: { phaseId } } = await phase.json()

  await page.goto(service.url + '/goals/' + goalId)
  await page.getByRole('button', { name: '编辑目标属性' }).click()
  const goalDialog = page.getByRole('dialog', { name: '编辑目标属性' })
  const goalPath = '/api/goals/' + goalId
  await page.route(service.url + goalPath, async route => {
    if (route.request().method() !== 'PATCH') return route.continue()
    const response = await route.fetch({ postData: { name: '学习计划' } })
    await route.fulfill({ response })
  })
  await goalDialog.getByRole('textbox', { name: '名称' }).fill('进阶学习计划')
  await goalDialog.getByRole('button', { name: '保存' }).click()
  await expect(goalDialog.getByText('Planloom 服务返回了无法处理的响应。')).toBeVisible()
  await expect(goalDialog.getByRole('textbox', { name: '名称' })).toHaveValue('进阶学习计划')
  await page.unroute(service.url + goalPath)
  await goalDialog.getByRole('button', { name: '保存' }).click()
  await expect(page.getByRole('heading', { name: '进阶学习计划' })).toBeVisible()

  await page.getByRole('button', { name: /第一阶段/ }).click()
  await page.getByRole('button', { name: '编辑阶段' }).click()
  const phaseDialog = page.getByRole('dialog', { name: '编辑阶段' })
  await phaseDialog.getByRole('textbox', { name: '说明' }).clear()
  await phaseDialog.getByRole('button', { name: '保存' }).click()
  await expect(page.getByText('已保存「第一阶段」')).toBeVisible()
  const saved = await request.get(service.url + goalPath, { headers })
  const { data: { phases } } = await saved.json()
  expect(phases).toContainEqual(expect.objectContaining({ phaseId, description: null }))
})
