import { execFileSync } from 'node:child_process'
import { cp, mkdir, readFile, readdir, readlink, rename, symlink, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { expect } from '@playwright/test'
import { stageInstallerFiles } from './integration-fixture'
import { prepareWorkspace, test } from './isolated-server'
import type { IntegrationInstallResultVO, IntegrationStatusVO } from '../src/features/integration/types/integration'
import type { Result } from '../src/types/api'

test('设置页单独安装和重装 Claude Code，读回当前发行版并提示会话内批准 MCP', async ({ browser, page, service }, info) => {
  const project = await stageInstallerFiles(service)
  const claude = resolve(service.userHome, 'claude-fixture')
  await writeFile(claude, `#!/usr/bin/env node
const fs = require('node:fs');
const args = process.argv.slice(2);
if (args.slice(0, 7).join(' ') !== 'mcp add --scope project --transport stdio planloom') process.exit(3);
const split = args.indexOf('--');
fs.writeFileSync('.mcp.json', JSON.stringify({mcpServers:{planloom:{
  type: 'stdio', command: args[split+1], args: args.slice(split+2),
  env: { PLANLOOM_HOME: args[args.indexOf('--env')+1].slice('PLANLOOM_HOME='.length) },
}}}));
`, { mode: 0o700 })
  await writeFile(resolve(service.home, 'integration-programs.json'),
    JSON.stringify({ node: process.execPath, codex: '/usr/bin/true', claude }))
  const codexDir = resolve(project, '.codex')
  await mkdir(codexDir)
  const codexConfig = resolve(codexDir, 'config.toml')
  const originalCodexConfig = '# keep original Codex project config\n'
  await writeFile(codexConfig, originalCodexConfig)

  const active = resolve(service.home, 'current')
  const oldRelease = resolve(service.home, '.program-old')
  const newRelease = resolve(service.home, '.program-new')
  await mkdir(oldRelease)
  await mkdir(newRelease)
  const stagedSkills = resolve(service.home, 'skills')
  await rename(stagedSkills, resolve(oldRelease, 'skills'))
  await cp(resolve(oldRelease, 'skills'), resolve(newRelease, 'skills'), { recursive: true })
  for (const [directory, version, header, reference] of [
    [oldRelease, '0.0.1-local.old', '# 旧入口', '旧参考'],
    [newRelease, '0.0.1-local.new', '# 新入口', '新参考'],
  ]) {
    const manifest = resolve(directory, 'MANIFEST.MF')
    await writeFile(manifest, `Manifest-Version: 1.0\nImplementation-Version: ${version}\n`)
    const jar = process.env.JAVA_HOME ? resolve(process.env.JAVA_HOME, 'bin/jar') : 'jar'
    execFileSync(jar, ['--create', '--file', resolve(directory, 'server.jar'), '--manifest', manifest])
    await writeFile(resolve(directory, 'skills/goal-planning/SKILL.md'), header + '\n')
    await writeFile(resolve(directory, 'skills/goal-planning/references/planloom.md'), reference + '\n')
  }
  const retired = 'goal-planning/references/retired.md'
  const archived = 'archived-planloom'
  await mkdir(resolve(oldRelease, 'skills', archived))
  await writeFile(resolve(oldRelease, 'skills', archived, 'SKILL.md'), '旧版废弃 Skill')
  await writeFile(resolve(oldRelease, 'skills', retired), '旧版废弃参考')
  await writeFile(resolve(newRelease, 'skills/goal-planning/references/added.md'), '新版新增参考')
  await symlink('.program-old', active)
  await symlink('current/server.jar', resolve(service.home, 'server.jar'))
  await symlink('current/skills', stagedSkills)

  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  await page.goto(service.url + '/settings?category=ai')
  const panel = page.getByRole('region', { name: 'AI 集成', exact: true })
  const client = panel.getByRole('region', { name: 'Claude Code', exact: true })
  await panel.getByRole('button', { name: /^编辑项目目录/ }).click()
  const input = panel.getByRole('textbox', { name: '项目目录' })
  await input.fill(project)
  await input.press('Enter')
  await panel.getByRole('button', { name: /^编辑项目目录 / }).waitFor()

  const rowFrame = () => client.evaluate(async row => {
    // 等受测行及其祖先的过渡结束后再读取精确间距。
    const transitions = document.getAnimations().filter(({ effect }) => effect instanceof KeyframeEffect
      && effect.target instanceof Element && (effect.target.contains(row) || row.contains(effect.target))
      && Number.isFinite(effect.getComputedTiming().endTime))
    await Promise.allSettled(transitions.map(animation => animation.finished))
    const border = getComputedStyle(row, '::before')
    const panel = row.closest('.integration-panel')!
    const action = row.querySelector('.integration-client-actions > button:last-child')!
    return {
      tone: row.getAttribute('data-tone'),
      hint: row.querySelector('.integration-compatibility')?.textContent?.trim() ?? null,
      frame: border.content === 'none' ? null : { width: border.borderInlineEndWidth, color: border.borderInlineEndColor },
      actionInset: panel.getBoundingClientRect().right - Number.parseFloat(getComputedStyle(panel).borderInlineEndWidth)
        - action.getBoundingClientRect().right,
    }
  })
  await client.getByRole('button', { name: '安装 Claude Code 集成', exact: true }).waitFor()
  const missingFrame = await rowFrame()

  const skill = resolve(project, '.claude/skills/goal-planning')
  const registrationPath = resolve(project, '.mcp.json')
  const install = async (verb: '安装' | '重新安装') => {
    const response = page.waitForResponse(reply => reply.url().endsWith('/api/integrations/install'))
    await client.getByRole('button', { name: verb + ' Claude Code 集成' }).click()
    const reply = await response
    const payload = reply.request().postDataJSON()
    const data = (await reply.json()).data as IntegrationInstallResultVO
    await client.getByRole('button', { name: '重新安装 Claude Code 集成' }).waitFor()
    return {
      selection: payload.items,
      result: data.items.map(item => [item.kind, item.outcome]),
      release: data.status.releaseVersion,
      entry: (await readFile(resolve(skill, 'SKILL.md'), 'utf8')).trim(),
      reference: (await readFile(resolve(skill, 'references/planloom.md'), 'utf8')).trim(),
    }
  }
  const first = await install('安装')
  const before = await readFile(registrationPath, 'utf8')
  const skillsBefore = (await readdir(resolve(project, '.claude/skills'))).sort()
  const pending = resolve(service.home, 'pending')
  await symlink('.program-new', pending)
  await rename(pending, active)
  await page.reload()
  const reinstall = await install('重新安装')
  const repeated = await install('重新安装')
  const after = await readFile(registrationPath, 'utf8')
  const compatibility = client.getByRole('button', { name: '兼容性未验证', exact: true })
  const installedStatus = await client.getByText('已安装', { exact: true }).allTextContents()
  const inlineVersion = await panel.getByText(/^Planloom /).count()
  const unverifiedFrame = await rowFrame()
  const details = page.getByRole('dialog', { name: 'Claude Code 诊断', exact: true })
  const close = () => details.waitFor({ state: 'hidden' })
  const focused = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label') || document.activeElement?.textContent?.trim())
  const views = []
  for (const width of [320, 390, 700, 701, 1024, 1280]) {
    const viewport = { width, height: 844 }
    await page.setViewportSize(viewport)
    await compatibility.hover()
    await details.waitFor()
    await details.hover()
    const copy = details.getByRole('button', { name: '复制程序路径', exact: true })
    await copy.waitFor()
    const popover = await details.boundingBox()
    if (!popover) throw new Error('无法读取 Claude Code 诊断浮层位置')
    views.push({
      viewport,
      overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      popoverFits: popover.x >= 0 && popover.x + popover.width <= width,
    })
    if (width === 390) await info.attach('窄屏 Claude Code 安装诊断', {
      body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png',
    })
    await page.mouse.move(0, 0)
    await close()
  }
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: service.url })
  await compatibility.press('Enter')
  await details.waitFor()
  const approvalHint = await details.getByText(/按提示批准/).allTextContents()
  const popoverRelease = await details.getByRole('definition').filter({ hasText: /^Planloom / }).textContent()
  await page.keyboard.press('Tab')
  const firstCopyFocused = await focused()
  await page.keyboard.press('Enter')
  await details.getByText('已复制', { exact: true }).waitFor()
  const copied = (await page.evaluate(() => navigator.clipboard.readText())).replace(service.userHome, '~')
  await page.keyboard.press('Escape')
  await close()
  const restored = await focused()
  await compatibility.press('Enter')
  await details.waitFor()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await close()
  const afterTab = await focused()

  const touchContext = await browser.newContext({ hasTouch: true, viewport: { width: 390, height: 844 } })
  let touch
  try {
    const touchPage = await touchContext.newPage()
    await touchPage.goto(service.url + '/settings?category=ai')
    await touchPage.getByRole('button', { name: '兼容性未验证' }).tap()
    const touchDetails = touchPage.getByRole('dialog', { name: 'Claude Code 诊断', exact: true })
    await touchDetails.waitFor()
    touch = await touchDetails.getByRole('button', { name: '复制程序路径' }).isVisible()
  } finally {
    await touchContext.close()
  }

  // 兼容性已验证的回执也必须有诊断入口。
  await page.route(url => url.pathname === '/api/integrations', async route => {
    const response = await route.fetch({ headers: { ...route.request().headers(), 'Sec-Fetch-Site': 'same-origin' } })
    const json = await response.json() as Result<IntegrationStatusVO>
    const status = json.data?.clients.find(state => state.client === 'CLAUDE_CODE')
    if (!response.ok() || !status) throw new Error(`无法取得 Claude Code 集成状态：HTTP ${response.status()} ${json.code}`)
    status.compatibility = 'VERIFIED'
    await route.fulfill({ response, json })
  })
  await page.reload()
  const verifiedEntry = client.getByRole('button', { name: '查看 Claude Code 集成诊断' })
  await verifiedEntry.waitFor()
  const verifiedFrame = await rowFrame()
  await verifiedEntry.press('Enter')
  const verified = page.getByRole('dialog', { name: 'Claude Code 集成诊断', exact: true })
  await verified.waitFor()
  const sample = {
    first, reinstall, repeated,
    installedStatus, inlineVersion,
    frames: { missing: missingFrame, unverified: unverifiedFrame, verified: verifiedFrame },
    compatibility: {
      firstCopyFocused, copied, restored, afterTab, touch,
      popoverRelease,
      verifiedDiagnostics: await verified.getByRole('button', { name: '复制程序路径' }).isVisible(),
      verifiedRelease: await verified.getByRole('definition').filter({ hasText: /^Planloom / }).textContent(),
    },
    approvalHint,
    registered: Object.keys(JSON.parse(after).mcpServers),
    stableRegistration: after === before,
    stableSkill: (await readlink(skill)) === resolve(service.home, 'skills/goal-planning'),
    skills: { before: skillsBefore, after: (await readdir(resolve(project, '.claude/skills'))).sort() },
    newReference: await readFile(resolve(skill, 'references/added.md'), 'utf8'),
    retiredReference: await readFile(resolve(project, '.claude/skills', retired), 'utf8')
      .catch((error: NodeJS.ErrnoException) => error.code),
    codex: [await readFile(codexConfig, 'utf8'), (await readdir(project)).includes('.agents')],
    views,
  }
  expect(JSON.stringify(sample, null, 2) + '\n').toMatchSnapshot('integration-claude-reinstall.json')
})
