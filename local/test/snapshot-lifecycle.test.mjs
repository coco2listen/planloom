import { execFileSync, spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { expect, test } from 'vitest';

const release = process.env.PLANLOOM_TEST_RELEASE;

test.skipIf(!release)('正式安装的启动和停止刷新快照，文件错误不阻止关停', async () => {
  const home = await realpath(await mkdtemp(join(tmpdir(), 'Planloom 启停快照 & ')));
  const app = join(home, 'Library/Application Support/Planloom');
  const codex = join(home, 'codex');
  const workspace = join(home, 'workspace');
  const file = join(workspace, 'snapshot/planloom-snapshot.html');
  const cli = join(home, '.local/bin/planloom');
  const target = 'gui/' + process.getuid() + '/com.planloom.local';
  const plist = join(app, 'com.planloom.local.plist');
  const env = { HOME: home, CODEX_HOME: codex, PATH: '/usr/bin:/bin:/usr/sbin:/sbin' };
  const listener = createServer();
  await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve));
  const { port } = listener.address();
  await new Promise(resolve => listener.close(resolve));
  const address = 'http://127.0.0.1:' + port;
  try {
    await Promise.all([mkdir(app, { recursive: true }), mkdir(codex), mkdir(workspace)]);
    await writeFile(join(app, 'config.json'), JSON.stringify({ port }));
    execFileSync(join(release, '安装 Planloom.command'), [process.execPath, '', ''], {
      env, stdio: 'pipe', timeout: 20_000,
    });
    const command = value => {
      const result = spawnSync(cli, [value], { env, encoding: 'utf8', timeout: 55_000 });
      return [result.status, (result.stdout + result.stderr).trim()
        .replaceAll(home, '<隔离 HOME>').replaceAll(String(port), '<端口>').replace(/PID \d+/gu, 'PID <pid>')
        .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/gu, '<时刻>')];
    };
    const receipt = async () => {
      const result = JSON.parse(await readFile(join(app, 'runtime-snapshot.json'), 'utf8'));
      return { phase: result.phase, result: result.result };
    };
    let csrf;
    let key = 0;
    async function request(path, data) {
      const headers = { 'Sec-Fetch-Site': 'same-origin' };
      if (data) Object.assign(headers, { 'Content-Type': 'application/json', Origin: address,
        Cookie: csrf, 'X-XSRF-TOKEN': decodeURIComponent(csrf.split('=')[1]), 'Idempotency-Key': 'lifecycle-' + ++key });
      const result = await fetch(address + '/api' + path, {
        headers, method: data ? 'POST' : 'GET', body: data ? JSON.stringify(data) : undefined,
        signal: AbortSignal.timeout(5000),
      });
      csrf = result.headers.getSetCookie().find(cookie => cookie.startsWith('XSRF-TOKEN='))?.split(';')[0] ?? csrf;
      const body = await result.json();
      if (!result.ok) throw new Error(path + ': ' + JSON.stringify(body));
      return body.data;
    }
    const start = command('start');
    await request('/setup');
    await request('/setup', { location: workspace, name: '启停快照', zoneId: 'Asia/Shanghai', boundaryTime: '04:00' });
    for (let attempt = 0; attempt < 100; attempt++) {
      if ((await request('/setup')).status === 'COMPLETED') break;
      await delay(50);
    }
    const businessDate = (await request('/settings/business-day')).currentBusinessDay.businessDate;
    const statusBeforeStop = (await request('/snapshot')).fileState;
    const tag = (await request('/schedule')).activityTags.find(item => item.name === '学习');
    await request('/days/' + businessDate + '/unplanned-activities', {
      activityTagId: tag.activityTagId, name: '停止前的最新活动',
    });
    const stop = command('stop');
    const stoppedFile = await readFile(file, 'utf8');
    const stoppedReceipt = await receipt();
    const otherJava = join(home, 'Java 25 替代入口');
    const javaHome = execFileSync('/usr/libexec/java_home', ['-v', '25'], { encoding: 'utf8' }).trim();
    await writeFile(otherJava, '#!/bin/sh\nexec "' + javaHome + '/bin/java" "$@"\n', { mode: 0o700 });
    const upgraded = spawnSync(process.execPath, [join(release, 'local/dist/install-planloom.js'), release, otherJava, '', ''], {
      env, encoding: 'utf8', timeout: 20_000,
    });
    const unloaded = spawnSync('/bin/launchctl', ['print', target], { encoding: 'utf8' });
    await rename(file, file + '.saved');
    const restart = command('start');
    const reloaded = execFileSync('/bin/launchctl', ['print', target], { encoding: 'utf8' });
    const restartedFile = await readFile(file, 'utf8');
    const startedReceipt = await receipt();
    const statusAfterStart = (await request('/snapshot')).fileState;
    await rename(file, file + '.restart');
    await mkdir(file);
    await writeFile(join(file, '用户文件'), '保留');
    const failedStop = command('stop');
    const failureReceipt = await receipt();
    const finalStatus = command('status');
    const userFile = await readFile(join(file, '用户文件'), 'utf8');

    expect({ start, statusBeforeStop, stop, stoppedReceipt, fileIncludesLatest: stoppedFile.includes('停止前的最新活动'),
      reinstall: [upgraded.status, unloaded.stderr.includes('Could not find service'), reloaded.includes(otherJava)],
      restart, statusAfterStart, startedReceipt, startupFileIncludesLatest: restartedFile.includes('停止前的最新活动'),
      failedStop, failureReceipt, finalStatus, userFile }).toMatchSnapshot();
  } finally {
    const state = spawnSync('/bin/launchctl', ['print', target], { encoding: 'utf8', timeout: 5000 });
    if (state.stdout?.includes(plist)) {
      execFileSync('/bin/launchctl', ['bootout', target], { timeout: 15_000 });
    }
    await rm(home, { recursive: true, force: true });
  }
}, 180_000);
