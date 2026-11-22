import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, realpath, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

const jar = process.env.PLANLOOM_TEST_JAR;
const cli = fileURLToPath(new URL('../dist/planloom.js', import.meta.url));

test.skipIf(!jar)('隔离 launchd 的 CLI 启停刷新快照，文件错误不阻止关停', async () => {
  const home = await realpath(await mkdtemp(join(tmpdir(), 'planloom-cli-snapshot-')));
  const app = join(home, 'app');
  const workspace = join(home, 'workspace');
  const file = join(workspace, 'snapshot/planloom-snapshot.html');
  const logs = join(app, 'logs');
  const label = 'com.planloom.test.' + createHash('sha256').update(app).digest('hex').slice(0, 16);
  const target = 'gui/' + process.getuid() + '/' + label;
  const plist = join(app, label + '.plist');
  const server = join(app, 'server.jar');
  const env = { HOME: home, PLANLOOM_HOME: app, PATH: '/usr/bin:/bin:/usr/sbin:/sbin' };
  const listener = createServer();
  await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve));
  const { port } = listener.address();
  await new Promise(resolve => listener.close(resolve));
  const address = 'http://127.0.0.1:' + port;

  try {
    await mkdir(logs, { recursive: true });
    await symlink(await realpath(jar), server);
    await writeFile(join(app, 'config.json'), JSON.stringify({ port, workspace }));
    await writeFile(join(app, 'test-clock.json'), JSON.stringify({ mode: 'FIXED', instant: '2026-11-21T15:00:00Z' }));
    const javaHome = process.env.JAVA_HOME ?? execFileSync('/usr/libexec/java_home', ['-v', '25'], { encoding: 'utf8' }).trim();
    await writeFile(plist, JSON.stringify({
      Label: label, RunAtLoad: false, EnvironmentVariables: env, WorkingDirectory: app,
      ProgramArguments: [join(javaHome, 'bin/java'), '--enable-native-access=ALL-UNNAMED',
        '-Duser.home=' + home, '-Duser.timezone=UTC', '-Dspring.profiles.active=test', '-jar', server],
      StandardOutPath: join(logs, 'stdout.log'), StandardErrorPath: join(logs, 'stderr.log'),
    }));
    execFileSync('/usr/bin/plutil', ['-convert', 'xml1', plist]);

    const command = value => {
      const result = spawnSync(process.execPath, [cli, value], { env, encoding: 'utf8', timeout: 55_000 });
      return [result.status, (result.stdout + result.stderr).trim()
        .replaceAll(home, '<隔离目录>').replaceAll(String(port), '<端口>').replace(/PID \d+/gu, 'PID <pid>')
        .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/gu, '<时刻>')];
    };
    const receipt = async () => {
      const { phase, result } = JSON.parse(await readFile(join(app, 'runtime-snapshot.json'), 'utf8'));
      return { phase, result };
    };
    let csrf;
    async function request(path, data) {
      const headers = { 'Sec-Fetch-Site': 'same-origin' };
      if (data) Object.assign(headers, { 'Content-Type': 'application/json', Origin: address, Cookie: csrf,
        'X-XSRF-TOKEN': decodeURIComponent(csrf.split('=')[1]), 'Idempotency-Key': 'snapshot-lifecycle-activity' });
      const response = await fetch(address + '/api' + path, {
        headers, method: data ? 'POST' : 'GET', body: data ? JSON.stringify(data) : undefined,
        signal: AbortSignal.timeout(5000),
      });
      csrf = response.headers.getSetCookie().find(cookie => cookie.startsWith('XSRF-TOKEN='))?.split(';')[0] ?? csrf;
      const body = await response.json();
      if (!response.ok) throw new Error(path + ': ' + JSON.stringify(body));
      return body.data;
    }

    const verifyStart = async (output) => {
      if (output[0] === 0) return;
      const diagnostics = await Promise.all(['stdout.log', 'stderr.log'].map(path => readFile(join(logs, path), 'utf8')));
      const job = spawnSync('/bin/launchctl', ['print', target], { encoding: 'utf8' });
      throw new Error([output[1], ...diagnostics.map(log => log.split('\n').slice(-25).join('\n')), job.stdout, job.stderr].join('\n'));
    };
    const start = command('start');
    await verifyStart(start);
    const businessDate = (await request('/settings/business-day')).currentBusinessDay.businessDate;
    const statusBeforeStop = (await request('/snapshot')).fileState;
    const tag = (await request('/schedule')).activityTags.find(item => item.name === '学习');
    await request('/days/' + businessDate + '/unplanned-activities', {
      activityTagId: tag.activityTagId, name: '停止前的最新活动',
    });
    const stop = command('stop');
    const stoppedFile = await readFile(file, 'utf8');
    const stoppedReceipt = await receipt();
    await rename(file, file + '.saved');
    const restart = command('start');
    await verifyStart(restart);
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
