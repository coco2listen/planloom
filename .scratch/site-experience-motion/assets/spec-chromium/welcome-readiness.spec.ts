import { expect } from '@playwright/test'
import { test } from '../../../../web/tests/isolated-server'

test('观察新规划空间在作息已配置但 AI 集成未安装时是否可跳过', async ({ page, service }) => {
  await page.goto(service.url + '/welcome')
  await page.getByRole('heading', { name: '欢迎使用 Planloom' }).waitFor()
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')
  if (!csrf) throw new Error('缺少隔离浏览器 CSRF Cookie')
  const headers = { 'Sec-Fetch-Site': 'same-origin', Origin: service.url, 'X-XSRF-TOKEN': decodeURIComponent(csrf.value) }
  const day = await page.request.get(service.url + '/api/activity-tags', { headers })
  const tags = (await day.json()).data.items
  const tag = tags.find((entry: { builtinCode: string }) => entry.builtinCode === 'MEAL')
  if (!tag) throw new Error('隔离夹具缺少用餐标签')
  const schedule = await page.request.put(service.url + '/api/schedule/template', {
    headers: { ...headers, 'Idempotency-Key': 'welcome-audit-template' },
    data: { baseSlots: [{ activityTagId: tag.activityTagId, startTime: '08:00', endTime: '09:00', fixedOccupied: false }], weekdayOverrides: [] },
  })
  if (!schedule.ok()) throw new Error('测试夹具未能配置作息')
  const skipped = await page.request.post(service.url + '/api/welcome/complete', { headers, data: { aiSkipped: true } })
  const { code, detail } = await skipped.json()
  expect(JSON.stringify({ status: skipped.status(), code, detail }, null, 2) + '\n').toMatchSnapshot('welcome-readiness.json')
})
