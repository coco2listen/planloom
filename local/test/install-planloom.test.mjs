import { spawnSync } from 'node:child_process';
import { mkdirSync, symlinkSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

test('正式安装保留原配置、独立登记客户端入口，同时拒绝测试时钟', async () => {
  const occupied = createServer();
  await new Promise(resolve => occupied.listen(0, '127.0.0.1', resolve));
  const { port } = occupied.address();
  await new Promise(resolve => occupied.close(resolve));
  const fixture = realpathSync(mkdtempSync(join(tmpdir(), 'Planloom 安装 & ')));
  try {
    const release = join(fixture, '发行目录 &');
    const home = join(fixture, '用户目录 &');
    const codexHome = join(fixture, 'Codex 配置');
    const app = join(home, 'Library/Application Support/Planloom');
    for (const path of [join(release, 'local/dist'), join(release, 'local/bin'), join(release, 'skills'), app, codexHome]) {
      mkdirSync(path, { recursive: true });
    }
    writeFileSync(join(release, 'server.jar'), '服务制品');
    writeFileSync(join(release, 'local/bin/planloom'), '#!/bin/zsh\n', { mode: 0o700 });
    writeFileSync(join(home, '.local'), '权限模拟：父路径是文件');
    const workspace = join(fixture, '已有空间');
    const config = JSON.stringify({ port, workspace, name: '原名' });
    writeFileSync(join(app, 'config.json'), config);
    const entry = join(dirname(fileURLToPath(import.meta.url)), '../dist/install-planloom.js');
    const javaHome = process.env.PLANLOOM_VERIFY_JAVA_HOME
      || spawnSync('/usr/libexec/java_home', ['-v', '25'], { encoding: 'utf8' }).stdout.trim();
    // 正式安装入口拒绝 PLANLOOM_HOME，夹具使用临时 HOME 和独立的 launchctl 结果。
    const launchctl = join(fixture, 'launchctl-fixture.cjs');
    writeFileSync(launchctl, `
      const childProcess = require('node:child_process');
      const spawnSync = childProcess.spawnSync;
      childProcess.spawnSync = (program, args, options) => {
        if (program !== '/bin/launchctl') return spawnSync(program, args, options);
        if (args[0] === 'print') return { status: 113, stdout: '', stderr: 'Could not find service' };
        throw new Error('安装夹具收到未预期的 launchctl 操作：' + args[0]);
      };
      require('node:module').syncBuiltinESMExports();
    `);
    const run = (env = {}) => spawnSync(process.execPath,
      ['--require', launchctl, entry, release, join(javaHome, 'bin/java'), '', ''], {
        env: { HOME: home, CODEX_HOME: codexHome, PATH: '/usr/bin:/bin:/usr/sbin:/sbin', ...env },
        encoding: 'utf8',
      });
    const missingArgs = spawnSync(process.execPath, [entry, release], { encoding: 'utf8' });
    const installed = run();
    const configAfterInstall = readFileSync(join(app, 'config.json'), 'utf8');
    const programs = JSON.parse(readFileSync(join(app, 'integration-programs.json'), 'utf8'));
    const agents = join(home, 'Library/LaunchAgents');
    mkdirSync(agents, { recursive: true });
    const auto = join(agents, 'com.planloom.local.plist');
    const previousJava = '/旧路径/java';
    const readPlist = path => JSON.parse(spawnSync('/usr/bin/plutil', ['-convert', 'json', '-o', '-', '--', path], {
      encoding: 'utf8',
    }).stdout);
    const prior = { ...readPlist(join(app, 'com.planloom.local.plist')), RunAtLoad: true };
    prior.ProgramArguments[0] = previousJava;
    writeFileSync(auto, JSON.stringify(prior));
    rmSync(join(home, '.local'));
    mkdirSync(join(home, '.local/bin'), { recursive: true });
    symlinkSync('/usr/bin/true', join(home, '.local/bin/planloom'));
    const refreshed = run();
    const refreshedAuto = readPlist(auto);
    await new Promise(resolve => occupied.listen(port, '127.0.0.1', resolve));
    writeFileSync(join(release, 'server.jar'), '新制品');
    const portInUse = run();
    await new Promise(resolve => occupied.close(resolve));
    writeFileSync(join(app, 'test-clock.json'), '{}');
    const clockFile = run();
    const clockVariable = run({ SPRING_PROFILES_ACTIVE: 'test' });

    expect({
      install: [installed.status, installed.stdout.split('\n')[0].replaceAll(app, '<应用目录>')],
      missingArgs: [missingArgs.status, missingArgs.stderr.trim()],
      cliError: [installed.status, installed.stderr.trim().replaceAll(app, '<应用目录>')],
      cliConflict: [refreshed.status, refreshed.stderr.trim().replaceAll(app, '<应用目录>')],
      configAfterInstall: configAfterInstall.replace(String(port), '<端口>').replace(workspace, '<规划空间>'),
      portInUse: [portInUse.status, portInUse.stderr.trim().replace(String(port), '<端口>')],
      nodeRecorded: programs.node === process.execPath,
      refreshLogin: [refreshed.status, refreshedAuto.RunAtLoad, refreshedAuto.ProgramArguments[0] !== previousJava],
      service: readFileSync(join(app, 'server.jar'), 'utf8'),
      clockFile: [clockFile.status, clockFile.stderr.trim()],
      clockVariable: [clockVariable.status, clockVariable.stderr.trim()],
    }).toMatchInlineSnapshot(`
      {
        "cliConflict": [
          0,
          "保留已有的命令行入口。请直接运行：<应用目录>/local/bin/planloom",
        ],
        "cliError": [
          0,
          "无法建立命令行入口（ENOTDIR）。请直接运行：<应用目录>/local/bin/planloom",
        ],
        "clockFile": [
          1,
          "TEST_CLOCK_FORBIDDEN：正式安装目录存在 test-clock.json。",
        ],
        "clockVariable": [
          1,
          "TEST_CLOCK_FORBIDDEN：正式安装环境包含测试服务变量。",
        ],
        "configAfterInstall": "{\"port\":<端口>,\"workspace\":\"<规划空间>\",\"name\":\"原名\"}",
        "install": [
          0,
          "已安装 Planloom 到 <应用目录>。",
        ],
        "missingArgs": [
          1,
          "INSTALL_ARGUMENTS_INVALID：用法：install-planloom <release> <javaPath> [codex] [claude] [node]",
        ],
        "nodeRecorded": true,
        "portInUse": [
          1,
          "PORT_IN_USE：端口 <端口> 已有监听进程。",
        ],
        "refreshLogin": [
          0,
          true,
          true,
        ],
        "service": "服务制品",
      }
    `);
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});

test('发行预检执行 manifest 声明的 Node 版本范围', t => {
  const root = mkdtempSync(join(tmpdir(), 'planloom-node-version-'));
  t.onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const preload = join(root, 'version.cjs');
  writeFileSync(preload, "Object.defineProperty(process, 'version', { value: process.argv[2] });");
  const check = fileURLToPath(new URL('../bin/check-node.cjs', import.meta.url));
  const outcomes = ['v24.22.0', 'v24.22.1', 'v24.23.0', 'v25.0.0'].map(version => {
    const result = spawnSync(process.execPath, ['--require', preload, check, version], { encoding: 'utf8' });
    return [version, result.status, result.stdout.trim() || result.stderr.trim()];
  });
  expect(outcomes).toMatchInlineSnapshot(`
    [
      [
        "v24.22.0",
        1,
        "需要 Node >=24.22.1 <25，当前为 v24.22.0。",
      ],
      [
        "v24.22.1",
        0,
        "v24.22.1",
      ],
      [
        "v24.23.0",
        0,
        "v24.23.0",
      ],
      [
        "v25.0.0",
        1,
        "需要 Node >=24.22.1 <25，当前为 v25.0.0。",
      ],
    ]
  `);
});
