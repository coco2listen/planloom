import { deepStrictEqual } from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { lstatSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { chromium } from '@playwright/test';

const home = realpathSync(homedir());
const app = join(home, 'Library/Application Support/Planloom');
const notificationApp = join(app, 'local/Planloom Notifications.app');
const notificationHelper = join(notificationApp, 'Contents/MacOS/planloom-notification');
const logDirectory = join(home, 'Library/Logs/Planloom');
const workspace = join(home, 'Planloom');
const cli = join(home, '.local/bin/planloom');
const domain = 'gui/' + process.getuid();
const label = domain + '/com.planloom.local';

function run(program, args, options = {}) {
  return execFileSync(program, args, { encoding: 'utf8', timeout: 60_000, ...options });
}

if ([app, logDirectory, workspace, cli, join(home, 'Library/LaunchAgents/com.planloom.local.plist')]
  .some(path => lstatSync(path, { throwIfNoEntry: false }))) {
  throw new Error('正式安装冒烟需要没有 Planloom 数据与配置的独立 macOS 用户。');
}
run('/bin/launchctl', ['print', domain]);
if (spawnSync('/bin/launchctl', ['print', label], { timeout: 5000 }).status === 0) {
  throw new Error('当前用户已经加载了 Planloom launchd 作业。');
}

const release = realpathSync(process.argv[2]);
const version = basename(release).match(/^Planloom-([0-9]+\.[0-9]+\.[0-9]+(?:[.-][a-zA-Z0-9.-]+)?)$/u)?.[1];
if (!version) throw new Error('解包目录名必须包含发行版本。');
const migrationPaths = run('/usr/bin/unzip', ['-Z1', join(release, 'server.jar')]);
const migrationVersions = [...migrationPaths.matchAll(/^BOOT-INF\/classes\/db\/migration\/V(\d+)__[^\n]+\.sql$/gmu)]
  .map(match => Number(match[1]));
if (migrationVersions.length === 0) throw new Error('发行包缺少 Flyway 迁移');
const schemaVersion = Math.max(...migrationVersions);
const taskName = '发行验收任务';
const goalName = '发行验收目标';
const releasePort = Number(process.env.PLANLOOM_RELEASE_PORT ?? 18080);
if (!Number.isInteger(releasePort) || releasePort < 1 || releasePort > 65535) {
  throw new Error('PLANLOOM_RELEASE_PORT 必须是 1–65535 的整数。');
}
const address = `http://127.0.0.1:${releasePort}`;

async function service() {
  const status = run(cli, ['status']);
  const cliPid = Number(status.match(/PID (\d+)/u)?.[1]);
  const launchPid = Number(run('/bin/launchctl', ['print', label]).match(/^\s*pid = (\d+)/mu)?.[1]);
  const response = await fetch(address + '/api/health', { signal: AbortSignal.timeout(5000) });
  const { data } = await response.json();
  return {
    pid: data.pid,
    health: `${response.status} ${data.service} ${data.status}`,
    managed: cliPid === data.pid && launchPid === data.pid,
  };
}

async function preparePlanningSpace(pid) {
  const client = new Client({ name: 'planloom-release-verification', version: '1.0.0' });
  try {
    await client.connect(new StdioClientTransport({
      command: process.execPath,
      args: [join(app, 'local/dist/planloom-mcp.js')],
    }), { timeout: 15_000 });
    const identity = client.getServerVersion();
    const health = await client.callTool({ name: 'get_health', arguments: {} }, { timeout: 15_000 });
    const data = health.structuredContent;
    const created = await client.callTool({ name: 'create_goal', arguments: { name: goalName } }, { timeout: 15_000 });
    if (created.isError) throw new Error('无法创建发行验证用目标');
    return {
      name: identity?.name,
      version: identity?.version,
      health: health.isError ? 'error' : `${data?.service} ${data?.status}`,
      boundToInstalledService: data?.pid === pid,
    };
  } finally {
    await client.close();
  }
}

run(join(release, '安装 Planloom.command'), [process.execPath], { stdio: ['ignore', 'inherit', 'inherit'] });
try {
  const notifications = {
    executable: spawnSync('/bin/test', ['-x', notificationHelper], { timeout: 5000 }).status === 0,
    codesign: spawnSync('/usr/bin/codesign', ['--verify', '--strict', notificationApp], {
      timeout: 5000, stdio: 'inherit',
    }).status === 0,
  };
  run(cli, ['start']);
  const before = await service();
  const mcp = await preparePlanningSpace(before.pid);
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ locale: 'zh-CN' });
    page.setDefaultTimeout(15_000);
    await page.goto(address);
    const schedule = page.getByRole('link', { name: '前往作息配置', exact: true });
    await schedule.waitFor();
    const initialPath = new URL(page.url()).pathname.replace(/\d{4}-\d{2}-\d{2}$/u, ':date');
    await page.getByRole('navigation', { name: '主导航', exact: true }).getByRole('link', { name: '任务', exact: true }).click();
    await page.getByRole('button', { name: '新建任务' }).click();
    const dialog = page.getByRole('dialog', { name: '新建任务' });
    await dialog.getByRole('textbox', { name: '名称（必填）' }).fill(taskName);
    await dialog.getByRole('checkbox', { name: goalName, exact: true }).check();
    const [created] = await Promise.all([
      page.waitForResponse(response => response.request().method() === 'POST' && response.url() === address + '/api/tasks/root'),
      dialog.getByRole('button', { name: '新建', exact: true }).click(),
    ]);
    const task = page.getByRole('link', { name: taskName, exact: true });
    await task.waitFor();
    const taskUrl = new URL(await task.getAttribute('href'), address).href;

    console.log(run(cli, ['stop']).trim());
    run(cli, ['start']);
    const after = await service();
    const reopened = await browser.newPage({ locale: 'zh-CN' });
    await reopened.goto(taskUrl);
    const title = reopened.getByRole('heading', { level: 1, name: taskName, exact: true });
    await title.waitFor({ timeout: 15_000 });
    const database = run('/usr/bin/sqlite3', ['-readonly', join(workspace, 'planloom.db'),
      'PRAGMA integrity_check; SELECT version FROM flyway_schema_history ORDER BY installed_rank DESC LIMIT 1;']).trim();
    const observed = {
      initialPath,
      notifications,
      mcp,
      health: [before.health, after.health],
      managed: [before.managed, after.managed],
      restarted: before.pid !== after.pid,
      created: created.status(),
      readBack: (await title.innerText()).trim(),
      database,
    };
    console.log(JSON.stringify(observed, null, 2));
    deepStrictEqual(observed, {
      initialPath: '/day/:date',
      notifications: { executable: true, codesign: true },
      mcp: { name: 'planloom', version, health: 'planloom UP', boundToInstalledService: true },
      health: ['200 planloom UP', '200 planloom UP'],
      managed: [true, true],
      restarted: true,
      created: 201,
      readBack: '发行验收任务',
      database: 'ok\n' + schemaVersion,
    });
  } finally {
    await browser.close();
  }
} finally {
  const stopped = spawnSync(cli, ['stop'], { stdio: 'inherit', timeout: 60_000 });
  if (stopped.status !== 0) {
    console.error('无法停止验收服务。', stopped.error ?? stopped.status);
    process.exitCode = 1;
  }
}
