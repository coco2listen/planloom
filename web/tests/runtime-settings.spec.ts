import { createHash } from 'node:crypto'
import { chmod, mkdir, readFile, symlink, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { expect } from '@playwright/test'
import { test } from './isolated-server'
import { variantEvidence } from './visual-evidence'

test('初始化前从当前服务和 macOS 配置读取独立的运行状态与启动方式', async ({ request, service }) => {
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

test('本地服务分别显示加载、读取失败和重试恢复', async ({ page, service }, info) => {
  await page.goto(service.url + '/setup')
  await page.getByRole('button', { name: '确认创建', exact: true }).click()
  await page.waitForURL(/\/day\/2026-11-19$/)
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
      const suffix = viewport.width === 1440 ? '' : '_1366×768'
      const reference = await readFile(new URL(
        '../../.scratch/planloom-figma-ia/assets/review/candidate/settings_变体_' + board + suffix + '.png', import.meta.url))
      const screenshot = await page.screenshot({ animations: 'disabled' })
      const ready = board === '本地服务'
      const left = viewport.width === 1440 ? 408 : 371
      await info.attach(board + '-' + viewport.width + '-全页', { body: screenshot, contentType: 'image/png' })
      const comparison = await variantEvidence(info, board + '-' + viewport.width, screenshot, reference,
        { left, top: 56, ...(ready && { bottom: 192 }) })
      // 隔离服务以 java -jar 启动。状态行对照非受管画板，其余版式对照折叠详情的画板。
      const unmanagedBoard = ready && await readFile(new URL(
        '../../.scratch/planloom-figma-ia/assets/review/candidate/settings_变体_运行中（非受管进程）' + suffix + '.png', import.meta.url))
      const unmanaged = unmanagedBoard && await variantEvidence(info, '非受管进程-' + viewport.width,
        screenshot, unmanagedBoard, { left, top: 192, bottom: 234 })
      const collapsed = ready && await variantEvidence(info, '本地服务折叠-' + viewport.width,
        screenshot, reference, { left, top: 234 })
      captures.push({
        board, width: viewport.width, changeActions: await change.count(),
        overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
        withinBoardTolerance: comparison.differingPixels + (unmanaged ? unmanaged.differingPixels : 0)
          + (collapsed ? collapsed.differingPixels : 0) <= 3_000,
      })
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
  await page.goto(service.url + '/setup')
  await page.getByRole('button', { name: '确认创建', exact: true }).click()
  await page.waitForURL(/\/day\/2026-11-19$/)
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
