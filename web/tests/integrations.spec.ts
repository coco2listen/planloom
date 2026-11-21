import { cp, mkdir, readFile, symlink, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { expect, type APIRequestContext, type Page } from '@playwright/test'
import type { IntegrationInstallResultVO, IntegrationStatusVO } from '../src/features/integration/types/integration'
import { test } from './isolated-server'

test('初始化前可实时读取未知的 AI 集成状态，且安装器不可用与渠道拒绝使用正式错误', async ({ request, service }) => {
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
    initialized: (await service.health()).initialized,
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

const installerEntry = process.env.PLANLOOM_TEST_INSTALLER
  ?? fileURLToPath(new URL('../../local/dist/planloom-integrations.js', import.meta.url))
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
  const dist = resolve(service.home, 'local', 'dist')
  const project = resolve(service.userHome, '项目 & 对话')
  await mkdir(dist, { recursive: true })
  await mkdir(clientDirectory)
  await mkdir(project)
  for (const name of ['planloom-integrations.js', 'planloom-mcp.js']) {
    await symlink(name === 'planloom-integrations.js' ? installerEntry : resolve(dirname(installerEntry), name), resolve(dist, name))
  }
  await writeFile(resolve(service.home, 'local/package.json'), '{"type":"module"}')
  await cp(new URL('../../skills', import.meta.url), resolve(service.home, 'skills'), { recursive: true })
  await writeFile(mode, 'unconfirmed')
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

test('浏览器安装分别显示真实冲突、成功、结果待核实和失败，并保留既有 Codex 配置', async ({ page, service }) => {
  const fixture = await stageInstaller(service)
  const configBefore = await readFile(fixture.codexConfig)
  const projectCodex = resolve(fixture.project, '.codex')
  const conflictConfig = '[mcp_servers.planloom]\ncommand = "/opt/homebrew/bin/other-mcp"\n' +
    '[mcp_servers.planloom.env]\nPRIVATE_VALUE = "' + isolatedSecret + '"\n'
  await mkdir(projectCodex)
  await writeFile(resolve(projectCodex, 'config.toml'), conflictConfig)
  await openIntegration(page, service.url)
  await checkDirectory(page, fixture.project)
  const codex = page.getByRole('region', { name: 'Codex', exact: true })
  const claude = page.getByRole('region', { name: 'Claude Code', exact: true })
  await codex.getByRole('button', { name: '处理冲突 Codex 集成' }).click()
  const conflict = await codex.getByText(/「planloom」指向/).textContent()

  let reply = page.waitForResponse(response => response.url().endsWith('/api/integrations/install'))
  await page.getByRole('button', { name: '安装全部', exact: true }).click()
  const partial = await reply
  const responseText = await partial.text()
  const partialBody = JSON.parse(responseText).data as IntegrationInstallResultVO
  await claude.getByText('结果待核实', { exact: true }).waitFor()
  const unconfirmed = await claude.getByText('安装已执行，重新读取配置时未能确认结果。').textContent()
  const panel = page.getByRole('region', { name: 'AI 集成', exact: true })
  const observed = await panel.locator('.integration-results li').allTextContents()

  await claude.getByRole('button', { name: '重新检查 Claude Code 集成' }).click()
  await claude.getByText('未注册 · 项目级配置', { exact: true }).waitFor()
  const fresh = await claude.locator('.integration-badge').allTextContents()
  await writeFile(fixture.mode, 'failed')
  reply = page.waitForResponse(response => response.url().endsWith('/api/integrations/install'))
  await claude.getByRole('button', { name: '安装 Claude Code 集成' }).click()
  const failed = await reply
  const failedText = await failed.text()
  await claude.getByText('部分安装失败', { exact: true }).waitFor()
  const failure = await claude.getByText(/执行失败。/).textContent()
  await writeFile(resolve(fixture.project, '.mcp.json'), '{')
  await page.reload()
  await claude.getByText('状态无法确认', { exact: true }).waitFor()
  await claude.getByRole('button', { name: '查看详情' }).click()
  const unknown = await claude.getByText('无法识别安装状态检查的结果。', { exact: true }).textContent()
  const confirmedSkills = await claude.getByText('已安装 2 / 2 个', { exact: true }).textContent()
  expect(JSON.stringify({
    conflict,
    partial: [partial.status(), summarize(partialBody), statuses(partialBody.status)],
    feedback: observed,
    unconfirmed,
    fresh,
    failed: [failed.status(), summarize(JSON.parse(failedText).data as IntegrationInstallResultVO)],
    failure,
    unknown,
    confirmedSkills,
    projectConfigPreserved: conflictConfig === await readFile(resolve(projectCodex, 'config.toml'), 'utf8'),
    userConfigPreserved: configBefore.equals(await readFile(fixture.codexConfig)),
    disclosure: /PRIVATE_VALUE|isolated-client-secret|mcp_servers/.test(responseText + failedText + await panel.innerText()),
  }, null, 2) + '\n').toMatchSnapshot('integration-browser.json')
})

async function openIntegration(page: Page, url: string) {
  await page.goto(url + '/setup')
  await page.getByRole('button', { name: '确认创建', exact: true }).click()
  await page.waitForURL(/\/day\//)
  await page.goto(url + '/settings')
  await page.getByRole('link', { name: 'AI 集成', exact: true }).click()
  await page.getByRole('button', { name: '安装全部', exact: true }).waitFor()
}

async function checkDirectory(page: Page, directory: string) {
  await page.getByRole('textbox', { name: '项目目录' }).fill(directory)
  await page.getByRole('button', { name: '检查目录' }).click()
}

test('项目目录显示校验、安装结果和待信任提示，两个视口无横向溢出', async ({ page, service }, info) => {
  const fixture = await stageInstaller(service)
  await openIntegration(page, service.url)
  await checkDirectory(page, '相对路径')
  const invalid = page.getByRole('alert').filter({ hasText: '请输入有效的目录绝对路径。' })
  await invalid.waitFor()
  const validation = await invalid.textContent()
  const screenshot = () => page.screenshot({
    animations: 'disabled', fullPage: true,
    // 仅遮盖每次运行变化的隔离绝对路径，保留输入框与错误样式。
    style: '.integration-project-input input:not([aria-invalid="true"]) { color: transparent }',
  })
  const narrow = { width: 1366, height: 768 }
  await page.setViewportSize(narrow)
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  expect(await screenshot()).toMatchSnapshot('integration-project-invalid.png')

  await checkDirectory(page, fixture.project)
  await page.getByText('目录可用 · ~/项目 & 对话', { exact: true }).waitFor()
  await page.getByRole('button', { name: '安装全部', exact: true }).click()
  const trust = page.getByText('Codex MCP 已写入，目录尚未受信任。请在该目录首次打开 Codex 时选择信任。')
  await trust.waitFor()
  const panel = page.getByRole('region', { name: 'AI 集成', exact: true })
  const results = await panel.locator('.integration-results li').allTextContents()
  const measured = []
  for (const viewport of [{ width: 1440, height: 900 }, narrow]) {
    await page.setViewportSize(viewport)
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    const actual = await screenshot()
    await info.attach('项目级安装-' + viewport.width, { body: actual, contentType: 'image/png' })
    expect(actual).toMatchSnapshot('integration-project-installed-' + viewport.width + '.png')
    measured.push({
      viewport,
      horizontalOverflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    })
  }
  expect(JSON.stringify({
    validation, results, trust: await trust.textContent(),
    input: (await page.getByRole('textbox', { name: '项目目录' }).inputValue()).replace(service.userHome, '~'),
    measured,
  }, null, 2) + '\n').toMatchSnapshot('integration-project-page.json')
  await writeFile(fixture.codexConfig, '[projects.' + JSON.stringify(fixture.project) + ']\ntrust_level = "trusted"\n')
  await page.getByRole('button', { name: '重新检查 Codex 集成' }).click()
  const codex = page.getByRole('region', { name: 'Codex', exact: true })
  await codex.getByText('已安装', { exact: true }).waitFor()
  expect(await codex.locator('.integration-badges').textContent()).toMatchSnapshot('integration-project-trusted.txt')
})
