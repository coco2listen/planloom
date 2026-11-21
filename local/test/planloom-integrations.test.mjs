import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

const local = fileURLToPath(new URL('../', import.meta.url));
const command = resolve(local, '../安装 AI 集成.command');
const approval = '# original\napproval_policy = "on-request"\nsandbox_mode = "read-only"\n';
const skillNames = ['goal-planning', 'plan-tomorrow'];
const codex = spawnSync('/bin/zsh', ['-fc', 'command -v codex'], { encoding: 'utf-8' }).stdout?.trim() ?? '';
const realCodexTest = test.skipIf(!codex.startsWith('/'));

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
  const env = { HOME: home, CODEX_HOME: codexHome, PLANLOOM_HOME: app, PATH: [bin, '/usr/bin', '/bin'].join(':') };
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

  return { root, home, app, bin, config, programs, mcp, run, snapshot, observe,
    install: (...args) => run(process.execPath, [installer, ...args], { ...env, PATH: '/usr/bin:/bin' }),
    pathRecord: (value) => writeFileSync(programs, JSON.stringify({ node: join(bin, 'node'), ...value })),
    realCodex: (...args) => run(codex, args),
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
