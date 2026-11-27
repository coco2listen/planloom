import { expect } from '@playwright/test'
import { prepareWorkspace, test } from '../../../../../../web/tests/isolated-server'

test('浏览器尚未读到新 PID 时，旧任务草稿不能写入新规划空间', async ({ page, browser, request, service }) => {
  await prepareWorkspace(page, service.url)
  const oldSpace = (await service.readWorkspace()).database.path
  await page.getByRole('link', { name: '任务', exact: true }).click()
  const connection = page.locator('.connection')
  await connection.getByText('已连接', { exact: true }).waitFor()
  await page.getByRole('button', { name: '新建独立任务' }).click()
  const dialog = page.getByRole('dialog', { name: '新建独立任务' })
  const draft = '原规划空间的未提交任务'
  await dialog.getByRole('textbox', { name: '名称（必填）' }).fill(draft)
  const release = Promise.withResolvers<void>()
  // 暂扣原页的后台读回，模拟浏览器尚未观察到任何服务中断信号。
  await page.route(service.url + '/api/**', async route => {
    if (['GET', 'HEAD'].includes(route.request().method())) await release.promise
    await route.continue().catch(() => {})
  })
  try {
    await service.restartUninitialized()
    const second = await browser.newPage()
    try {
      await prepareWorkspace(second, service.url)
    } finally {
      await second.close()
    }
    const list = async () => {
      const response = await request.get(service.url + '/api/tasks', { headers: { 'Sec-Fetch-Site': 'same-origin' } })
      if (!response.ok()) throw new Error('新规划空间任务读取失败，HTTP ' + response.status())
      return (await response.json()).data.items.map((item: { name: string }) => item.name)
    }
    const before = { sameOrigin: new URL(page.url()).origin === service.url,
      newPid: (await service.health()).pid !== service.pid,
      differentDatabase: (await service.readWorkspace()).database.path !== oldSpace,
      presentedConnection: await connection.innerText(), tasks: await list() }
    const result = page.waitForResponse(response => response.url() === service.url + '/api/tasks/independent'
      && response.request().method() === 'POST', { timeout: 8000 })
    await dialog.getByRole('button', { name: '新建', exact: true }).press('Enter')
    const response = await result
    expect(JSON.stringify({ before, status: response.status(),
      code: (await response.json()).code,
      matchedOriginalPid: response.request().headers()['x-planloom-service-pid'] === String(service.pid),
      tasks: await list() }, null, 2) + '\n')
      .toMatchSnapshot('new-workspace-stale-health.json')
  } finally {
    release.resolve()
  }
})
