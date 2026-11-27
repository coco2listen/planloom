import { mkdir } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { expect, type Page, type Response } from '/Users/silas/workspace/planloom-site-experience-integration/node_modules/@playwright/test/index.js'
import { prepareWorkspace, test } from '/Users/silas/workspace/planloom-site-experience-integration/web/tests/isolated-server'

const dataPage = '/settings?category=data'
const relocationPath = '/api/settings/planning-space/relocation'
const planningPath = '/api/settings/planning-space'

test('同进程中旧设置页的取消作用于后来安排的搬迁目标', async ({ page, browser, service }, info) => {
  const initialPid = (await service.health()).pid
  const targetX = join(service.userHome, 'target-X')
  const targetY = join(service.userHome, 'target-Y')
  await Promise.all([mkdir(targetX), mkdir(targetY)])
  await prepareWorkspace(page, service.url)
  await page.goto(service.url + dataPage)
  const initialDatabase = (await service.readWorkspace()).database.path
  let restartRequests = 0
  const watchRestart = (tab: Page) => tab.on('request', request => {
    if (new URL(request.url()).pathname === '/api/settings/runtime/restart') restartRequests += 1
  })
  watchRestart(page)
  const responseFor = (tab: Page, method: string) => tab.waitForResponse(response =>
    new URL(response.url()).pathname === relocationPath && response.request().method() === method)
  const compactPath = (path?: string | null) => path ? relative(service.userHome, path) : null
  const pendingDialog = (tab: Page) => tab.getByRole('dialog', { name: '已安排更换', exact: true })
  const changeLocation = (tab: Page) => tab.getByRole('button', { name: '更换位置', exact: true })
  const readPending = async () => compactPath((await service.readWorkspace()).pendingRelocation?.directory)

  async function result(response: Response) {
    const result = await response.json()
    return {
      status: response.status(), code: result.code,
      pidMatches: response.request().headers()['x-planloom-service-pid'] === String(initialPid),
      pending: compactPath(result.data?.pendingRelocation?.directory),
    }
  }

  async function schedule(tab: Page, target: string) {
    const form = tab.getByRole('dialog', { name: '更换规划空间位置', exact: true })
    await form.getByRole('textbox', { name: '新位置', exact: true }).fill(target)
    const pending = responseFor(tab, 'POST')
    await form.getByRole('button', { name: '确认更换', exact: true }).click()
    const response = await pending
    const body = response.request().postDataJSON()
    await tab.getByRole('dialog', { name: '现在重启 Planloom？', exact: true }).getByRole('button', { name: '稍后', exact: true }).click()
    return { ...(await result(response)), requested: compactPath(body.directory), mode: body.mode, deleteOld: body.deleteOldDirectory }
  }

  await changeLocation(page).click()
  const scheduledX = await schedule(page, targetX)
  await changeLocation(page).click()
  const pageA = pendingDialog(page)
  await pageA.getByText(targetX, { exact: true }).waitFor()
  const contextB = await browser.newContext()
  try {
    const pageB = await contextB.newPage()
    watchRestart(pageB)
    await pageB.goto(service.url + dataPage)
    await changeLocation(pageB).click()
    await pendingDialog(pageB).getByText(targetX, { exact: true }).waitFor()
    const cancelXResponse = responseFor(pageB, 'DELETE')
    await pendingDialog(pageB).getByRole('button', { name: '取消更换', exact: true }).click()
    const cancelledX = await result(await cancelXResponse)
    const scheduledY = await schedule(pageB, targetY)
    const pendingBeforeStaleAction = await readPending()
    const oldPageDisplayed = await pageA.getByText(targetX, { exact: true }).isVisible() ? 'target-X' : null
    const cancelFromAResponse = responseFor(page, 'DELETE')
    await pageA.getByRole('button', { name: '取消更换', exact: true }).click()
    const cancelledFromA = await result(await cancelFromAResponse)
    await page.getByRole('dialog', { name: '更换规划空间位置', exact: true }).waitFor()
    const readBack = await pageB.request.get(service.url + planningPath, { headers: { 'Sec-Fetch-Site': 'same-origin' } })
    const readBackBody = await readBack.json()
    const observation = {
      scheduledX, cancelledX, scheduledY, oldPageDisplayed, pendingBeforeStaleAction, cancelledFromA,
      finalRead: { status: readBack.status(), pending: compactPath(readBackBody.data.pendingRelocation?.directory) },
      samePid: (await service.health()).pid === initialPid,
      sameDatabase: (await service.readWorkspace()).database.path === initialDatabase,
      restartRequests,
    }
    const snapshot = JSON.stringify(observation, null, 2) + '\n'
    await info.attach('真实 HTTP 结果', { body: snapshot, contentType: 'application/json' })
    console.log(snapshot)
    expect(snapshot).toMatchSnapshot('same-process-cancellation.json')
  } finally {
    await contextB.close()
  }
})
