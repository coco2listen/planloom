import { execFileSync } from 'node:child_process'
import { cp, mkdir, readFile, readdir, readlink, realpath, rename, symlink, unlink, writeFile } from 'node:fs/promises'
import { basename, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { expect, type APIRequestContext, type Locator, type Page } from '@playwright/test'
import { parse } from 'smol-toml'
import type { InstallIntegrationsDTO, IntegrationInstallItemVO, IntegrationInstallResultVO, IntegrationStatusVO } from '../src/features/integration/types/integration'
import { prepareWorkspace, test } from './isolated-server'
import { stageInstallerFiles } from './integration-fixture'

test('从空规划空间读取未知的 AI 集成状态，且安装器不可用与渠道拒绝使用正式错误', async ({ request, service }) => {
  const origin = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin' }
  const status = await request.get(service.url + '/api/integrations', { headers: origin })
  const token = (await request.storageState()).cookies.find(cookie => cookie.name === 'XSRF-TOKEN')
  if (!token) throw new Error('读取未设置 Web CSRF Cookie')
  const web = { ...origin, 'X-XSRF-TOKEN': decodeURIComponent(token.value) }
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const data = { directory: service.userHome + '/project', items: [{ client: 'CODEX', kind: 'MCP' }] }
  const unavailable = await request.post(service.url + '/api/integrations/install', { data, headers: web })
  const mcpGet = await request.get(service.url + '/api/integrations', { headers: mcp })
  const mcpPost = await request.post(service.url + '/api/integrations/install', { data, headers: mcp })
  const body = await status.json() as { code: string; data?: IntegrationStatusVO }
  const sample = {
    health: (await service.health()).status,
    directory: body.data?.directory,
    recordedDirectory: body.data?.recordedDirectory,
    read: [status.status(), body.code, body.data?.clients?.map(
      ({ client, program, compatibility, mcp, skills }) => [
        client, program, compatibility, mcp['state'], mcp['checkFailure'], skills['state'],
        skills['installedCount'], skills['expectedCount'], skills['checkFailure'],
      ])],
    unavailable: [unavailable.status(), (await unavailable.json()).code],
    mcpRead: [mcpGet.status(), (await mcpGet.json()).code],
    mcpWrite: [mcpPost.status(), (await mcpPost.json()).code],
  }
  expect(JSON.stringify(sample, null, 2) + '\n').toMatchSnapshot('integration-http-unavailable.json')
})

const isolatedSecret = 'isolated-client-secret'
const getStatus = (request: APIRequestContext, url: string, directory?: string) => request.get(url + '/api/integrations', {
  params: directory === undefined ? {} : { directory },
  headers: { 'Sec-Fetch-Site': 'same-origin' },
})
const codexSelection = { items: [{ client: 'CODEX', kind: 'MCP' }, { client: 'CODEX', kind: 'SKILL' }] }
const claudeSelection = { items: [{ client: 'CLAUDE_CODE', kind: 'MCP' }] }

type IntegrationFixture = { home: string; userHome: string; codexHome: string };

async function stageInstaller(service: IntegrationFixture) {
  const codex = '/usr/bin/true'
  const clientDirectory = resolve(service.userHome, 'clients with spaces')
  const claude = resolve(clientDirectory, 'claude')
  const mode = resolve(clientDirectory, 'mode')
  const entered = resolve(clientDirectory, 'entered')
  const release = resolve(clientDirectory, 'release')
  const project = await stageInstallerFiles(service)
  await mkdir(clientDirectory)
  await writeFile(mode, 'no-registration')
  await writeFile(claude, `#!/usr/bin/env node
const fs = require('node:fs');
const mode = fs.readFileSync(${JSON.stringify(mode)}, 'utf8');
if (mode === 'hold') {
  fs.writeFileSync(${JSON.stringify(entered)}, '');
  const timer = setInterval(() => {
    if (fs.existsSync(${JSON.stringify(release)})) clearInterval(timer);
  }, 20);
}
if (mode === 'failed') {
  console.error(${JSON.stringify(isolatedSecret)});
  process.exit(2);
}
if (mode === 'install') {
  const args = process.argv.slice(2);
  const command = args.indexOf('--');
  if (args.slice(0, 7).join(' ') !== 'mcp add --scope project --transport stdio planloom') process.exit(3);
  fs.writeFileSync('.mcp.json', JSON.stringify({ mcpServers: { planloom: {
    type: 'stdio',
    command: args[command + 1],
    args: args.slice(command + 2),
    env: { PLANLOOM_HOME: args[args.indexOf('--env') + 1].slice('PLANLOOM_HOME='.length) },
  } } }));
}
`, { mode: 0o700 })
  await writeFile(resolve(service.home, 'integration-programs.json'), JSON.stringify({ node: process.execPath, codex, claude }))
  const codexConfig = resolve(service.codexHome, 'config.toml')
  await writeFile(codexConfig, 'approval_policy = "on-request"\n')
  return { mode, entered, release, project, codexConfig }
}

async function webInstall(request: APIRequestContext, url: string) {
  await getStatus(request, url)
  const token = (await request.storageState()).cookies.find(cookie => cookie.name === 'XSRF-TOKEN')
  if (!token) throw new Error('缺少 Web CSRF Cookie')
  const headers = { Origin: url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(token.value) }
  return (data: object) => request.post(url + '/api/integrations/install', { data, headers })
}

function summarize(results: IntegrationInstallResultVO) {
  return results.items.map(item => ({
    item: item.client + ' ' + item.kind,
    outcome: item.outcome,
    failure: item.failure?.code,
    conflict: item.conflict,
  }))
}

function statuses(data: IntegrationStatusVO) {
  return data.clients.map(item => ({
    client: item.client, compatibility: item.compatibility, mcp: item.mcp.state, skills: item.skills.state,
    installed: [item.skills.installedCount, item.skills.expectedCount],
  }))
}

test('真实安装器通过打包 JAR 返回实际安装结果并拒绝第二个安装请求和非法选择', async ({ request, service }) => {
  const fixture = await stageInstaller(service)
  const install = await webInstall(request, service.url)
  const good = await install({ ...codexSelection, directory: fixture.project })
  const success = (await good.json()).data as IntegrationInstallResultVO
  const duplicate = await install({ directory: fixture.project, items: [codexSelection.items[0], codexSelection.items[0]] })
  const extraField = await install({ directory: fixture.project, items: [{ client: 'CODEX', kind: 'MCP', path: '/bin/sh' }] })
  const numeric = await install({ directory: fixture.project, items: [{ client: 0, kind: 'MCP' }] })

  const validation = await getStatus(request, service.url, '../relative')
  const missingDirectory = await install({ ...codexSelection, directory: resolve(fixture.project, 'missing') })
  await writeFile(fixture.mode, 'hold')
  const first = install({ ...claudeSelection, directory: fixture.project })
  let second
  try {
    const deadline = Date.now() + 4_000;
    while (await readFile(fixture.entered).then(() => false, () => true)) {
      if (Date.now() >= deadline) throw new Error('并发验收等待客户端安装入口超时');
      await delay(25);
    }
    second = await install({ ...claudeSelection, directory: fixture.project })
  } finally {
    await writeFile(fixture.release, '')
  }
  const completed = await first
  const read = await getStatus(request, service.url)
  expect(JSON.stringify({
    installed: [good.status(), summarize(success)],
    actual: statuses((await read.json()).data as IntegrationStatusVO),
    validation: [validation.status(), (await validation.json()).code],
    missingDirectory: [missingDirectory.status(), (await missingDirectory.json()).code],
    duplicate: [duplicate.status(), (await duplicate.json()).code],
    extraField: [extraField.status(), (await extraField.json()).code],
    numeric: [numeric.status(), (await numeric.json()).code],
    concurrent: [second.status(), (await second.json()).code],
    first: [completed.status(), summarize((await completed.json()).data as IntegrationInstallResultVO)],
  }, null, 2) + '\n').toMatchSnapshot('integration-http-install.json')
})

test('打包 JAR 拒绝损坏安装回执并允许立即重试，只返回有效请求项', async ({ request, service }) => {
  const { project } = await stageInstaller(service)
  const installer = resolve(service.home, 'local/dist/planloom-integrations.js')
  await unlink(installer)
  await writeFile(installer, 'process.stdout.write("{")')
  const install = await webInstall(request, service.url)
  const data = { ...codexSelection, directory: project }
  const status = await getStatus(request, service.url, project)
  const broken = await install(data)

  const mixed = {
    status: null,
    items: [
      { client: 'CODEX', kind: 'MCP', outcome: 'INSTALLED' },
      { client: 'CODEX', kind: 'SKILL', outcome: 'FAILED' },
      { client: 'CLAUDE_CODE', kind: 'MCP', outcome: 'INSTALLED' },
    ],
  }
  await writeFile(installer, 'process.stdout.write(' + JSON.stringify(JSON.stringify(mixed)) + ')')
  const retried = await install(data)
  const before = await status.json() as { data: IntegrationStatusVO }
  expect(JSON.stringify({
    status: [status.status(), before.data.clients.map(({ client, mcp, skills }) =>
      [client, mcp.state, mcp.checkFailure, skills.state, skills.checkFailure])],
    broken: [broken.status(), (await broken.json()).code],
    retried: [retried.status(), summarize((await retried.json()).data)],
  }, null, 2) + '\n').toMatchSnapshot('integration-http-receipt.json')
})

test('回车和失焦自动检查目录，过期响应无法覆盖最新目录', async ({ page, service }) => {
  const fixture = await stageInstaller(service)
  await openIntegration(page, service.url)
  const panel = page.getByRole('region', { name: 'AI 集成', exact: true })
  const directory = panel.getByRole('textbox', { name: '项目目录' })
  const edit = panel.getByRole('button', { name: /^编辑项目目录/ })
  const requests: string[] = []
  const late = Promise.withResolvers<{ status: number; code: string }>()
  const release = Promise.withResolvers<void>()
  const finished = Promise.withResolvers<void>()
  await page.route(url => url.pathname === '/api/integrations' && url.searchParams.has('directory'), async route => {
    const input = new URL(route.request().url()).searchParams.get('directory')!
    requests.push(input.replace(service.userHome, '~'))
    if (input !== '过期的相对路径') return route.continue()
    const response = await route.fetch({ headers: { ...route.request().headers(), 'Sec-Fetch-Site': 'same-origin' } })
    late.resolve({ status: response.status(), code: (await response.json()).code })
    await release.promise
    await route.fulfill({ response })
    finished.resolve()
  })
  const buttons = panel.getByRole('button', { name: /^(?:重新)?安装 .* 集成$/ })
  async function capture() {
    return {
      invalid: await directory.count() ? await directory.getAttribute('aria-invalid') : null,
      clients: await panel.getByRole('heading', { level: 3 }).allTextContents(),
      installation: await buttons.evaluateAll(items => items.map(item => (item as HTMLButtonElement).disabled)),
      feedback: await panel.locator('.integration-directory-feedback').allTextContents(),
    }
  }
  try {
    await edit.press('Enter')
    await directory.fill(fixture.project)
    await directory.press('Enter')
    await edit.waitFor()
    const available = await capture()
    const shownPath = (await edit.innerText()).replace(basename(service.userHome), '临时目录')
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: service.url })
    await panel.getByRole('button', { name: '复制完整项目目录' }).click()
    const copiedPath = (await page.evaluate(() => navigator.clipboard.readText())).replace(service.userHome, '~')
    await edit.press('Enter')
    const initialEdit = (await directory.inputValue()).replace(service.userHome, '~')
    await directory.fill('相对路径')
    const editing = await capture()
    await directory.press('Enter')
    await panel.getByText('需绝对路径', { exact: true }).waitFor()
    const invalid = await capture()
    await directory.fill('过期的相对路径')
    await directory.press('Enter')
    const lateReply = await late.promise
    const checking = await capture()
    await directory.fill(fixture.project)
    await directory.press('Shift+Tab')
    await edit.waitFor()
    release.resolve()
    await finished.promise
    expect(JSON.stringify({
      available, shownPath, copiedPath, initialEdit, editing, invalid, checking, lateReply, afterLateReply: await capture(), requests,
      recordedDirectory: (await (await getStatus(page.request, service.url)).json()).data.recordedDirectory,
    }, null, 2) + '\n').toMatchSnapshot('integration-directory-check.json')
  } finally {
    release.resolve()
  }
})

test('单行安装期间仅该行显示进度，详情可展开，读回成功后显示一次 Toast', async ({ page, service }) => {
  const fixture = await stageInstaller(service)
  await writeFile(fixture.codexConfig, '[projects.' + JSON.stringify(fixture.project) + ']\ntrust_level = "trusted"\n')
  await openIntegration(page, service.url)
  await checkDirectory(page, fixture.project)
  const request = Promise.withResolvers<unknown>()
  const release = Promise.withResolvers<void>()
  await page.route('**/api/integrations/install', async route => {
    request.resolve(route.request().postDataJSON())
    await release.promise
    await route.continue()
  })
  const codex = page.getByRole('region', { name: 'Codex', exact: true })
  try {
    await codex.getByRole('button', { name: '安装 Codex 集成' }).click()
    const sent = await request.promise
    await codex.getByRole('button', { name: '安装中…' }).waitFor()
    const pending = {
      codex: await codex.ariaSnapshot(),
      otherClientDisabled: await page.getByRole('button', { name: '安装 Claude Code 集成' }).isDisabled(),
      inputDisabled: await page.getByRole('button', { name: /^编辑项目目录/ }).isDisabled(),
    }
    const openDiagnostics = codex.getByRole('button', { name: '查看 Codex 集成诊断' })
    await openDiagnostics.press('Enter')
    const diagnostics = page.getByRole('dialog', { name: 'Codex 集成诊断' })
    const details = await diagnostics.ariaSnapshot()
    await diagnostics.getByRole('button', { name: '关闭' }).click()
    release.resolve()
    await codex.getByRole('button', { name: '重新安装 Codex 集成' }).waitFor()
    const toast = page.getByRole('status').filter({ hasText: '已安装 Codex 的 MCP 与 Skill' })
    await toast.waitFor()
    expect(JSON.stringify({
      request: sent, pending: { ...pending, details }, result: await codex.ariaSnapshot(), toast: await toast.allTextContents(),
      recorded: (await (await getStatus(page.request, service.url)).json()).data.recordedDirectory.displayPath,
    }, null, 2).replaceAll(service.userHome, '~') + '\n').toMatchSnapshot('integration-single-install.json')
  } finally {
    release.resolve()
  }
})

test('分别安装两个客户端，逐次打开结果，仅重试各自明确失败的子项', async ({ page, service }) => {
  const fixture = await stageInstaller(service)
  await openIntegration(page, service.url)
  await checkDirectory(page, fixture.project)
  const starting = (await (await getStatus(page.request, service.url, fixture.project)).json()).data as IntegrationStatusVO
  const status = { ...starting, recordedDirectory: starting.directory }
  const codexStatus = status.clients.find(client => client.client === 'CODEX')!
  const claudeStatus = status.clients.find(client => client.client === 'CLAUDE_CODE')!
  const requests: InstallIntegrationsDTO[] = []
  const entered = [Promise.withResolvers<void>(), Promise.withResolvers<void>()]
  const release = [Promise.withResolvers<void>(), Promise.withResolvers<void>()]
  await page.route('**/api/integrations/install', async route => {
    const input = route.request().postDataJSON() as InstallIntegrationsDTO
    const index = requests.push(input) - 1
    entered[index]?.resolve()
    await release[index]?.promise
    const failed = { outcome: 'FAILED', failure: { code: 'EXECUTION_FAILED' } } as const
    let items: IntegrationInstallItemVO[]
    if (index === 0) {
      codexStatus.mcp.state = 'INSTALLED'
      items = [{ client: 'CODEX', kind: 'MCP', outcome: 'INSTALLED' }, { client: 'CODEX', kind: 'SKILL', ...failed }]
    } else if (index === 1) {
      claudeStatus.skills.state = 'UNKNOWN'
      items = [{ client: 'CLAUDE_CODE', kind: 'MCP', ...failed }]
    } else if (index === 2) {
      codexStatus.skills.state = 'INSTALLED'
      codexStatus.skills.installedCount = codexStatus.skills.expectedCount
      items = [{ client: 'CODEX', kind: 'SKILL', outcome: 'INSTALLED' }]
    } else {
      claudeStatus.mcp.state = 'INSTALLED'
      items = [{ client: 'CLAUDE_CODE', kind: 'MCP', outcome: 'INSTALLED' }]
    }
    await route.fulfill({ json: { code: 'SUCCESS', message: '成功', data: { items, status } } })
  })
  const panel = page.getByRole('region', { name: 'AI 集成', exact: true })
  const codex = panel.getByRole('region', { name: 'Codex', exact: true })
  const claude = panel.getByRole('region', { name: 'Claude Code', exact: true })
  const codexInstall = codex.getByRole('button', { name: '安装 Codex 集成' })
  const claudeInstall = claude.getByRole('button', { name: '安装 Claude Code 集成' })
  const dialog = page.getByRole('alertdialog')
  try {
    await codexInstall.click()
    await entered[0].promise
    await codex.getByRole('button', { name: '安装中…' }).waitFor()
    const first = { requests: requests.length, otherClientDisabled: await claudeInstall.isDisabled() }
    release[0].resolve()
    await dialog.waitFor()
    const codexFailure = await dialog.ariaSnapshot()
    await dialog.getByRole('button', { name: '关闭' }).click()

    await claudeInstall.click()
    await entered[1].promise
    await claude.getByRole('button', { name: '安装中…' }).waitFor()
    const second = { requests: requests.length, codex: await codex.ariaSnapshot() }
    release[1].resolve()
    await dialog.waitFor()
    const claudeFailure = await dialog.ariaSnapshot()
    await dialog.getByRole('button', { name: '关闭' }).click()

    await codex.getByRole('button', { name: '部分失败' }).click()
    await dialog.getByRole('button', { name: '重试' }).click()
    await codex.getByRole('button', { name: '重新安装 Codex 集成' }).waitFor()
    await claude.getByRole('button', { name: '部分失败' }).click()
    await dialog.getByRole('button', { name: '重试' }).click()
    await claude.getByRole('button', { name: '结果待核实' }).waitFor()
    const toast = page.getByRole('status').filter({ hasText: '已安装 Claude Code 的 MCP' })
    await toast.waitFor()
    expect(JSON.stringify({
      first, second, codexFailure, claudeFailure, requests,
      outcome: [await codex.ariaSnapshot(), await claude.ariaSnapshot()],
      toasts: await page.locator('.ui-toast').allTextContents(),
    }, null, 2).replaceAll(service.userHome, '~') + '\n').toMatchSnapshot('integration-install-retry.json')
  } finally {
    for (const gate of release) gate.resolve()
  }
})

test('冲突、待核实和无法确认显示对应弹窗，保留既有配置', async ({ page, service }) => {
  const fixture = await stageInstaller(service)
  const configBefore = await readFile(fixture.codexConfig)
  const projectCodex = resolve(fixture.project, '.codex')
  const conflictConfig = '[mcp_servers.planloom]\ncommand = "/opt/homebrew/bin/other-mcp"\n' +
    '[mcp_servers.planloom.env]\nPRIVATE_VALUE = "' + isolatedSecret + '"\n'
  await mkdir(projectCodex)
  await writeFile(resolve(projectCodex, 'config.toml'), conflictConfig)
  await openIntegration(page, service.url)
  await checkDirectory(page, fixture.project)
  const panel = page.getByRole('region', { name: 'AI 集成', exact: true })
  const codex = panel.getByRole('region', { name: 'Codex', exact: true })
  const claude = panel.getByRole('region', { name: 'Claude Code', exact: true })
  const dialog = page.getByRole('alertdialog')
  const diagnostic = page.getByRole('dialog', { name: 'Claude Code 诊断', exact: true })
  const compatibilityTrigger = claude.getByRole('button', { name: '兼容性未验证', exact: true })
  await compatibilityTrigger.hover()
  await diagnostic.waitFor()
  const compatibility = (await compatibilityTrigger.innerText()).trim()
  await page.keyboard.press('Escape')
  await diagnostic.waitFor({ state: 'hidden' })
  await codex.getByRole('button', { name: '有冲突' }).click()
  const conflict = await dialog.ariaSnapshot()
  await dialog.getByRole('button', { name: '关闭' }).click()

  const partialReplies = ['CODEX', 'CLAUDE_CODE'].map(client => page.waitForResponse(response =>
    response.url().endsWith('/api/integrations/install') && response.request().postDataJSON().items[0].client === client))
  await codex.getByRole('button', { name: '安装 Codex 集成' }).click()
  await partialReplies[0]
  // 用协议回执覆盖待核实弹窗。无注册的暂存命令由 HTTP 测试验证为执行失败。
  await page.route('**/api/integrations/install', async route => {
    const response = await route.fetch()
    const body = await response.json()
    const mcp = body.data.items.find((item: IntegrationInstallItemVO) => item.kind === 'MCP')
    mcp.outcome = 'UNCONFIRMED'
    delete mcp.failure
    await route.fulfill({ response, json: body })
  }, { times: 1 })
  await claude.getByRole('button', { name: '安装 Claude Code 集成' }).click()
  const responses = await Promise.all(partialReplies)
  const responseTexts = await Promise.all(responses.map(response => response.text()))
  const partial = responseTexts.map((text, index) => {
    const body = JSON.parse(text).data as IntegrationInstallResultVO
    return [responses[index].status(), summarize(body), statuses(body.status)]
  })
  await claude.getByRole('button', { name: '结果待核实' }).click()
  const unconfirmed = await dialog.ariaSnapshot()
  await dialog.getByRole('button', { name: '重新检查' }).click()
  const install = claude.getByRole('button', { name: '安装 Claude Code 集成' })
  await install.waitFor()

  await writeFile(fixture.mode, 'failed')
  const reply = page.waitForResponse(response => response.url().endsWith('/api/integrations/install'))
  await install.click()
  const failed = await reply
  const failedText = await failed.text()
  await dialog.waitFor()
  const failure = await dialog.ariaSnapshot()
  await dialog.getByRole('button', { name: '关闭' }).click()
  await claude.getByRole('button', { name: '部分失败' }).click()
  const persistentFailure = await dialog.ariaSnapshot()
  await dialog.getByRole('button', { name: '关闭' }).click()

  const otherProject = resolve(service.userHome, '另一个项目')
  await mkdir(otherProject)
  const release = Promise.withResolvers<void>()
  await page.route(url => url.searchParams.get('directory') === otherProject, async route => {
    await release.promise
    await route.continue()
  })
  let failureAfterEdit: string
  let directoryAfterEdit: string
  try {
    await panel.getByRole('button', { name: /^编辑项目目录/ }).click()
    await panel.getByRole('textbox', { name: '项目目录' }).fill(otherProject)
    await claude.getByRole('button', { name: '部分失败' }).click()
    await dialog.waitFor()
    release.resolve()
    // 模态会把设置页移出可访问性树，等目录读回时直接检查后台 DOM。
    await page.locator('.integration-directory-row button.integration-directory-path')
      .filter({ hasText: /\/另一个项目$/ }).waitFor({ state: 'attached' })
    failureAfterEdit = await dialog.ariaSnapshot()
    await dialog.getByRole('button', { name: '关闭' }).click()
    directoryAfterEdit = (await panel.getByRole('button', { name: /^编辑项目目录 .*\/另一个项目$/ }).innerText())
      .replace(basename(service.userHome), '临时目录')
  } finally {
    release.resolve()
  }

  await writeFile(resolve(fixture.project, '.mcp.json'), '{')
  await page.reload()
  await claude.getByRole('button', { name: '无法确认' }).click()
  const unknown = await dialog.ariaSnapshot()
  await dialog.getByRole('button', { name: '关闭' }).click()
  await compatibilityTrigger.click()
  await diagnostic.waitFor()
  const details = await diagnostic.ariaSnapshot()
  expect(JSON.stringify({
    compatibility, conflict, partial, unconfirmed,
    failed: [failed.status(), summarize(JSON.parse(failedText).data as IntegrationInstallResultVO)],
    failure, persistentFailure, failureAfterEdit, directoryAfterEdit, unknown, details,
    projectConfigPreserved: conflictConfig === await readFile(resolve(projectCodex, 'config.toml'), 'utf8'),
    userConfigPreserved: configBefore.equals(await readFile(fixture.codexConfig)),
    disclosure: /PRIVATE_VALUE|isolated-client-secret|mcp_servers/.test(responseTexts.join('') + failedText + await panel.innerText()),
  }, null, 2).replaceAll(service.userHome, '~') + '\n').toMatchSnapshot('integration-browser.json')
})

async function openIntegration(page: Page, url: string) {
  await prepareWorkspace(page, url, 'Asia/Shanghai', '04:00')
  await page.goto(url + '/settings')
  await page.getByRole('link', { name: 'AI 集成', exact: true }).click()
  await page.getByRole('button', { name: '查看 Codex 集成诊断', exact: true }).waitFor()
}

async function checkDirectory(page: Page, directory: string) {
  const edit = page.getByRole('button', { name: /^编辑项目目录/ })
  await edit.click()
  const input = page.getByRole('textbox', { name: '项目目录' })
  await input.fill(directory)
  await input.press('Enter')
  await edit.waitFor()
}

async function readCodexRelease(page: Page) {
  await page.getByRole('button', { name: '查看 Codex 集成诊断', exact: true }).click()
  const details = page.getByRole('dialog', { name: 'Codex 集成诊断', exact: true })
  const release = await details.getByRole('definition').filter({ hasText: /^Planloom / }).textContent()
  await details.getByRole('button', { name: '关闭', exact: true }).click()
  await details.waitFor({ state: 'hidden' })
  return release
}

test('从设置页单独安装和重装 Codex，分别核对待信任、发行包切换与重复安装', async ({ page, service }) => {
  const fixture = await stageInstaller(service)
  const app = service.home
  const source = resolve(app, 'current')
  const reference = 'goal-planning/references/planloom.md'
  const claudeConfig = resolve(fixture.project, '.mcp.json')
  const claudeBytes = '{"mcpServers":{"personal":{"command":"other"}}}\n'
  await writeFile(claudeConfig, claudeBytes)
  const first = resolve(app, '.program-old')
  const next = resolve(app, '.program-new')
  await mkdir(first)
  await mkdir(next)
  await rename(resolve(app, 'skills'), resolve(first, 'skills'))
  await cp(resolve(first, 'skills'), resolve(next, 'skills'), { recursive: true })
  for (const [directory, version, content] of [
    [first, '0.0.1-local.old', '旧发行包参考'], [next, '0.0.1-local.new', '新发行包参考'],
  ]) {
    const manifest = resolve(directory, 'MANIFEST.MF')
    await writeFile(manifest, `Manifest-Version: 1.0\nImplementation-Version: ${version}\n`)
    const jar = process.env.JAVA_HOME ? resolve(process.env.JAVA_HOME, 'bin/jar') : 'jar'
    execFileSync(jar, ['--create', '--file', resolve(directory, 'server.jar'), '--manifest', manifest])
    await writeFile(resolve(directory, 'skills', reference), content)
  }
  await symlink('current/server.jar', resolve(app, 'server.jar'))
  await symlink('current/skills', resolve(app, 'skills'))

  await openIntegration(page, service.url)
  const panel = page.getByRole('region', { name: 'AI 集成', exact: true })
  const feedback = panel.locator('.integration-project-meta')
  const version = feedback.getByRole('status', { name: '安装来源' })
  const retryVersion = feedback.getByRole('button', { name: '重新检查安装来源' })
  const unavailable = { message: await version.textContent(), retry: await retryVersion.isEnabled() }
  await symlink('.program-old', source)
  const checkedVersion = page.waitForResponse(response => new URL(response.url()).pathname === '/api/integrations'
    && response.request().method() === 'GET')
  await retryVersion.click()
  const checked = await checkedVersion
  await retryVersion.waitFor({ state: 'hidden' })
  const recovered = {
    http: checked.status(),
    display: await readCodexRelease(page),
    inlineVersion: await panel.getByText(/^Planloom /).count(),
    inlineRetry: await retryVersion.count(),
    inlineFeedbackHeight: await feedback.evaluate(element => element.getBoundingClientRect().height),
  }
  await checkDirectory(page, fixture.project)
  const codex = panel.getByRole('region', { name: 'Codex', exact: true })
  const install = page.waitForResponse(response => response.url().endsWith('/api/integrations/install'))
  await codex.getByRole('button', { name: '安装 Codex 集成' }).click()
  const reply = (await (await install).json()).data as IntegrationInstallResultVO
  const installedReference = resolve(fixture.project, '.agents/skills', reference)
  const trustBadge = codex.getByRole('button', { name: '待信任目录' })
  await trustBadge.click()
  const dialog = page.getByRole('alertdialog')
  const waiting = await dialog.ariaSnapshot()
  await dialog.getByRole('button', { name: '关闭' }).click()
  const initial = { display: await readCodexRelease(page), receipt: reply.status.releaseVersion, reference: await readFile(installedReference, 'utf8'),
    result: summarize(reply), waiting }
  await writeFile(fixture.codexConfig, '[projects.' + JSON.stringify(fixture.project) + ']\ntrust_level = "trusted"\n')

  const worktree = resolve(service.userHome, 'working-tree')
  await mkdir(resolve(worktree, 'skills/goal-planning/references'), { recursive: true })
  await writeFile(resolve(worktree, 'skills', reference), '工作树参考')
  await page.reload()
  await codex.getByRole('button', { name: '重新安装 Codex 集成' }).waitFor()
  const withWorktree = { display: await readCodexRelease(page), reference: await readFile(installedReference, 'utf8') }

  const pending = resolve(app, 'pending')
  await symlink('.program-new', pending)
  await rename(pending, source)
  await page.reload()
  await codex.getByRole('button', { name: '重新安装 Codex 集成' }).waitFor()
  const reinstall = codex.getByRole('button', { name: '重新安装 Codex 集成' })
  const projectMcp = resolve(fixture.project, '.codex/config.toml')
  const configBefore = await readFile(projectMcp)
  async function revalidate() {
    const entry = page.waitForResponse(response => response.url().endsWith('/api/integrations/install'))
    await reinstall.click()
    const response = await (await entry).json()
    const result = response.data as IntegrationInstallResultVO
    await reinstall.waitFor()
    return { display: await readCodexRelease(page), reference: await readFile(installedReference, 'utf8'), result: summarize(result) }
  }
  const switched = await revalidate()
  const repeated = await revalidate()
  const layout = []
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 })
    layout.push({ width, overflow: await panel.evaluate(node => node.scrollWidth - node.clientWidth) })
  }
  expect(JSON.stringify({ unavailable, recovered, initial, withWorktree, switched, repeated,
    codexRegistrationStable: configBefore.equals(await readFile(projectMcp)), claudeConfigStable: claudeBytes === await readFile(claudeConfig, 'utf8'),
    layout,
  }, null, 2).replaceAll(service.userHome, '~') + '\n')
    .toMatchSnapshot('integration-release-source.json')
})

test('Codex 写入后显示待信任，重新检查已信任目录，两个视口无横向溢出', async ({ page, service }, info) => {
  const fixture = await stageInstaller(service)
  await openIntegration(page, service.url)
  await checkDirectory(page, fixture.project)
  const codex = page.getByRole('region', { name: 'Codex', exact: true })
  await codex.getByRole('button', { name: '安装 Codex 集成' }).click()
  const trust = codex.getByRole('button', { name: '待信任目录' })
  await trust.click()
  const dialog = page.getByRole('alertdialog')
  const before = await dialog.ariaSnapshot()
  const toast = page.locator('.ui-toast')
  await toast.waitFor()
  const feedback = await toast.textContent()
  const measured = []
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(viewport)
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    await info.attach('目录待信任-' + viewport.width, { body: await page.screenshot({
      animations: 'disabled', path: info.outputPath('目录待信任-' + viewport.width + '.png'),
      style: '.integration-directory-path { color: transparent }',
    }), contentType: 'image/png' })
    measured.push({
      viewport,
      horizontalOverflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    })
  }
  await writeFile(fixture.codexConfig, '[projects.' + JSON.stringify(fixture.project) + ']\ntrust_level = "trusted"\n')
  await dialog.getByRole('button', { name: '重新检查' }).click()
  await codex.getByRole('button', { name: '重新安装 Codex 集成' }).waitFor()
  await codex.getByRole('button', { name: '查看 Codex 集成诊断' }).click()
  const details = page.getByRole('dialog', { name: 'Codex 集成诊断' })
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: service.url })
  await details.getByRole('button', { name: '复制Skill 目录' }).click()
  await details.getByRole('status').filter({ hasText: '已复制' }).waitFor()
  const clipboard = await page.evaluate(() => navigator.clipboard.readText())
  expect(JSON.stringify({
    before, feedback, measured, after: await details.ariaSnapshot(), clipboard,
  }, null, 2).replaceAll(service.userHome, '~') + '\n').toMatchSnapshot('integration-project-page.json')
})

async function observeIntegrationInstall(page: Page, button: Locator, client: string) {
  const reply = page.waitForResponse(response => response.url().endsWith('/api/integrations/install')
    && response.request().postDataJSON().items[0].client === client)
  await button.click()
  const response = await reply
  const { data } = await response.json() as { data: IntegrationInstallResultVO }
  return {
    http: response.status(),
    selection: (response.request().postDataJSON() as InstallIntegrationsDTO).items.map(item => item.client + ' ' + item.kind),
    outcomes: summarize(data),
    source: data.status.releaseVersion,
  }
}

function installClientButton(panel: Locator, client: 'Codex' | 'Claude Code') {
  return panel.getByRole('region', { name: client, exact: true })
    .getByRole('button', { name: new RegExp('^(?:重新)?安装 ' + client + ' 集成$') })
}

test('分别安装两个客户端并更新发行版，重复操作保持项目文件稳定', async ({ page, service }) => {
  const fixture = await stageInstaller(service)
  await writeFile(fixture.mode, 'install')
  const userConfig = '[projects.' + JSON.stringify(fixture.project) + ']\ntrust_level = "trusted"\n'
  await writeFile(fixture.codexConfig, userConfig)
  const current = resolve(service.home, 'current')
  const skills = resolve(service.home, 'skills')
  const old = resolve(service.home, 'old')
  const next = resolve(service.home, 'new')
  const reference = 'goal-planning/references'
  await Promise.all([mkdir(old), mkdir(next)])
  await rename(skills, resolve(old, 'skills'))
  await cp(resolve(old, 'skills'), resolve(next, 'skills'), { recursive: true })
  for (const [directory, version, content] of [[old, '0.0.1-local.old', '旧'], [next, '0.0.1-local.new', '新']]) {
    const manifest = resolve(directory, 'MANIFEST.MF')
    await writeFile(manifest, 'Manifest-Version: 1.0\nImplementation-Version: ' + version + '\n')
    const jar = process.env.JAVA_HOME ? resolve(process.env.JAVA_HOME, 'bin/jar') : 'jar'
    execFileSync(jar, ['--create', '--file', resolve(directory, 'server.jar'), '--manifest', manifest])
    await writeFile(resolve(directory, 'skills/goal-planning/SKILL.md'), content + '入口\n')
    await writeFile(resolve(directory, 'skills', reference, 'planloom.md'), content + '参考\n')
  }
  await mkdir(resolve(old, 'skills/archived-planloom'))
  await writeFile(resolve(old, 'skills/archived-planloom/SKILL.md'), '废弃 Skill\n')
  await writeFile(resolve(old, 'skills', reference, 'retired.md'), '废弃参考\n')
  await writeFile(resolve(next, 'skills', reference, 'added.md'), '新增参考\n')
  await symlink('current/skills', skills)
  await symlink('current/server.jar', resolve(service.home, 'server.jar'))
  await symlink('old', current)

  await openIntegration(page, service.url)
  await checkDirectory(page, fixture.project)
  const panel = page.getByRole('region', { name: 'AI 集成', exact: true })
  const toast = page.getByRole('status').filter({ hasText: '已安装 Claude Code 的 MCP 与 Skill' })
  const configurations = ['.codex/config.toml', '.mcp.json'].map(path => resolve(fixture.project, path))
  const configBytes = () => Promise.all(configurations.map(path => readFile(path, 'utf8')))
  const directories = ['.agents/skills', '.claude/skills'].map(path => resolve(fixture.project, path))
  const note = resolve(fixture.project, 'README.md')
  await writeFile(note, '项目文件\n')

  async function install() {
    const responses = [
      await observeIntegrationInstall(page, installClientButton(panel, 'Codex'), 'CODEX'),
      await observeIntegrationInstall(page, installClientButton(panel, 'Claude Code'), 'CLAUDE_CODE'),
    ]
    await toast.waitFor()
    const [codexConfig, claudeConfig] = await configBytes()
    const registrations = [parse(codexConfig).mcp_servers, JSON.parse(claudeConfig).mcpServers].map(servers =>
      Object.entries(servers as Record<string, { args: string[] }>).map(([name, { args }]) => [name, args[0]]))
    const files = await Promise.all(directories.map(async directory => ({
      skills: (await readdir(directory)).sort(),
      entrySource: await realpath(resolve(directory, 'goal-planning/SKILL.md')),
      entry: (await readFile(resolve(directory, 'goal-planning/SKILL.md'), 'utf8')).trim(),
      reference: (await readFile(resolve(directory, reference, 'planloom.md'), 'utf8')).trim(),
      releaseReferences: (await readdir(resolve(directory, reference))).filter(name => ['added.md', 'retired.md'].includes(name)).sort(),
    })))
    const read = await getStatus(page.request, service.url)
    const state = { source: await readCodexRelease(page), actual: statuses((await read.json()).data), registrations, files }
    return { responses, state }
  }

  const clean = (await readdir(fixture.project)).sort()
  const initial = await install()
  const previous = await configBytes()
  const incoming = resolve(service.home, 'incoming')
  await symlink('new', incoming)
  await rename(incoming, current)
  await page.reload()
  const updated = await install()
  const updatedBytes = await configBytes()
  const repeat = await install()
  const repeatBytes = await configBytes()

  expect(JSON.stringify({
    clean, initial, updated, repeat: repeat.responses,
    repeatedStateStable: JSON.stringify(repeat.state) === JSON.stringify(updated.state),
    configStableAcrossUpgrade: previous.map((bytes, index) => bytes === updatedBytes[index]),
    configStableAfterRepeat: updatedBytes.map((bytes, index) => bytes === repeatBytes[index]),
    note: await readFile(note, 'utf8'),
    userConfigPreserved: await readFile(fixture.codexConfig, 'utf8') === userConfig,
  }, null, 2).replaceAll(service.userHome, '~') + '\n').toMatchSnapshot('integration-all-install.json')
})

test('逐客户端安装的一项明确失败后，重试只恢复这一项，成功项与冲突项保持原样', async ({ page, service }) => {
  const fixture = await stageInstaller(service)
  await writeFile(fixture.mode, 'failed')
  const codexPath = resolve(fixture.project, '.codex/config.toml')
  await mkdir(resolve(fixture.project, '.codex'))
  const conflict = '[mcp_servers.planloom]\ncommand = "/usr/bin/false"\n'
  await writeFile(codexPath, conflict)
  const claudePath = resolve(fixture.project, '.mcp.json')
  const thirdParty = '"other": { "command": "/usr/bin/false" }'
  const preservedRoot = '"keep": "value"'
  const initialClaude = '{ "mcpServers": { ' + thirdParty + ' }, ' + preservedRoot + ' }\n'
  await writeFile(claudePath, initialClaude)
  const userConfig = await readFile(fixture.codexConfig)

  await openIntegration(page, service.url)
  await checkDirectory(page, fixture.project)
  const panel = page.getByRole('region', { name: 'AI 集成', exact: true })
  const codex = panel.getByRole('region', { name: 'Codex', exact: true })
  const claude = panel.getByRole('region', { name: 'Claude Code', exact: true })
  const dialog = page.getByRole('alertdialog')
  const requests: string[][] = []
  page.on('request', request => {
    if (request.url().endsWith('/api/integrations/install')) {
      const { items } = request.postDataJSON() as InstallIntegrationsDTO
      requests.push(items.map(item => item.client + ' ' + item.kind))
    }
  })
  const initial = [
    await observeIntegrationInstall(page, installClientButton(panel, 'Codex'), 'CODEX'),
    await observeIntegrationInstall(page, installClientButton(panel, 'Claude Code'), 'CLAUDE_CODE'),
  ]
  await dialog.waitFor()
  const failure = await dialog.ariaSnapshot()
  const skills = () => Promise.all(['.agents', '.claude'].map(async client => {
    const path = resolve(fixture.project, client, 'skills')
    return Promise.all((await readdir(path)).sort().map(async name => [name, await readlink(resolve(path, name))]))
  }))
  const successful = await skills()
  const unchangedAfterFailure = await readFile(claudePath, 'utf8') === initialClaude
  await writeFile(fixture.mode, 'install')
  const retry = [await observeIntegrationInstall(page, dialog.getByRole('button', { name: '重试' }), 'CLAUDE_CODE')]
  await claude.getByRole('button', { name: '重新安装 Claude Code 集成' }).waitFor()
  await codex.getByRole('button', { name: '有冲突' }).click()
  const existingConflict = await dialog.ariaSnapshot()
  const read = await getStatus(page.request, service.url)
  const updatedClaude = await readFile(claudePath, 'utf8')
  expect(JSON.stringify({
    initial, failure, unchangedAfterFailure, existingConflict, retry, requests, actual: statuses((await read.json()).data),
    skills: await skills(),
    successfulSkillsPreserved: JSON.stringify(successful) === JSON.stringify(await skills()),
    conflictingConfigPreserved: await readFile(codexPath, 'utf8') === conflict,
    unrelatedConfigPreserved: updatedClaude.includes(thirdParty) && updatedClaude.includes(preservedRoot),
    userConfigPreserved: userConfig.equals(await readFile(fixture.codexConfig)),
  }, null, 2).replaceAll(service.userHome, '~') + '\n').toMatchSnapshot('integration-all-retry.json')
})
