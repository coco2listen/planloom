import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

import { expect, test } from 'vitest';
import { inspectLaunchJob } from '../dist/launchd.js';

const cli = fileURLToPath(new URL('../dist/planloom.js', import.meta.url));
const domain = 'gui/' + process.getuid();

async function runProbe(kind) {
  const home = await realpath(await mkdtemp(join(tmpdir(), 'planloom-' + kind + '-')));
  const app = join(home, 'app');
  const codex = join(home, 'codex');
  await Promise.all([mkdir(app), mkdir(codex)]);
  const service = createServer();
  await new Promise(resolve => service.listen(0, '127.0.0.1', resolve));
  const { port } = service.address();
  await new Promise(resolve => service.close(resolve));
  const label = 'com.planloom.test.' + createHash('sha256').update(app).digest('hex').slice(0, 16);
  const target = domain + '/' + label;
  const config = join(app, label + '.plist');
  const launchctl = (...args) => execFileSync('/bin/launchctl', args, { encoding: 'utf8', timeout: 15_000 });
  const workspace = kind === 'start-stop' ? join(home, 'workspace') : undefined;
  await writeFile(join(app, 'config.json'), JSON.stringify({ port, workspace }));
  await writeFile(join(app, 'server.jar'), '');
  const java = join(app, 'java');
  const entry = join(app, 'service.mjs');
  const cliStartsService = kind === 'start-timeout' || kind === 'start-stop';
  const args = cliStartsService ? [java, process.execPath, entry, join(app, 'server.jar')] : [process.execPath, entry];
  if (cliStartsService) {
    await writeFile(java, '#!/bin/sh\nif [ "$1" = "-version" ]; then echo \'openjdk version "25"\' >&2; exit 0; fi\n'
      + (kind === 'start-timeout' ? 'exec /bin/sleep 60\n' : 'exec "$1" "$2"\n'), { mode: 0o700 });
  }
  if (kind !== 'start-timeout') {
    const stopHandler = kind === 'start-stop' ? '' : "process.on('SIGTERM', () => {});";
    await writeFile(entry, `import { createServer } from 'node:http';\n${stopHandler}\ncreateServer((_, res) => {
      res.end(JSON.stringify({ data: {service:'planloom',pid:process.pid + ${kind === 'pid-mismatch' ? 1 : 0},status:'UP'} }));
    }).listen(${port}, '127.0.0.1');\n`);
  }
  const plist = {
    Label: label,
    ProgramArguments: args,
    RunAtLoad: false,
    WorkingDirectory: app,
  };
  execFileSync('/usr/bin/plutil', ['-convert', 'xml1', '-o', config, '--', '-'], { input: JSON.stringify(plist) });
  const run = command => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cli, command], {
      env: { HOME: home, CODEX_HOME: codex, PLANLOOM_HOME: app, PATH: '/usr/bin:/bin:/usr/sbin:/sbin' },
    });
    let output = '';
    for (const stream of [child.stdout, child.stderr]) stream.setEncoding('utf8').on('data', value => { output += value; });
    child.once('error', reject);
    child.once('close', status => resolve({ status, output: output.trim()
      .replaceAll(app, '<应用目录>').replaceAll(String(port), '<端口>').replace(/PID \d+/gu, 'PID <pid>') }));
  });
  try {
    if (kind === 'start-timeout') return await run('start');
    if (kind === 'start-stop') return { start: await run('start'), status: await run('status'), stop: await run('stop') };
    launchctl('bootstrap', domain, config);
    launchctl('kickstart', target);
    const deadline = Date.now() + 5_000;
    let ready = false;
    while (Date.now() < deadline) {
      ready = await fetch('http://127.0.0.1:' + port + '/api/health', {
        signal: AbortSignal.timeout(Math.max(1, deadline - Date.now())),
      }).then(response => response.ok, () => false);
      if (ready) break;
      await delay(100);
    }
    if (!ready) throw new Error(kind + '：健康探测 5 秒内未就绪');
    return { status: await run('status'), stop: await run('stop') };
  } finally {
    try {
      const job = inspectLaunchJob(target, [config], 15_000);
      if (job === undefined) throw new Error(kind + '：无法核对隔离 launchd 作业');
      if (job?.path === config) {
        try {
          if (job.pid) launchctl('kill', 'SIGKILL', target);
        } finally {
          launchctl('bootout', target);
        }
      }
    } finally {
      await rm(home, { recursive: true, force: true });
    }
  }
}

test('正常启停通过 launchd 与服务状态确认', async () => {
  expect(await runProbe('start-stop')).toMatchInlineSnapshot(`
    {
      "start": {
        "output": "Planloom 运行中（受管进程），PID <pid>。",
        "status": 0,
      },
      "status": {
        "output": "Planloom 运行中（受管进程），PID <pid>。
    启动方式：手动启动
    服务地址：http://127.0.0.1:<端口>
    日志：<应用目录>/logs",
        "status": 0,
      },
      "stop": {
        "output": "Planloom 已停止。",
        "status": 0,
      },
    }
  `);
}, 55_000);

test('真实 launchd 作业中区分身份不符、启动超时及停止超时', async () => {
  const probes = ['start-timeout', 'stop-timeout', 'pid-mismatch'];
  const output = await Promise.all(probes.map(runProbe));
  expect(Object.fromEntries(probes.map((probe, index) => [probe, output[index]]))).toMatchSnapshot();
}, 55_000);
