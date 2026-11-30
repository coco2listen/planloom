import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

test('未启动的独立实例区分状态查询、重复停止和端口冲突', async () => {
  const directory = await realpath(await mkdtemp(join(tmpdir(), 'planloom-cli-')));
  const app = join(directory, 'application');
  const codex = join(directory, 'codex');
  const occupied = createServer((_request, response) => { response.writeHead(404).end(); });
  try {
    await mkdir(app);
    await mkdir(codex);
    await new Promise(resolve => occupied.listen(0, '127.0.0.1', resolve));
    const { port } = occupied.address();
    await writeFile(join(app, 'config.json'), JSON.stringify({ port }));
    const entry = join(dirname(fileURLToPath(import.meta.url)), '../dist/planloom.js');
    const run = command => new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [entry, command], {
        env: { HOME: directory, CODEX_HOME: codex, PLANLOOM_HOME: app, PATH: '/usr/bin:/bin:/usr/sbin:/sbin' },
      });
      let text = '';
      child.stdout.setEncoding('utf8').on('data', data => { text += data; });
      child.stderr.setEncoding('utf8').on('data', data => { text += data; });
      child.once('error', reject);
      child.once('close', code => resolve([code, text.trim().replaceAll(String(port), '<端口>')
        .replaceAll(app, '<应用目录>')]));
    });

    const conflict = await run('start');
    await new Promise(resolve => occupied.close(resolve));
    const status = await run('status');
    const stop = await run('stop');
    const label = 'com.planloom.test.' + createHash('sha256').update(app).digest('hex').slice(0, 16);
    await writeFile(join(app, label + '.plist'), JSON.stringify({
      Label: label, RunAtLoad: false, ProgramArguments: ['/usr/bin/java', '-jar', join(app, 'server.jar')],
      WorkingDirectory: directory,
    }));
    const wrongWorkingDirectory = await run('status');
    await writeFile(join(app, 'config.json'), '{');
    const invalidConfig = await run('status');
    expect({ conflict, status, stop, invalidConfig, wrongWorkingDirectory }).toMatchInlineSnapshot(`
      {
        "conflict": [
          1,
          "端口 <端口> 已被占用。",
        ],
        "invalidConfig": [
          1,
          "INVALID_CONFIG：Planloom 本地配置不是有效的 JSON：<应用目录>/config.json",
        ],
        "status": [
          1,
          "Planloom 已停止。
      启动方式：手动启动
      服务地址：http://127.0.0.1:<端口>
      日志：<应用目录>/logs",
        ],
        "stop": [
          0,
          "Planloom 已停止。",
        ],
        "wrongWorkingDirectory": [
          1,
          "Planloom 已停止。
      启动方式：启动配置无法识别
      服务地址：http://127.0.0.1:<端口>
      日志：<应用目录>/logs",
        ],
      }
    `);
  } finally {
    if (occupied.listening) await new Promise(resolve => occupied.close(resolve));
    await rm(directory, { force: true, recursive: true });
  }
}, 15_000);
