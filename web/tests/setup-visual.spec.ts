import { execFileSync, spawn } from 'node:child_process'
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { expect, type Locator } from '@playwright/test'
import { test } from './isolated-server'
import { designEvidence, pixelCalibration, variantEvidence } from './visual-evidence'

// 像素总量门槛独立于 pixelmatch 的单像素色差门槛。
const toleratedPixels = 7_000;

async function rectangle(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('初始化画板对应区域未显示');
  return [box.x, box.y, box.width, box.height].map(Math.round);
}

test('初始化页双视口与画板布局对齐，校准能够捕捉一个像素的偏移', async ({ page, service }, info) => {
  await page.goto(service.url + '/setup')
  await page.getByRole('heading', { name: '初始化规划空间' }).waitFor()
  await page.getByText('该位置为空，将新建规划空间').waitFor()
  await page.getByText('Asia/Shanghai（UTC+08:00）', { exact: true }).waitFor()

  const samples = []
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(viewport)
    const display = await page.evaluate(async () => {
      await document.fonts.ready
      const root = document.documentElement
      return {
        pixelRatio: devicePixelRatio,
        overflow: root.scrollWidth - root.clientWidth,
        hasPingFang: [400, 500, 600].every(weight => document.fonts.check(weight + ' 14px "PingFang SC"', '初始化规划空间'))
          && getComputedStyle(document.body).fontFamily.startsWith('"PingFang SC"'),
      }
    })
    const first = await page.screenshot({ animations: 'disabled' })
    const repeat = await page.screenshot({ animations: 'disabled' })
    await info.attach('setup-' + viewport.width, { body: first, contentType: 'image/png' })
    const comparison = await designEvidence(info, 'setup', viewport.width, first)
    const panels = page.locator('main form > section');
    const boardGeometry = {
      planningSpace: await rectangle(panels.nth(0)),
      preferences: await rectangle(panels.nth(1)),
      create: await rectangle(page.getByRole('button', { name: '确认创建', exact: true })),
    };
    samples.push({
      viewport, ...display,
      ...await pixelCalibration(info, first, repeat, { board: 'setup', width: viewport.width, toleratedPixels, shiftPixels: 1 }),
      boardGeometry,
      withinBoardTolerance: comparison.differingPixels <= toleratedPixels,
    })
  }

  expect(JSON.stringify(samples, null, 2) + '\n').toMatchSnapshot('setup-visual-calibration.json')
})

test('初始化位置检查、非空、不可访问与云同步按正式变体双视口对照', async ({ page, service }, info) => {
  const home = resolve(service.workspace, '..')
  const documents = await mkdir(resolve(home, 'Documents'), { recursive: true })
  if (!documents) throw new Error('缺少隔离 Documents')
  const work = resolve(documents, '工作')
  await mkdir(work)
  await writeFile(resolve(work, 'notes.txt'), '已有文件')
  const samples = []
  let releaseCheck = () => {}
  let requestArrived = () => {}
  const heldCheck = new Promise<void>(resolve => { releaseCheck = resolve })
  const checking = new Promise<void>(resolve => { requestArrived = resolve })
  await page.route('**/api/setup/location-check', async route => {
    requestArrived()
    await heldCheck
    await route.continue()
  }, { times: 1 })
  await page.goto(service.url + '/setup')
  try {
    await page.getByText('正在检查该位置…', { exact: true }).waitFor()
    await page.getByText('Asia/Shanghai（UTC+08:00）', { exact: true }).waitFor()
    await checking
    samples.push(await capture('正在检查位置'))
  } finally {
    releaseCheck()
  }

  await page.getByText('该位置为空，将新建规划空间', { exact: true }).waitFor()
  const location = page.getByLabel('位置', { exact: true })
  await location.fill('~/Documents/工作')
  await page.getByRole('button', { name: '新建子目录 Planloom' }).waitFor()
  await location.blur()
  samples.push(await capture('位置非空且不是规划空间'))
  await rm(work, { recursive: true })
  await writeFile(work, '路径是文件')
  await page.reload()
  await location.fill('~/Documents/工作')
  await page.getByText('无法访问该位置', { exact: true }).waitFor()
  await location.blur()
  samples.push(await capture('位置无法访问'))
  await location.fill('~/Library/CloudStorage/Dropbox')
  await page.getByText('该位置位于 Dropbox 同步目录', { exact: true }).waitFor()
  await location.blur()
  samples.push(await capture('位置在云同步目录'))

  expect(JSON.stringify(samples, null, 2) + '\n').toMatchSnapshot('setup-variant-observations.json')

  async function capture(state: string) {
    const result = []
    for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
      await page.setViewportSize(viewport)
      await page.evaluate(() => document.fonts.ready.then(() => undefined))
      const name = 'setup_变体_' + state
      const folder = viewport.width === 1440 ? 'candidate' : 'narrow-candidate'
      const reference = await readFile(new URL('../../.scratch/planloom-figma-ia/assets/review/' + folder + '/' + name + '.png', import.meta.url))
      const screen = await page.screenshot({ animations: 'disabled' })
      const comparison = await variantEvidence(info, name + '-' + viewport.width, screen, reference)
      const calibration = state === '正在检查位置' ? {
        ...await pixelCalibration(info, screen, await page.screenshot({ animations: 'disabled' }), {
          board: name, width: viewport.width, toleratedPixels, shiftPixels: 1, reference,
        }),
        withinBoardTolerance: comparison.differingPixels <= toleratedPixels,
      } : undefined
      result.push({
        calibration,
        width: viewport.width,
        overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
        createDisabled: await page.getByRole('button', { name: '确认创建', exact: true }).isDisabled(),
      })
    }
    return { state, result }
  }
})

test('同版本空间用正式时间和路径核对真实接入页面', async ({ page, service }, info) => {
  await service.setClock('2026-11-01T01:12:00Z')
  await page.goto(service.url + '/setup')
  await page.getByRole('button', { name: '确认创建', exact: true }).click()
  await page.waitForURL(/\/day\/2026-11-01$/)
  await service.setClock('2026-11-17T14:40:00Z')
  await page.goto(service.url + '/day/2026-11-17')
  await page.getByRole('button', { name: '记录计划外活动', exact: true }).click()
  const activity = page.getByRole('dialog', { name: '记录计划外活动' })
  await activity.getByLabel('活动名称', { exact: true }).fill('阅读')
  await activity.getByRole('combobox', { name: /^活动标签/ }).selectOption({ label: '用餐' })
  await activity.getByRole('button', { name: '保存', exact: true }).click()
  await page.getByRole('button', { name: '阅读', exact: true }).waitFor()

  await service.restartUninitialized('2026-11-17T14:40:00Z')
  await page.goto(service.url + '/setup')
  await page.getByRole('heading', { name: '检测到已有规划空间', exact: true }).waitFor()
  await page.getByText('初始化完成于 11月1日 09:12', { exact: true }).waitFor()
  await page.getByText('11月17日 22:40', { exact: true }).waitFor()
  const useExisting = page.getByRole('button', { name: '继续使用', exact: true })
  const samples = []
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(viewport)
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    const folder = viewport.width === 1440 ? 'candidate' : 'narrow-candidate'
    const reference = await readFile(new URL('../../.scratch/planloom-figma-ia/assets/review/' + folder
      + '/setup_变体_识别到已有规划空间.png', import.meta.url))
    await variantEvidence(info, '已有空间-' + viewport.width, await page.screenshot({ animations: 'disabled' }), reference)
    samples.push({
      width: viewport.width,
      overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      canAdopt: await useExisting.isEnabled(),
      containsOriginalPath: await page.getByText('~/Planloom/planloom.db', { exact: true }).count(),
    })
  }
  await useExisting.click()
  await page.waitForURL(/\/day\/2026-11-17$/)
  await page.getByRole('button', { name: '阅读', exact: true }).waitFor()
  expect(JSON.stringify({ samples, readAfterAdoption: await page.getByRole('button', { name: '阅读', exact: true }).count() }, null, 2) + '\n')
    .toMatchSnapshot('setup-existing-observations.json')
})

test.describe('初始化过程的真实故障恢复画板', () => {
  test.use({ debugSetup: true, initialClock: '2026-11-17T14:40:00Z' })

  test('暂停迁移、终止和真实迁移失败在双视口保留进度与恢复入口', async ({ page, service }, info) => {
    const listener = spawn(process.env.JAVA_HOME ? resolve(process.env.JAVA_HOME, 'bin/java') : 'java', [
      '--add-modules', 'jdk.jdi',
      fileURLToPath(new URL('../../server/src/test/runtime/SetupCrashBreakpoint.java', import.meta.url)),
      String(service.debugPort), 'CONCURRENT',
    ], { stdio: ['pipe', 'pipe', 'inherit'] })
    const messages = createInterface({ input: listener.stdout })[Symbol.asyncIterator]()
    const samples = [];
    try {
      await page.goto(service.url + '/setup')
      if ((await messages.next()).value !== 'ARMED') throw new Error('未能设置初始化测试断点')
      await page.getByRole('button', { name: '确认创建', exact: true }).click()
      if ((await messages.next()).value !== 'PAUSED CONCURRENT') throw new Error('未在真实迁移入口暂停')
      await page.getByRole('heading', { name: '正在初始化规划空间', exact: true }).waitFor()
      await page.getByRole('listitem').filter({ hasText: '初始化数据结构' })
        .getByText('进行中', { exact: true }).waitFor()
      samples.push(await capture('正在初始化'))
      await service.crashProcess()
    } finally {
      listener.stdin.end()
      if (listener.exitCode === null && listener.signalCode === null) listener.kill()
    }
    await service.restartUninitialized()
    await page.reload()
    await page.getByRole('button', { name: '继续初始化', exact: true }).waitFor()
    samples.push(await capture('初始化未完成（可接续）'))

    const db = new DatabaseSync(resolve(service.workspace, '..', 'Planloom', 'planloom.db'))
    try {
      db.exec('CREATE TABLE goal (id INTEGER PRIMARY KEY)')
      await page.getByRole('button', { name: '继续初始化', exact: true }).click()
      await page.getByRole('button', { name: '重试', exact: true }).waitFor()
      await page.getByText('MIGRATION_FAILED', { exact: true }).waitFor()
      samples.push(await capture('初始化失败'))
    } finally {
      db.exec('DROP TABLE goal')
      db.close()
    }
    await page.getByRole('button', { name: '重试', exact: true }).click()
    await page.waitForURL(/\/day\/2026-11-17$/)
    expect(JSON.stringify(samples, null, 2) + '\n').toMatchSnapshot('setup-recovery-visual-observations.json')

    async function capture(state: string) {
      const rows = []
      for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
        await page.setViewportSize(viewport)
        await page.evaluate(() => document.fonts.ready.then(() => undefined))
        const folder = viewport.width === 1440 ? 'candidate' : 'narrow-candidate'
        const reference = await readFile(new URL('../../.scratch/planloom-figma-ia/assets/review/' + folder
          + '/setup_变体_' + state + '.png', import.meta.url))
        await variantEvidence(info, state + '-' + viewport.width, await page.screenshot({ animations: 'disabled' }), reference)
        rows.push({ width: viewport.width, overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
          stepStatus: await page.locator('main ol li').allTextContents() })
      }
      return { state, rows }
    }
  })
})


test.describe('已有规划空间升级画板', () => {
  test.use({ debugSetup: true, initialClock: '2026-11-17T14:40:00Z' })

  test('确认升级后展示实际迁移进度与清理失败恢复提示', async ({ page, service }, info) => {
    await page.clock.setFixedTime(new Date('2026-11-17T14:40:26Z'))
    await page.goto(service.url + '/setup')
    await page.getByRole('button', { name: '确认创建', exact: true }).click()
    await page.waitForURL(/\/day\/2026-11-17$/)
    await service.restartForSchemaUpgrade()
    await page.goto(service.url + '/setup')

    const directory = resolve(service.userHome, 'Planloom')
    const samples = []
    let backup = ''
    await page.getByRole('button', { name: '确认升级并使用', exact: true }).waitFor()
    samples.push(await capture('已有规划空间需要升级'))

    try {
      await withBreakpoint('UPGRADE_PROGRESS', () => page.getByRole('button', { name: '确认升级并使用', exact: true }).click(),
        async () => {
          await page.getByRole('listitem').filter({ hasText: '迁移数据结构' })
            .getByText('进行中', { exact: true }).waitFor()
          samples.push(await capture('数据库升级中'))
          // 备份已完成时设置 macOS 文件标志，稍后的实际删除将失败。
          const name = (await readdir(directory)).find(name => /^\.planloom-upgrade-.+\.db$/.test(name))
          if (!name) throw new Error('没有找到本次升级的备份')
          backup = resolve(directory, name)
          execFileSync('chflags', ['uchg', backup])
        })
      await page.getByRole('heading', { name: '临时备份尚未清理', exact: true }).waitFor()
      samples.push(await capture('升级成功 临时备份未清理'))
    } finally {
      if (backup) execFileSync('chflags', ['nouchg', backup])
    }
    await rm(backup)
    await page.getByRole('button', { name: '重试', exact: true }).click()
    await page.waitForURL(/\/day\/2026-11-17$/)
    expect(JSON.stringify(samples, null, 2) + '\n').toMatchSnapshot('setup-upgrade-visual-observations.json')

    async function withBreakpoint(mode: string, action: () => Promise<void>, observe: () => Promise<void>) {
      const java = process.env.JAVA_HOME ? resolve(process.env.JAVA_HOME, 'bin/java') : 'java'
      const listener = spawn(java, ['--add-modules', 'jdk.jdi',
        fileURLToPath(new URL('../../server/src/test/runtime/SetupCrashBreakpoint.java', import.meta.url)),
        String(service.debugPort), mode], { stdio: ['pipe', 'pipe', 'inherit'] })
      const messages = createInterface({ input: listener.stdout })[Symbol.asyncIterator]()
      try {
        if ((await messages.next()).value !== 'ARMED') throw new Error('未能设置升级测试断点')
        await action()
        if ((await messages.next()).value !== 'PAUSED ' + mode) throw new Error('升级阶段没有暂停')
        await observe()
      } finally {
        listener.stdin.end()
      }
    }

    async function capture(state: string) {
      const rows = []
      for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
        await page.setViewportSize(viewport)
        await page.evaluate(() => document.fonts.ready.then(() => undefined))
        const referenceFolder = viewport.width === 1440 ? 'candidate' : 'narrow-candidate'
        const design = await readFile(new URL('../../.scratch/planloom-figma-ia/assets/review/' + referenceFolder
          + '/setup_变体_' + state.replace('成功 临时', '成功_临时') + '.png', import.meta.url))
        await variantEvidence(info, state + '-' + viewport.width, await page.screenshot({ animations: 'disabled' }), design)
        rows.push({
          width: viewport.width,
          overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
          heading: await page.locator('main h1').innerText(),
          stepStatus: await page.locator('main ol li').allTextContents(),
          actions: await page.locator('main button').allTextContents(),
          descriptions: (await page.locator('main p').allTextContents())
            .map(value => value.replace(/\.planloom-upgrade-[a-f0-9-]+\.db/g, '.planloom-upgrade-<id>.db')),
        })
      }
      return { state, rows }
    }
  })
})
