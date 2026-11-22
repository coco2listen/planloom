import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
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
    for (const path of [join(release, 'local/dist'), join(release, 'skills'), app, codexHome]) {
      mkdirSync(path, { recursive: true });
    }
    writeFileSync(join(release, 'server.jar'), '服务制品');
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
      configAfterInstall: configAfterInstall.replace(String(port), '<端口>').replace(workspace, '<规划空间>'),
      portInUse: [portInUse.status, portInUse.stderr.trim().replace(String(port), '<端口>')],
      nodeRecorded: programs.node === process.execPath,
      refreshLogin: [refreshed.status, refreshedAuto.RunAtLoad, refreshedAuto.ProgramArguments[0] !== previousJava],
      service: readFileSync(join(app, 'server.jar'), 'utf8'),
      clockFile: [clockFile.status, clockFile.stderr.trim()],
      clockVariable: [clockVariable.status, clockVariable.stderr.trim()],
    }).toMatchInlineSnapshot(`
      {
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
