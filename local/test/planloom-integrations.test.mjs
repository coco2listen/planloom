import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { expect, test } from 'vitest';

const local = fileURLToPath(new URL('../', import.meta.url));
const command = resolve(local, '../安装 AI 集成.command');
const approval = '# original\napproval_policy = "on-request"\nsandbox_mode = "read-only"\n';
const skillNames = ['goal-planning', 'plan-tomorrow'];
const codex = spawnSync('/bin/zsh', ['-fc', 'command -v codex'], { encoding: 'utf-8' }).stdout?.trim() ?? '';
const realCodexTest = test.skipIf(!codex.startsWith('/'));
const claude = spawnSync('/bin/zsh', ['-fc', 'command -v claude'], { encoding: 'utf-8' }).stdout?.trim() ?? '';

function sandbox(t) {
  const root = mkdtempSync(join(tmpdir(), 'planloom test ; $ \' '));
  t.onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, 'home');
  const codexHome = join(root, 'codex');
  const app = join(root, 'app');
  const bin = join(root, 'bin');
  const cwd = join(root, 'conversation');
  const dist = join(app, 'local', 'dist');
  const config = join(codexHome, 'config.toml');
  const programs = join(app, 'integration-programs.json');
  const installer = join(dist, 'planloom-integrations.js');
  const mcp = join(dist, 'planloom-mcp.js');
  const env = { HOME: home, CODEX_HOME: codexHome, CLAUDE_CONFIG_DIR: join(root, 'claude'), PLANLOOM_HOME: app, PATH: [bin, '/usr/bin', '/bin'].join(':') };
  for (const path of [home, codexHome, bin, cwd, dist]) mkdirSync(path, { recursive: true });
  const packageFile = join(app, 'local', 'package.json');
  writeFileSync(packageFile, '{"type":"module"}');
  if (existsSync(join(local, 'dist', 'planloom-integrations.js'))) {
    copyFileSync(join(local, 'dist', 'planloom-integrations.js'), installer);
  }
  writeFileSync(mcp, 'export {};\n');
  for (const skill of skillNames) {
    const dir = join(app, 'skills', skill);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'SKILL.md'), '# Fixture\n');
  }
  writeFileSync(config, approval);
  symlinkSync(process.execPath, join(bin, 'node'));
  if (codex.startsWith('/')) symlinkSync(codex, join(bin, 'codex'));

  function run(file, args, environment = env) {
    return spawnSync(file, args, { cwd, env: environment, encoding: 'utf-8', timeout: 20000 });
  }

  function snapshot(observed) {
    const normalized = JSON.stringify(observed, null, 2)
      .replaceAll(root, '<sandbox>')
      .replace(/"checkedAt": "[^"]+"/g, '"checkedAt": "<check time>"');
    expect(JSON.parse(normalized)).toMatchSnapshot();
  }

  function observe(result) {
    return { exit: result.status, stderr: result.stderr, output: JSON.parse(result.stdout || 'null') };
  }

  return { root, home, app, bin, config, programs, installer, mcp, cwd, env, run, snapshot, observe,
    install: (...args) => run(process.execPath, [installer, ...args], { ...env, PATH: '/usr/bin:/bin' }),
    pathRecord: (value) => writeFileSync(programs, JSON.stringify({ node: join(bin, 'node'), ...value })),
    realCodex: (...args) => run(codex, args),
    realClaude: (...args) => run(claude, args),
  };
}

realCodexTest('快捷安装保留稳定入口路径、转义路径并按真实配置报告重跑', (t) => {
  const test = sandbox(t);
  const first = test.run(command, []);
  const configAfter = readFileSync(test.config, 'utf-8');
  const before = lstatSync(test.config, { bigint: true });
  const second = test.run(command, []);
  test.snapshot({
    first: test.observe(first),
    second: test.observe(second),
    programPaths: existsSync(test.programs) ? JSON.parse(readFileSync(test.programs, 'utf-8')) : null,
    registration: JSON.parse(test.realCodex('mcp', 'get', '--json', 'planloom').stdout || 'null')?.transport,
    skills: skillNames.map((skill) => {
      const path = join(test.home, '.agents', 'skills', skill);
      return existsSync(path) ? readlinkSync(path) : null;
    }),
    approvalsPreserved: configAfter.startsWith(approval),
    configUnchangedOnRerun: configAfter === readFileSync(test.config, 'utf-8') &&
      before.mtimeNs === lstatSync(test.config, { bigint: true }).mtimeNs,
  });
});

test('区分未记录的程序与已失效的稳定路径', (t) => {
  const test = sandbox(t);
  const missing = test.install('install', 'CODEX', 'MCP');
  const removed = join(test.bin, 'old-codex');
  symlinkSync(join(test.root, 'removed-codex'), removed);
  test.pathRecord({ codex: removed });
  const invalid = test.install('install', 'CODEX', 'MCP');
  test.snapshot({ missing: test.observe(missing), invalid: test.observe(invalid) });
});

test('通过记录路径找到辅助 Node，执行失败时不返回客户端原始输出', (t) => {
  const test = sandbox(t);
  const client = join(test.bin, 'broken-codex');
  const reached = join(test.root, 'node-executed');
  writeFileSync(client, `#!/usr/bin/env node
require('node:fs').writeFileSync(${JSON.stringify(reached)}, process.execPath)
console.error('SYNTHETIC_TEST_CREDENTIAL_FROM_CLIENT')
process.exitCode = 7
`, { mode: 0o700 });
  test.pathRecord({ codex: client });
  test.snapshot({
    outcome: test.observe(test.install('install', 'CODEX', 'MCP')),
    nodeExecuted: existsSync(reached),
    approvalConfigUnchanged: approval === readFileSync(test.config, 'utf-8'),
  });
});

realCodexTest('同名 MCP 指向其他程序时逐字节保留配置，同时安装两个 Skill', (t) => {
  const test = sandbox(t);
  const credential = 'SYNTHETIC_MCP_ENV_CREDENTIAL';
  const prepare = test.realCodex('mcp', 'add', 'planloom', '--env', 'API_KEY=' + credential, '--', '/usr/bin/true');
  const before = readFileSync(test.config, 'utf-8');
  test.pathRecord({ codex: join(test.bin, 'codex') });
  const result = test.install('install', 'CODEX', 'MCP', 'CODEX', 'SKILL');
  test.snapshot({
    prepareExit: prepare.status,
    configUnchanged: before === readFileSync(test.config, 'utf-8'),
    credentialsInOutput: (result.stdout + result.stderr).includes(credential),
    observed: test.observe(result),
  });
});

realCodexTest('同名 Skill 指向其他目录时保留链接，同时安装另一个 Skill 和 MCP', (t) => {
  const test = sandbox(t);
  const other = join(test.root, 'other skill');
  mkdirSync(other);
  const directory = join(test.home, '.agents', 'skills');
  mkdirSync(directory, { recursive: true });
  const existing = join(directory, 'goal-planning');
  symlinkSync(other, existing, 'dir');
  test.pathRecord({ codex: join(test.bin, 'codex') });
  test.snapshot({
    observed: test.observe(test.install('install', 'CODEX', 'SKILL', 'CODEX', 'MCP')),
    existing: readlinkSync(existing),
    added: readlinkSync(join(directory, 'plan-tomorrow')),
  });
});

test('在写入路径记录和客户端配置前拒绝不支持与重复的安装项', (t) => {
  const test = sandbox(t);
  const results = [
    ['CODEX', 'MCP', '--config', 'unexpected'],
    ['OTHER', 'MCP'],
    ['CODEX', 'SHELL'],
    ['CODEX', 'SKILL', 'CODEX', 'SKILL'],
    ['CODEX'],
    [],
  ].map((items) => test.observe(test.install('install', ...items)));
  test.snapshot({
    results,
    programsWritten: existsSync(test.programs),
    configUnchanged: approval === readFileSync(test.config, 'utf-8'),
  });
});

realCodexTest('两个 Planloom 应用争用同一隔离 Codex 配置时不会覆盖先发注册', { timeout: 15_000 }, async (t) => {
  const first = sandbox(t);
  const second = sandbox(t);
  const entered = join(first.root, 'add-entered');
  const release = join(first.root, 'finish-add');
  const delayedClient = join(first.bin, 'delayed-codex');
  writeFileSync(delayedClient, `#!/usr/bin/env node
const { spawnSync } = require('node:child_process');
const { existsSync, writeFileSync } = require('node:fs');
const { setTimeout: delay } = require('node:timers/promises');
async function main() {
  const args = process.argv.slice(2);
  if (args[0] === 'mcp' && args[1] === 'add') {
    writeFileSync(${JSON.stringify(entered)}, '');
    while (!existsSync(${JSON.stringify(release)})) await delay(10);
  }
  process.exitCode = spawnSync(${JSON.stringify(codex)}, args, { stdio: 'inherit' }).status ?? 1;
}
void main();
`, { mode: 0o700 });
  first.pathRecord({ codex: delayedClient });
  second.pathRecord({ codex: join(second.bin, 'codex') });
  const args = ['install', 'CODEX', 'MCP'];
  const child = spawn(process.execPath, [first.installer, ...args], { cwd: first.cwd, env: first.env });
  const closed = once(child, 'close');
  let stdout = '';
  child.stdout.setEncoding('utf-8').on('data', chunk => { stdout += chunk; });

  const deadline = Date.now() + 4000;
  try {
    while (!existsSync(entered)) {
      if (child.exitCode !== null || Date.now() >= deadline) throw new Error('首个请求未进入官方 CLI 写入阶段');
      await delay(10);
    }
    // 两个不同的 HOME 通过显式 CODEX_HOME 指向同一配置，第二个使用目录别名。
    const alias = join(second.root, 'shared-codex');
    rmSync(second.config);
    symlinkSync(first.config, second.config);
    symlinkSync(second.env.CODEX_HOME, alias, 'dir');
    const secondEnv = { ...second.env, CODEX_HOME: alias };
    const concurrent = second.run(process.execPath, [second.installer, ...args], secondEnv);
    writeFileSync(release, '');
    const [firstExit] = await closed;
    const before = readFileSync(first.config, 'utf-8');
    const retry = second.run(process.execPath, [second.installer, ...args], secondEnv);
    const registration = JSON.parse(first.realCodex('mcp', 'get', '--json', 'planloom').stdout || 'null');
    first.snapshot({
      firstExit,
      firstItems: JSON.parse(stdout || 'null')?.items,
      concurrent: { exit: concurrent.status, response: JSON.parse(concurrent.stdout || 'null')?.error },
      retryItems: JSON.parse(retry.stdout || 'null')?.items?.map(({ outcome }) => outcome),
      configUnchangedOnRetry: before === readFileSync(first.config, 'utf-8'),
      registration: registration?.transport,
    });
  } finally {
    writeFileSync(release, '');
    await closed;
  }
});

realCodexTest('禁用本应用 MCP 时保留配置并指出安全的启用步骤', (t) => {
  const test = sandbox(t);
  test.pathRecord({ codex: join(test.bin, 'codex') });
  test.install('install', 'CODEX', 'MCP');
  const before = readFileSync(test.config, 'utf-8');
  // Codex 只通过配置设置 enabled，置于 MCP 表内而非其 env 子表内。
  const disabled = before.replace('[mcp_servers.planloom]\n', '[mcp_servers.planloom]\nenabled = false\n');
  writeFileSync(test.config, disabled);
  const status = JSON.parse(test.install('status').stdout);
  const attempt = JSON.parse(test.install('install', 'CODEX', 'MCP').stdout);
  test.snapshot({
    status: status.clients[0].mcp,
    items: attempt.items,
    statusAfter: attempt.status.clients[0].mcp,
    configUnchanged: disabled === readFileSync(test.config, 'utf-8'),
    enabled: JSON.parse(test.realCodex('mcp', 'get', '--json', 'planloom').stdout).enabled,
  });
});

realCodexTest('已注册 MCP 在 Node 或 MCP 入口失效时报告路径已失效', (t) => {
  const test = sandbox(t);
  test.pathRecord({ codex: join(test.bin, 'codex') });
  test.install('install', 'CODEX', 'MCP');
  const before = readFileSync(test.config, 'utf-8');
  const node = join(test.bin, 'node');
  const attempt = () => {
    const result = JSON.parse(test.install('install', 'CODEX', 'MCP').stdout);
    return { items: result.items, status: result.status.clients[0].mcp };
  };
  rmSync(node);
  const missingNode = attempt();
  symlinkSync(process.execPath, node);
  rmSync(test.mcp);
  test.snapshot({
    missingNode,
    missingEntry: attempt(),
    configUnchanged: before === readFileSync(test.config, 'utf-8'),
  });
});

test.skipIf(!claude.startsWith('/'))('Claude Code 新增注册读回无法确认参数边界时报告待核实，重跑保留同名项', { timeout: 30_000 }, (t) => {
  const test = sandbox(t);
  const client = join(test.bin, 'claude');
  symlinkSync(claude, client);
  test.pathRecord({ claude: client });
  const attempt = () => JSON.parse(test.install('install', 'CLAUDE_CODE', 'MCP').stdout);
  const first = attempt();
  const config = join(test.env.CLAUDE_CONFIG_DIR, '.claude.json');
  const registration = () => JSON.parse(readFileSync(config, 'utf-8')).mcpServers?.planloom;
  const before = registration();
  const retry = attempt();
  test.snapshot({
    first: first.items,
    confirmedByClient: test.realClaude('mcp', 'get', 'planloom').status,
    compatibility: first.status.clients[1].compatibility,
    retry: retry.items,
    registration: registration(),
    registrationUnchanged: JSON.stringify(before) === JSON.stringify(registration()),
  });
});
