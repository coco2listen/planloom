import { createHash } from 'node:crypto'
import { chmod, mkdir, readFile, symlink, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { expect } from '@playwright/test'
import { prepareWorkspace, test } from './isolated-server'

test('从当前服务和 macOS 配置读取独立的运行状态与启动方式', async ({ request, service }) => {
  const response = await request.get(service.url + '/api/settings/runtime', {
    headers: { 'Sec-Fetch-Site': 'same-origin' },
  })
  const { data } = await response.json()
  expect(JSON.stringify({
    status: response.status(),
    processKind: data?.processKind,
    sameProcess: data?.pid === service.pid,
    launchMode: data?.launchMode,
    launchModeIssue: data?.launchModeIssue,
    lastExit: data?.lastExit,
  }, null, 2) + '\n').toMatchSnapshot('runtime-settings-before-setup.json')
})

test('本地服务分别显示加载、读取失败和重试恢复', async ({ page, service }) => {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  let rejectRead = () => {}
  const failure = new Promise<void>(resolve => { rejectRead = resolve })
  await page.route('**/api/settings/runtime', async route => {
    await failure
    await route.fulfill({ status: 500, contentType: 'application/problem+json', json: {
      code: 'INTERNAL_ERROR', detail: '测试读取失败',
    } })
  }, { times: 1 })
  await page.goto(service.url + '/settings?category=local-service')
  const panel = page.getByRole('region', { name: '本地服务', exact: true })
  const change = panel.getByRole('button', { name: '更改启动方式', exact: true })
  const captures = []
  try {
    await panel.getByLabel('正在读取运行配置', { exact: true }).waitFor()
    await capture('本地服务加载中')
    rejectRead()
    await panel.getByRole('alert').filter({ hasText: '无法读取运行配置。' }).waitFor()
    await capture('本地服务读取失败')
    await panel.getByRole('button', { name: '重试', exact: true }).click()
    await change.waitFor()
    await capture('本地服务')
  } finally {
    rejectRead()
  }
  expect(JSON.stringify(captures, null, 2) + '\n').toMatchSnapshot('runtime-settings-sections.json')

  async function capture(board: string) {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
      await page.setViewportSize(viewport)
      await page.evaluate(() => document.fonts.ready.then(() => undefined))
      captures.push({
        board, width: viewport.width, changeActions: await change.count(),
        aria: (await panel.ariaSnapshot()).replaceAll(String(service.pid), '<PID>'),
        overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      });
    }
  }
})

test('切换失败后等待真实状态读回，恢复损坏配置前需要确认', async ({ page, service }) => {
  const label = 'com.planloom.test.' + createHash('sha256').update(service.home).digest('hex').slice(0, 16)
  const agents = join(service.home, 'LaunchAgents')
  const plist = join(agents, label + '.plist')
  const actualJar = process.env.PLANLOOM_TEST_JAR
  if (!actualJar) throw new Error('缺少打包服务的路径')
  await symlink(resolve(actualJar), join(service.home, 'server.jar'))
  await mkdir(agents)
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  await page.goto(service.url + '/settings?category=local-service')
  const panel = page.getByRole('region', { name: '本地服务', exact: true })
  const change = panel.getByRole('button', { name: '更改启动方式', exact: true })
  await change.click()
  let releaseRead = () => {}
  let beganRead = () => {}
  const canRead = new Promise<void>(resolveRead => { releaseRead = resolveRead })
  const pendingRead = new Promise<void>(resolveRead => { beganRead = resolveRead })
  await page.route('**/api/settings/runtime', async route => {
    beganRead()
    await canRead
    await route.continue()
  }, { times: 1 })
  await chmod(agents, 0o500)
  let whileVerifying
  let afterReadback
  try {
    await panel.getByRole('radio', { name: /登录后自动启动/ }).click()
    await pendingRead
    whileVerifying = {
      pending: await panel.getByText('结果待核实', { exact: true }).count(),
      changeDisabled: await change.isDisabled(),
    }
    releaseRead()
    const failure = panel.getByRole('alert').filter({ hasText: '启动方式切换失败' })
    await failure.waitFor()
    afterReadback = {
      modeLabel: await panel.getByText('手动启动', { exact: true }).count(),
      rejected: await failure.getByText(/权限被拒绝/).count(),
      changeDisabled: await change.isDisabled(),
    }
  } finally {
    releaseRead()
    await chmod(agents, 0o700)
  }

  await writeFile(plist, 'invalid plist')
  await panel.getByRole('button', { name: '刷新状态', exact: true }).click()
  await panel.getByRole('button', { name: '恢复为手动启动', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '恢复为手动启动？' })
  await dialog.getByRole('button', { name: '取消' }).click()
  const afterCancel = await readFile(plist, 'utf8')
  await panel.getByRole('button', { name: '恢复为手动启动', exact: true }).click()
  await dialog.getByRole('button', { name: '确认恢复' }).click()
  await change.waitFor()
  const recovered = {
    modeLabel: await panel.getByText('手动启动', { exact: true }).count(),
    processStillRunning: (await service.health()).pid === service.pid,
  }
  expect(JSON.stringify({ whileVerifying, afterReadback, afterCancel, recovered }, null, 2) + '\n')
    .toMatchSnapshot('runtime-settings-switch.json')
})
