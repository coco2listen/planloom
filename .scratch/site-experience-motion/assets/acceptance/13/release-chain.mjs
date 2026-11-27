// 验收探针。仅使用临时用户目录、环回端口、临时 launchd 标签和独立 Chrome profile。
import { execFile, spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmod, copyFile, mkdir, readFile, readlink, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { dirname, join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { promisify } from 'node:util'
import { pathToFileURL } from 'node:url'

const [repo, release, evidence, inspector, codex, claude] = process.argv.slice(2).map(path => resolve(path))
const nativeAccessibilityOnly = process.env.PLANLOOM_NATIVE_ACCESSIBILITY_ONLY === '1'
const { chromium } = await import(pathToFileURL(join(repo, 'node_modules/playwright/index.mjs')))
const { parse } = await import(pathToFileURL(join(repo, 'node_modules/smol-toml/dist/index.js')))
const { isolatedRoot } = await import(pathToFileURL(join(repo, 'local/evals/instance.ts')))
const { CodexSession, readSkillLoad } = await import(pathToFileURL(join(repo, 'local/evals/codex.ts')))
const { approvalTurns } = await import(pathToFileURL(join(repo, 'local/evals/codex-approval.ts')))
const exec = promisify(execFile)
const output = {}
async function record(key, value) {
  output[key] = value
  await writeFile(join(evidence, 'release-chain.json'), JSON.stringify(output, null, 2) + '\n')
}
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const frontmost = async () => JSON.parse((await exec('/usr/bin/osascript', ['-l', 'JavaScript', '-e',
  'ObjC.import("AppKit"); let app=$.NSWorkspace.sharedWorkspace.frontmostApplication; JSON.stringify({pid:app.processIdentifier,bundle:ObjC.unwrap(app.bundleIdentifier)})',
])).stdout)
const activate = async pid => exec('/usr/bin/osascript', ['-l', 'JavaScript', '-e',
  'ObjC.import("AppKit"); $.NSRunningApplication.runningApplicationWithProcessIdentifier(' + Number(pid) +
  ').activateWithOptions(2)'])
async function skillsFromCodex(codex, cwd, env) {
  const child = spawn(codex, ['app-server', '--stdio'], { cwd, env, stdio: ['pipe', 'pipe', 'ignore'] })
  const exited = once(child, 'exit')
  const lines = createInterface({ input: child.stdout })
  const timer = setTimeout(() => child.kill('SIGKILL'), 25_000)
  const send = row => child.stdin.write(JSON.stringify(row) + '\n')
  try {
    send({ id: 1, method: 'initialize', params: { clientInfo: { name: 'planloom-acceptance', version: '1.0.0' } } })
    for await (const line of lines) {
      const message = JSON.parse(line)
      if (message.id === 1) {
        send({ method: 'initialized' })
        send({ id: 2, method: 'skills/list', params: { cwds: [cwd], forceReload: true } })
      }
      if (message.id === 2) {
        if (message.error) return { error: message.error.message }
        return { skills: message.result.data.flatMap(result => result.skills)
          .filter(skill => ['goal-planning', 'plan-tomorrow'].includes(skill.name))
          .map(skill => ({ name: skill.name, enabled: skill.enabled, projectPath: skill.path.startsWith(cwd + '/'),
            releasePath: skill.path.includes('Application Support/Planloom/'), source: skill.scope })) }
      }
    }
    return { error: 'Codex 未返回技能清单' }
  } finally {
    clearTimeout(timer)
    child.stdin.end()
    child.kill('SIGTERM')
    await exited.catch(() => undefined)
  }
}
const waitForForeground = async (pid, page, focused) => {
  for (let attempt = 0; attempt < 40; attempt++) {
    const front = await frontmost()
    if (front.pid === pid && await page.evaluate(() => document.hasFocus()) === focused) return front
    await delay(125)
  }
  return frontmost()
}

async function probeVoiceOverCaption({ page, pid, voiceProcess, voice, evidence, url }) {
  const captionWindow = async () => JSON.parse((await voice('caption-window', voiceProcess)).stdout)
  const active = async () => (await frontmost()).pid === pid
  const shortcut = () => voice('key', 109, (1 << 18) | (1 << 19) | (1 << 20) | (1 << 23)) // VO-Fn-Command-F10
  const waitForCaptionChange = async previous => {
    const end = performance.now() + 2_000
    let current = previous
    while (performance.now() < end) {
      current = await captionWindow()
      if (Boolean(current) !== Boolean(previous)) break
      await delay(120)
    }
    return current
  }
  if (!await active()) return { reason: '隔离 Chrome 不在前台' }
  const previous = await captionWindow()
  const result = { paneInitiallyVisible: previous !== null, reportedMessages: [], windowCaptured: false }
  let toggled = false
  let current = previous
  const healthUrl = url + '/api/health'
  const offline = route => route.abort('failed')
  let routeAdded = false
  try {
    if (previous === null) {
      await shortcut()
      toggled = true
      current = await waitForCaptionChange(previous)
    }
    result.captionWindowFound = current !== null
    if (!await active()) {
      result.reason = '操作前隔离 Chrome 失去前台窗口'
      return result
    }
    const refresh = page.getByRole('button', { name: '已连接，刷新状态', exact: true })
    await page.route(healthUrl, offline)
    routeAdded = true
    await refresh.click({ timeout: 2500 })
    const status = page.getByRole('main').getByRole('status').filter({ hasText: '缓存数据' })
    await status.waitFor({ timeout: 4000 })
    result.statusInWeb = true
    const captureAllowed = current !== null && (await voice('capture-allowed')).stdout.trim() === 'true'
    if (captureAllowed && await active() && await captionWindow() === current) {
      result.windowCaptured = await exec('/usr/sbin/screencapture', ['-x', '-o', '-l', String(current),
        join(evidence, 'native-voiceover-caption.png')], { timeout: 4_000 }).then(() => true, () => false)
    }
    let sawMessage = false
    const end = performance.now() + 2200
    while (performance.now() < end && await active()) {
      const tree = JSON.parse((await voice('caps', voiceProcess)).stdout)
      const matched = /缓存数据|可能已过期/u.test(JSON.stringify(tree))
      if (matched && !sawMessage) result.reportedMessages.push('缓存数据')
      sawMessage = matched
      await delay(120)
    }
    return result
  } catch (error) {
    result.error = String(error)
    return result
  } finally {
    if (routeAdded) await page.unroute(healthUrl, offline)
    if (toggled) {
      if (!await active()) {
        await activate(pid)
        await waitForForeground(pid, page, true)
      }
      if (await active()) {
        await shortcut()
        const restored = await waitForCaptionChange(current)
        result.captionVisibilityRestored = current === null ? null : restored === previous
      } else {
        result.captionVisibilityRestored = false
      }
    } else {
      result.captionVisibilityRestored = await captionWindow() === previous
    }
  }
}

await isolatedRoot(async root => {
  const home = join(root, '用户目录 &')
  const app = join(home, 'Library/Application Support/Planloom')
  const project = join(root, 'project')
  const workspace = join(root, 'workspace')
  const logs = join(app, 'logs')
  await Promise.all([mkdir(logs, { recursive: true }), mkdir(project), mkdir(workspace),
    mkdir(join(home, '.codex'), { recursive: true }), mkdir(join(home, '.claude'), { recursive: true })])
  const socket = createServer().listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const port = socket.address().port
  const configuration = JSON.stringify({ name: '现有规划空间', port, workspace }) + '\n'
  await writeFile(join(app, 'config.json'), configuration, { mode: 0o600 })
  const userConfigFile = join(home, '.codex/config.toml')
  const userConfig = 'approval_policy = "on-request"\n'
  await writeFile(userConfigFile, userConfig, { mode: 0o600 })
  const systemPath = '/usr/bin:/bin:/usr/sbin:/sbin'
  // 安装器本身使用生产入口，从临时 HOME 推导其正式路径。
  const installationEnv = { HOME: home, PATH: systemPath, LANG: 'en_US.UTF-8' }
  const launchctl = (...args) => exec('/bin/launchctl', args, { timeout: 15_000 })
  const install = args => spawnSync('/bin/zsh', ['-f', join(release, '安装 Planloom.command'), ...args],
    { cwd: release, env: installationEnv, encoding: 'utf8', timeout: 30_000 })
  const candidateArgs = nativeAccessibilityOnly ? [process.execPath] : [process.execPath, codex, claude]
  const held = install(candidateArgs)
  await new Promise(done => socket.close(done))
  if (held.status !== 1 || !held.stderr.includes('PORT_IN_USE')) throw new Error('隔离保留端口没有阻断安装')
  const first = install(candidateArgs)
  if (first.status !== 0) throw new Error(first.stderr)
  const previous = await readlink(join(app, 'current'))
  const upgraded = install(candidateArgs)
  if (upgraded.status !== 0) throw new Error(upgraded.stderr)
  await record('package', {
    portConflict: [held.status, held.stderr.trim().replace(String(port), '<端口>')],
    installed: first.status, reinstalled: upgraded.status, releaseReplaced: previous !== await readlink(join(app, 'current')),
    configPreserved: await readFile(join(app, 'config.json'), 'utf8') === configuration,
    jarSHA256: sha(await readFile(join(app, 'server.jar'))),
    releaseManifestInstalled: Boolean(await readFile(join(app, 'local/dist/integration-release.json'), 'utf8')),
  })

  const label = 'com.planloom.test.' + sha(app).slice(0, 16)
  const target = 'gui/' + process.getuid() + '/' + label
  const plistPath = join(app, label + '.plist')
  const clientEnv = { ...installationEnv, PATH: [dirname(process.execPath), dirname(codex), dirname(claude), systemPath].join(':'),
    CODEX_HOME: join(home, '.codex'), CLAUDE_CONFIG_DIR: join(home, '.claude'), PLANLOOM_HOME: app }
  const actualPlist = JSON.parse((await exec('/usr/bin/plutil', ['-convert', 'json', '-o', '-', '--',
    join(app, 'com.planloom.local.plist')])).stdout)
  await writeFile(plistPath, JSON.stringify({ ...actualPlist, Label: label,
    EnvironmentVariables: { PLANLOOM_HOME: app, HOME: home, CODEX_HOME: clientEnv.CODEX_HOME,
      CLAUDE_CONFIG_DIR: clientEnv.CLAUDE_CONFIG_DIR, SPRING_PROFILES_ACTIVE: 'prod' },
    StandardOutPath: join(logs, 'stdout.log'), StandardErrorPath: join(logs, 'stderr.log') }))
  await exec('/usr/bin/plutil', ['-convert', 'xml1', plistPath])
  const cli = (...args) => exec(join(home, '.local/bin/planloom'), args, { env: clientEnv, timeout: 55_000 })
    .then(result => [0, result.stdout], error => [error.code, error.stdout || error.stderr || error.message])
  const url = 'http://127.0.0.1:' + port
  const api = async (path, method = 'GET', body) => {
    const headers = { 'Sec-Fetch-Site': 'same-origin', Origin: url }
    if (method !== 'GET') {
      const csrf = await fetch(url + '/api/settings/planning-space', { headers, signal: AbortSignal.timeout(5000) })
      const token = csrf.headers.getSetCookie().find(value => value.startsWith('XSRF-TOKEN='))?.split(';')[0]
      await csrf.body?.cancel()
      if (!token) throw new Error('隔离请求未收到 CSRF Cookie')
      Object.assign(headers, { Cookie: token, 'X-XSRF-TOKEN': decodeURIComponent(token.slice('XSRF-TOKEN='.length)),
        'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() })
    }
    const response = await fetch(url + '/api' + path, {
      headers, method, body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    })
    if (!response.ok) throw new Error(path + ' HTTP ' + response.status)
    return (await response.json()).data
  }
  const original = await frontmost()
  const shortCli = ([code, stdout]) => [code, stdout.split('\n')[0].replace(/PID \d+/u, 'PID <进程>')]
  let browser
  let secondary
  try {
    const before = await cli('status')
    const start = await cli('start')
    if (start[0] !== 0) throw new Error('start ' + start[1])
    const [health, runtime, space, status] = await Promise.all([api('/health'), api('/settings/runtime'),
      api('/settings/planning-space'), cli('status')])
    const job = (await launchctl('print', target)).stdout
    const matchesPid = health.service === 'planloom' && health.status === 'UP' && runtime.pid === health.pid &&
      job.includes('\n\tpid = ' + health.pid + '\n') && status[1].includes('PID ' + health.pid)
    const isolatedDb = space.database.path === join(workspace, 'planloom.db')
    if (!matchesPid || !isolatedDb) throw new Error('服务 PID 或规划空间与隔离夹具不符')
    await record('launchd', { before: shortCli(before), start: shortCli(start), status: shortCli(status),
      matchesPid, isolatedDb, runtime: [runtime.processKind, runtime.launchMode],
      logs: status[1].includes(logs), productionClock: !(await readFile(join(app, 'test-clock.json')).catch(() => null)) })

    if (nativeAccessibilityOnly) {
      const { DatabaseSync } = await import('node:sqlite')
      const db = new DatabaseSync(space.database.path)
      try {
        // 与现有浏览器夹具一致，预置已通过首次引导的隔离规划空间。
        db.exec('PRAGMA busy_timeout=2000')
        db.exec('UPDATE planning_space SET welcome_ai_skipped=1, welcome_completed_at=setup_completed_at WHERE id=1')
      } finally {
        db.close()
      }
    }

    browser = await chromium.launch({ channel: 'chrome', headless: false, args: ['--window-size=1440,900'] })
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN',
      colorScheme: null, reducedMotion: null })
    await page.goto(url + '/settings?category=ai')
    await page.getByRole('link', { name: /^AI 集成/ }).click()
    const panel = page.getByRole('region', { name: 'AI 集成', exact: true })
    const input = panel.getByRole('textbox', { name: '项目目录' })
    async function verifyWebIntegration() {
      await input.fill(project)
      await input.press('Enter')
      await panel.getByText('可用', { exact: true }).waitFor()
      const saves = ['CODEX', 'CLAUDE_CODE'].map(client => page.waitForResponse(response =>
        response.url().endsWith('/api/integrations/install') && response.request().method() === 'POST' &&
        response.request().postDataJSON().items[0].client === client))
      await panel.getByRole('button', { name: '全部安装' }).click()
      const saved = await Promise.all(saves)
      const results = []
      for (const reply of saved) {
        const data = (await reply.json()).data
        results.push({ status: reply.status(), items: data?.items.map(item => [item.client, item.kind, item.outcome]) })
      }
      const webStatus = async () => (await api('/integrations?directory=' + encodeURIComponent(project))).clients
        .map(client => [client.client, client.program, client.mcp.state, client.skills.state, client.compatibility])
      const beforeTrust = await webStatus()
      await page.screenshot({ path: join(evidence, 'native-chrome-web-install.png'), animations: 'disabled' })
      const scheme = await page.evaluate(() => ({ dark: matchMedia('(prefers-color-scheme: dark)').matches,
        reduce: matchMedia('(prefers-reduced-motion: reduce)').matches, body: getComputedStyle(document.body).backgroundColor,
        navigation: getComputedStyle(document.querySelector('nav')).color,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }))

      // 仅在临时配置中设置同一项目的信任，比对 Codex 两端实际注册读取。
      const cmd = (bin, args) => exec(bin, args, { cwd: project, env: clientEnv, timeout: 30_000 })
        .then(result => [0, result.stdout.trim()], error => [error.code, (error.stdout || error.stderr || error.message).trim()])
      const beforeList = await cmd(codex, ['mcp', 'list', '--json'])
      const preserved = userConfig === await readFile(userConfigFile, 'utf8')
      await writeFile(userConfigFile, userConfig + '\n[projects.' + JSON.stringify(project) + ']\ntrust_level = "trusted"\n')
      const afterList = await cmd(codex, ['mcp', 'list', '--json'])
      const claudeList = await cmd(claude, ['mcp', 'list'])
      const claudeAuth = await cmd(claude, ['auth', 'status', '--json'])
      const codexApproval = parse(await readFile(join(project, '.codex/config.toml'), 'utf8')).mcp_servers.planloom
      const all = await webStatus()
      const authStatus = (() => {
        try { const { loggedIn, authMethod } = JSON.parse(claudeAuth[1]); return { loggedIn, authMethod, exit: claudeAuth[0] } }
        catch { return { exit: claudeAuth[0], diagnostic: claudeAuth[1].split('\n')[0] } }
      })()
      const codexMcp = ([exit, rows]) => {
        try { return { exit, registered: JSON.parse(rows).some(row => row.name === 'planloom' && row.enabled) } }
        catch { return { exit, diagnostic: rows.split('\n')[0] } }
      }
      await record('chromeAndWebInstall', { chrome: browser.version(), theme: scheme, webInstall: results,
        beforeTrust, afterTrust: all, userApprovalConfigPreserved: preserved,
        createGoalApproval: codexApproval.tools.create_goal.approval_mode,
        nativeClients: { codex: [codexMcp(beforeList), codexMcp(afterList)],
          claude: { exit: claudeList[0], connection: claudeList[1].split('\n').find(line => line.includes('planloom'))
            ?.replaceAll(root, '<临时目录>'), authentication: authStatus } } })

      const mcp = async (method, args) => JSON.parse((await exec(inspector,
        ['--cli', '--quiet', '--format', 'json', '--method', method, ...args, codexApproval.command, ...codexApproval.args],
        { env: clientEnv, cwd: project, timeout: 45_000 })).stdout).result
      const list = (await mcp('tools/list', [])).tools
      const mcpHealth = (await mcp('tools/call', ['--tool-name', 'get_health'])).structuredContent
      await record('inspector', { version: (await exec(inspector, ['--cli', '--version'], { env: clientEnv })).stdout.trim(),
        count: list.length, status: mcpHealth.status, matchesPid: mcpHealth.pid === health.pid,
        webOnlyToolsAbsent: ['publish_draft', 'confirm_pending_change', 'confirm_review_pass']
          .every(name => !list.some(tool => tool.name === name)) })
      return codexApproval
    }
    if (nativeAccessibilityOnly) await input.waitFor({ timeout: 10_000 })
    const codexApproval = nativeAccessibilityOnly ? undefined : await verifyWebIntegration()

    // 用两个独立 profile 的原生 Chrome 进程切换 macOS 前台窗口。
    const session = await browser.newBrowserCDPSession()
    const mainPid = (await session.send('SystemInfo.getProcessInfo')).processInfo.find(row => row.type === 'browser').id
    await input.focus()
    await activate(mainPid)
    const front = await waitForForeground(mainPid, page, true)
    const beforeFocus = await input.evaluate(node => [document.hasFocus(), document.activeElement === node])
    secondary = await chromium.launch({ channel: 'chrome', headless: false })
    const other = await secondary.newPage({ viewport: { width: 900, height: 720 } })
    await other.goto(url + '/welcome')
    const otherSession = await secondary.newBrowserCDPSession()
    const otherPid = (await otherSession.send('SystemInfo.getProcessInfo')).processInfo.find(row => row.type === 'browser').id
    await activate(otherPid)
    const switched = await waitForForeground(otherPid, page, false)
    const inactiveDocument = await page.evaluate(() => document.hasFocus())
    await activate(mainPid)
    const returned = await waitForForeground(mainPid, page, true)
    const afterFocus = await input.evaluate(node => [document.hasFocus(), document.activeElement === node])
    await record('nativeWindowSwitch', { front: front.pid === mainPid, switched: switched.pid === otherPid,
      inactiveDocument, returned: returned.pid === mainPid, beforeFocus, afterFocus })
    await panel.getByRole('textbox', { name: '项目目录' }).focus()
    await page.keyboard.press('Tab')
    await record('nativeKeyboard', await page.evaluate(() => ({ name: (document.activeElement.getAttribute('aria-label') || document.activeElement.textContent).trim(),
      focusVisible: document.activeElement.matches(':focus-visible') })))

    try {
      const { items } = await api('/activity-tags')
      const { activityTagId } = items.find(tag => tag.builtinCode === 'WORK')
      await api('/schedule/template', 'PUT', {
        baseSlots: [{ startTime: '09:00', endTime: '10:00', activityTagId, fixedOccupied: false }],
        weekdayOverrides: [],
      })
      const schedule = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN',
        colorScheme: null, reducedMotion: null })
      let focusSession
      try {
        await schedule.goto(url + '/schedule')
        if (nativeAccessibilityOnly) {
          focusSession = await schedule.context().newCDPSession(schedule)
          await focusSession.send('Emulation.setFocusEmulationEnabled', { enabled: false })
          await schedule.bringToFront()
          await activate(mainPid)
          await waitForForeground(mainPid, schedule, true)
        }
        const base = schedule.getByRole('group', { name: '基础模板', exact: true })
        await base.getByRole('button', { name: /^基础模板 09:00 –/ }).click()
        const start = schedule.getByRole('dialog', { name: '编辑作息格子' }).getByRole('textbox', { name: '开始时间' })
        await start.fill('09:30')
        await start.click({ position: { x: 34, y: 15 } })
        const roll = schedule.getByRole('dialog', { name: '开始时间滚轮' })
        const minutes = roll.getByRole('listbox', { name: '分钟', exact: true })
        await minutes.focus()
        await minutes.evaluate((node, nativeOnly) => {
          let pointer
          node.addEventListener('gotpointercapture', event => {
            node.dataset.captured = 'yes'
            pointer = event.pointerId
          })
          node.addEventListener('lostpointercapture', () => { node.dataset.released = 'yes' })
          if (nativeOnly) window.addEventListener('blur', event => {
            if (event.target !== window) return
            node.dataset.nativeBlur = String(event.isTrusted)
            node.dataset.capturedBeforeBlur = String(pointer !== undefined && node.hasPointerCapture(pointer))
            node.dataset.releaseAtBlur = String(node.dataset.released === 'yes')
          }, { capture: true })
        }, nativeAccessibilityOnly)
        const box = await minutes.boundingBox()
        const x = box.x + box.width / 2
        const y = box.y + box.height / 2
        await schedule.mouse.move(x, y)
        await schedule.mouse.down()
        await schedule.mouse.move(x, y - 56, { steps: 8 })
        const captured = await minutes.getAttribute('data-captured')
        const before = await start.inputValue()
        await activate(otherPid)
        const switchedDuringDrag = await waitForForeground(otherPid, schedule, false)
        const inactive = !await schedule.evaluate(() => document.hasFocus())
        const blur = nativeAccessibilityOnly ? await minutes.evaluate(node => ({
          receivedFromWindow: node.dataset.nativeBlur === 'true',
          capturedAtBlur: node.dataset.capturedBeforeBlur === 'true',
          releaseReceivedAtBlur: node.dataset.releaseAtBlur === 'true',
          releaseReceivedBeforeMouseUp: node.dataset.released === 'yes',
        })) : undefined
        await activate(mainPid)
        await waitForForeground(mainPid, schedule, true)
        await schedule.mouse.move(x, y - 84)
        await schedule.mouse.up()
        const releasedValue = await start.inputValue()
        const released = await minutes.getAttribute('data-released')
        await minutes.press('ArrowDown')
        const keyboard = await start.inputValue()
        await record('scheduleOnWindowSwitch', { captured: captured === 'yes', inactive, before, releasedValue,
          released: released === 'yes', keyboard, ...(blur && { foregroundChanged: switchedDuringDrag.pid === otherPid,
            ...blur, wheelValueRetainedAfterSwitch: blur.receivedFromWindow && inactive &&
              captured === 'yes' && releasedValue === before && keyboard !== before }) })
      } finally {
        await focusSession?.detach().catch(() => undefined)
        await schedule.close()
        await page.bringToFront()
      }
    } catch (error) {
      await record('scheduleOnWindowSwitch', { error: String(error).replaceAll(root, '<临时目录>') })
    }

    const voice = (...args) => exec('/usr/bin/osascript', ['-l', 'JavaScript', join(evidence, 'native-accessibility.jxa'),
      ...args.map(String)], { timeout: 8_000 })
    const voicePid = async () => exec('/usr/bin/pgrep', ['-x', 'VoiceOver']).then(result =>
      Number(result.stdout.trim().split('\n')[0]), () => undefined)
    const waitVoice = async active => {
      for (let attempt = 0; attempt < 30; attempt++) {
        const pid = await voicePid()
        if (Boolean(pid) === active) return pid
        await delay(150)
      }
      return voicePid()
    }
    const previousVoice = await voicePid()
    const trust = (await voice('trusted')).stdout.trim() === 'true'
    if (!previousVoice && trust) {
      let ownVoice
      try {
        await voice('key', 96, 1 << 20) // Command-F5
        let voiceProcess = await waitVoice(true)
        let method = 'Command-F5'
        if (!voiceProcess) {
          method = '启动 macOS VoiceOver.app'
          await exec('/usr/bin/open', ['-a', '/System/Library/CoreServices/VoiceOver.app'], { timeout: 8000 }).catch(() => {})
          voiceProcess = await waitVoice(true)
        }
        if (voiceProcess) {
          ownVoice = voiceProcess
          await activate(mainPid)
          await waitForForeground(mainPid, page, true)
          await input.focus()
          await voice('key', 48, 0) // Tab 经 macOS 投递
          await delay(600)
          const focus = await page.evaluate(() => (document.activeElement.getAttribute('aria-label') || document.activeElement.textContent).trim())
          const captions = nativeAccessibilityOnly ? undefined : await voice('caps', voiceProcess)
            .then(result => JSON.parse(result.stdout), error => ({ error: String(error) }))
          await record('voiceOver', { trust, started: true, method, nativeTabFocus: focus, captions })
          if (nativeAccessibilityOnly) await record('voiceOverCaption', await probeVoiceOverCaption({
            page, pid: mainPid, voiceProcess, voice, evidence, url,
          }))
        } else {
          await record('voiceOver', { trust, started: false, method, reason: '快捷键及应用启动后均未发现 VoiceOver 进程' })
        }
      } catch (error) {
        await record('voiceOver', { trust, error: String(error).replaceAll(root, '<临时目录>') })
      } finally {
        const activeVoice = await voicePid()
        if (activeVoice && (!nativeAccessibilityOnly || activeVoice === ownVoice)) await voice('key', 96, 1 << 20)
        const remaining = await waitVoice(false)
        if (remaining && (!nativeAccessibilityOnly || remaining === ownVoice)) {
          const command = await exec('/bin/ps', ['-p', String(remaining), '-o', 'comm=']).then(result => result.stdout.trim(), () => '')
          if (command.endsWith('/VoiceOver.app/Contents/MacOS/VoiceOver')) process.kill(remaining, 'SIGTERM')
        }
        await record('voiceOverRestored', !await waitVoice(false))
      }
    } else {
      await record('voiceOver', { trust, previouslyEnabled: Boolean(previousVoice) })
    }

    if (nativeAccessibilityOnly) return

    const terminalProject = join(root, 'terminal-project')
    await mkdir(terminalProject)
    const terminal = spawnSync('/bin/zsh', ['-f', join(release, '安装 AI 集成.command')], {
      cwd: terminalProject, env: clientEnv, input: terminalProject + '\n', encoding: 'utf8', timeout: 60_000,
    })
    const terminalItems = terminal.status === 0 ? JSON.parse(terminal.stdout).items
      .map(item => [item.client, item.kind, item.outcome]) : []
    await record('terminalProjectInstall', { exit: terminal.status, items: terminalItems })

    const finderProject = join(root, 'finder-project')
    await mkdir(finderProject)
    const wrapper = join(root, 'Planloom 隔离安装.command')
    const finderResult = join(root, 'finder-result.txt')
    const finderOutput = join(root, 'finder-output.json')
    const quoted = value => "'" + value.replaceAll("'", "'\\''") + "'"
    await writeFile(wrapper, '#!/bin/zsh -f\n' +
      'print -r -- "$PATH" > ' + quoted(finderResult) + '\n' +
      'export HOME=' + quoted(home) + ' PLANLOOM_HOME=' + quoted(app) + ' PATH=' + quoted(clientEnv.PATH) + '\n' +
      'export CODEX_HOME=' + quoted(clientEnv.CODEX_HOME) + ' CLAUDE_CONFIG_DIR=' + quoted(clientEnv.CLAUDE_CONFIG_DIR) + '\n' +
      'print -r -- ' + quoted(finderProject) + ' | /bin/zsh -f ' + quoted(join(release, '安装 AI 集成.command')) +
      ' > ' + quoted(finderOutput) + '\n' +
      'print -r -- "$?" >> ' + quoted(finderResult) + '\n', { mode: 0o700 })
    const revealed = await exec('/usr/bin/open', ['-R', wrapper], { timeout: 8_000 }).then(() => true, () => false)
    const finderFront = revealed && (await frontmost()).bundle === 'com.apple.finder'
    if (finderFront) await voice('key', 31, 1 << 20) // Finder 选中文件后按 Command-O
    const waitForCommand = async () => {
      let result = ''
      for (let attempt = 0; attempt < 36; attempt++) {
        result = await readFile(finderResult, 'utf8').catch(() => '')
        if (result.trim().split('\n').length >= 2) break
        await delay(250)
      }
      return result
    }
    let finder = finderFront ? await waitForCommand() : ''
    let opened = 'Finder Command-O'
    if (!finder) {
      opened = 'Launch Services 默认程序'
      await exec('/usr/bin/open', [wrapper], { timeout: 8_000 }).catch(() => {})
      finder = await waitForCommand()
    }
    const finderItems = await readFile(finderOutput, 'utf8').then(text => JSON.parse(text).items
      .map(item => [item.client, item.kind, item.outcome]), () => []).catch(() => [])
    await record('finderWrapper', { revealed, finderFront, opened, loginPath: finder.trim().split('\n')[0] || null,
      exit: finder.trim().split('\n')[1] ?? null, items: finderItems })

    await record('codexSkills', await skillsFromCodex(codex, project, clientEnv))
    const auth = process.env.PLANLOOM_EVAL_AUTH_FILE
    if (auth) {
      const targetAuth = join(clientEnv.CODEX_HOME, 'auth.json')
      const authReady = await copyFile(auth, targetAuth).then(() => chmod(targetAuth, 0o600))
        .then(() => true, () => false)
      if (authReady) {
        const clients = join(evidence, 'clients')
        await mkdir(clients, { recursive: true, mode: 0o700 })
        const declineName = '验收拒绝写入'
        const acceptName = '验收原生授权创建目标'
        const around = []
        const authorizeArguments = args => args?.name === acceptName && Object.values(args)
          .every(value => value === acceptName || value === null)
        const makeTurn = (name, decision) => ({
          prompt: '这是真实客户端的隔离验收。先用 Planloom 的 get_health 检查，再直接调用 create_goal 创建名为「' +
            name + '」的目标。只传 name，不做规划，不以其他工具重试。只操作本次 MCP 隔离服务。',
          trace: join(clients, 'native-codex-' + decision + '.jsonl'),
        })
        const response = await approvalTurns({ service: { env: clientEnv }, cwd: project, executable: codex }, [
          makeTurn(declineName, 'decline'),
          { ...makeTurn(acceptName, 'accept'), approvedTool: 'create_goal', authorizeArguments },
        ], async (result, index) => {
          const name = index === 0 ? declineName : acceptName
          const listing = await api('/goals?status=ALL&includeArchived=true&q=' + encodeURIComponent(name))
          around.push({ approvalRequests: result.approvals, modelsAllowed: result.approved, persisted: listing.total,
            healthRead: result.calls.some(call => call.server === 'planloom' && call.tool === 'get_health' && call.status === 'completed'),
            writes: result.calls.filter(call => call.server === 'planloom' && call.tool === 'create_goal')
              .map(call => [call.status, call.result?.structuredContent?.outcome]) })
          await record('codexApproval', around)
        }).catch(error => ({ error: String(error).replaceAll(root, '<临时目录>') }))
        if (response.error) await record('codexApprovalError', response.error)
        const loaded = []
        for (const name of ['goal-planning', 'plan-tomorrow']) {
          const sessionClient = new CodexSession({ env: clientEnv }, project, codex)
          try {
            const result = await sessionClient.turn('请加载 $' + name +
              '，这次只做只读验收。读取 Planloom 健康状态后停止，不提交任何写入。',
              join(clients, 'native-codex-skill-' + name + '.jsonl'), 'read-only', 90_000)
            const file = join(project, '.agents/skills', name, 'SKILL.md')
            const loadedSkill = await readSkillLoad(clientEnv.CODEX_HOME, file, result.sessionId)
            loaded.push({ name, source: loadedSkill.source, sha256: loadedSkill.sha256,
              healthRead: result.calls.some(call => call.server === 'planloom' && call.tool === 'get_health' && call.status === 'completed') })
          } catch (error) {
            loaded.push({ name, error: String(error).replaceAll(root, '<临时目录>') })
          }
          await record('codexSkillLoad', loaded)
        }
      } else {
        await record('codexApprovalError', '无法准备隔离客户端登录凭证')
      }
    } else {
      await record('codexApprovalError', '没有提供可用于隔离环境的客户端登录凭证')
    }


  } catch (error) {
    await record('error', String(error).replaceAll(root, '<临时目录>'))
    throw error
  } finally {
    await secondary?.close()
    await browser?.close()
    await activate(original.pid).catch(() => undefined)
    const current = await launchctl('print', target).catch(() => undefined)
    if (current?.stdout.includes(plistPath)) {
      await record('launchdStop', shortCli(await cli('stop')))
      await launchctl('bootout', target)
    }
  }
})
