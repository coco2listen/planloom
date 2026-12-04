import { spawnSync } from 'node:child_process';
import {
  cpSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, realpathSync,
  renameSync, rmSync, statSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { createServer } from 'node:net';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lockLocalFile } from './local-file-lock.js';
import { inspectLaunchJob, readOwnedLaunchConfiguration } from './launchd.js';

const label = 'com.planloom.local';
const payload = ['server.jar', 'local', 'skills'] as const;

function fail(code: string, message: string): never {
  throw new Error(code + '：' + message);
}

function validateRuntime(program: string, args: string[], version: RegExp, name: string) {
  if (!isAbsolute(program) || !statSync(program, { throwIfNoEntry: false })?.isFile()) {
    fail('RUNTIME_PATH_INVALID', name + ' 的入口已失效：' + program);
  }
  const resolved = spawnSync(program, args, { encoding: 'utf8', timeout: 5000 });
  const output = ((resolved.stdout ?? '') + (resolved.stderr ?? '')).trim();
  if (resolved.status !== 0 || !version.test(output)) {
    fail('RUNTIME_VERSION_INVALID', '无法验证 ' + name + '：' + program + (output ? '\n' + output : ''));
  }
  return output.split('\n')[0];
}

function atomicFile(destination: string, data: string) {
  const temporary = mkdtempSync(join(dirname(destination), '.install-'));
  try {
    const source = join(temporary, 'content');
    writeFileSync(source, data, { mode: 0o600 });
    renameSync(source, destination);
  } finally {
    rmSync(temporary, { force: true, recursive: true });
  }
}

function ensureLink(path: string, target: string) {
  const entry = lstatSync(path, { throwIfNoEntry: false });
  if (!entry) symlinkSync(target, path);
  else if (!entry.isSymbolicLink() || readlinkSync(path) !== target) {
    return false;
  }
  return true;
}

function escapeXml(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function plist(home: string, app: string, java: string, logs: string, login: boolean) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${label}</string>
  <key>RunAtLoad</key><${login}/>
  <key>ProgramArguments</key>
  <array>
    <string>${escapeXml(java)}</string>
    <string>--enable-native-access=ALL-UNNAMED</string>
    <string>-Duser.home=${escapeXml(home)}</string>
    <string>-jar</string>
    <string>${escapeXml(join(app, 'server.jar'))}</string>
  </array>
  <key>WorkingDirectory</key><string>${escapeXml(app)}</string>
  <key>StandardOutPath</key><string>${escapeXml(join(logs, 'stdout.log'))}</string>
  <key>StandardErrorPath</key><string>${escapeXml(join(logs, 'stderr.log'))}</string>
</dict>
</plist>
`;
}

async function checkStopped(port: number, manual: string, automatic: string) {
  const domain = 'gui/' + process.getuid!();
  const target = domain + '/' + label;
  const job = inspectLaunchJob(target, [manual, automatic], 5000);
  if (job === undefined) fail('SERVICE_UNKNOWN', '无法确认 launchd 作业的状态。');
  if (job) {
    if ((job.state !== 'not running' && job.state !== 'exited') || job.pid !== undefined) {
      fail('SERVICE_RUNNING', '请先停止运行中的 Planloom 并确认退出后再安装。');
    }
    if (!job.path) fail('SERVICE_UNKNOWN', '无法确认 launchd 作业属于本次安装。');
  }
  const listener = createServer();
  await new Promise<void>((resolve, reject) => {
    listener.once('error', reject);
    listener.listen(port, '127.0.0.1', () => {
      listener.close(error => error ? reject(error) : resolve());
    });
  }).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'EADDRINUSE') fail('PORT_IN_USE', '端口 ' + port + ' 已有监听进程。');
    fail('SERVICE_UNKNOWN', '无法核实服务端口 ' + port + '。');
  });
  return job ? target : undefined;
}

function existingLoginConfiguration(path: string, app: string) {
  const file = lstatSync(path, { throwIfNoEntry: false });
  if (!file) return false;
  if (file.isFile() && readOwnedLaunchConfiguration(path, label, app, true, 5000)) return true;
  fail('INSTALL_PATH_CONFLICT', '已有其他启动配置：' + path);
}

async function install(release: string, javaPath: string, codex?: string, claude?: string, node = process.execPath) {
  if (Object.entries(process.env).some(([key, value]) =>
    key === 'PLANLOOM_HOME' || key.startsWith('PLANLOOM_TEST_')
      || key === 'SPRING_PROFILES_ACTIVE' && value?.split(/[,\s]+/u).includes('test'))) {
    fail('TEST_CLOCK_FORBIDDEN', '正式安装环境包含测试服务变量。');
  }
  const home = realpathSync(homedir());
  const app = join(home, 'Library/Application Support/Planloom');
  const logs = join(home, 'Library/Logs/Planloom');
  if (lstatSync(join(app, 'test-clock.json'), { throwIfNoEntry: false })) {
    fail('TEST_CLOCK_FORBIDDEN', '正式安装目录存在 test-clock.json。');
  }
  const java = realpathSync(javaPath);
  const javaVersion = validateRuntime(java, ['-version'], /\bversion "25(?:[.+\-"])/u, 'Java 25');
  const nodeVersion = validateRuntime(node, [fileURLToPath(new URL('../bin/check-node.cjs', import.meta.url))], /^v\d+\.\d+\.\d+$/u, 'Node');
  for (const [name, program] of Object.entries({ codex, claude })) {
    if (program) validateRuntime(program, ['--version'], /\d+\.\d+/u, name);
  }
  for (const name of payload) statSync(join(release, name));
  mkdirSync(app, { recursive: true, mode: 0o700 });
  mkdirSync(logs, { recursive: true, mode: 0o700 });

  const releaseLock = await lockLocalFile(join(app, '.runtime.lock'));
  if (!releaseLock) fail('SERVICE_BUSY', 'Planloom 正在更改服务配置，请稍后重试。');
  try {
    const config = join(app, 'config.json');
    const hasConfig = lstatSync(config, { throwIfNoEntry: false });
    const defaultPort = Number(process.env.PLANLOOM_RELEASE_PORT ?? 18080);
    const port = hasConfig ? JSON.parse(readFileSync(config, 'utf8')).port : defaultPort;
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      fail('INVALID_CONFIG', '应用配置的监听端口无效。');
    }
    const manual = join(app, label + '.plist');
    const automatic = join(home, 'Library/LaunchAgents', label + '.plist');
    const loadedJob = await checkStopped(port, manual, automatic);
    const login = existingLoginConfiguration(automatic, app);

    const directory = mkdtempSync(join(app, '.program-'));
    const current = join(app, 'current');
    const next = join(directory, 'next');
    const old = lstatSync(current, { throwIfNoEntry: false });
    const previous = old?.isSymbolicLink() ? readlinkSync(current) : undefined;
    if (old && (!previous || !/^\.program-[a-zA-Z0-9]+$/u.test(previous))) {
      rmSync(directory, { recursive: true });
      fail('INSTALL_PATH_CONFLICT', '已有其他文件：' + current);
    }
    try {
      for (const name of payload) cpSync(join(release, name), join(directory, name), { recursive: true, verbatimSymlinks: true });
      for (const name of payload) {
        const path = join(app, name);
        if (!ensureLink(path, join('current', name))) fail('INSTALL_PATH_CONFLICT', '已有其他文件：' + path);
      }
      // launchd 保留已加载的参数，即使同一路径的 plist 已更新。
      if (loadedJob && spawnSync('/bin/launchctl', ['bootout', loadedJob], { timeout: 5000 }).status !== 0) {
        fail('SERVICE_UNKNOWN', '无法卸载已停止的 Planloom 作业。');
      }

      const programConfig = join(app, 'integration-programs.json');
      const prior = lstatSync(programConfig, { throwIfNoEntry: false })
        ? JSON.parse(readFileSync(programConfig, 'utf8')) : {};
      atomicFile(programConfig, JSON.stringify({
        ...prior, node, ...(codex ? { codex } : {}), ...(claude ? { claude } : {}),
      }, null, 2) + '\n');
      if (!hasConfig) atomicFile(config, JSON.stringify({ port }) + '\n');
      atomicFile(manual, plist(home, app, java, logs, false));
      if (login) atomicFile(automatic, plist(home, app, java, logs, true));
      symlinkSync(directory.slice(app.length + 1), next);
      renameSync(next, current);
    } catch (error) {
      rmSync(directory, { recursive: true, force: true });
      throw error;
    }
    if (previous) rmSync(join(app, previous), { recursive: true, force: true });
    console.log('已安装 Planloom 到 ' + app + '。');
    if (previous) console.log('若 Codex 仍打开，请重启 Codex，再在原项目调用 Planloom 的 get_health。');
    const cli = join(app, 'local/bin/planloom');
    try {
      if (statSync(cli, { throwIfNoEntry: false })?.isFile()) {
        const bin = join(home, '.local/bin');
        mkdirSync(bin, { recursive: true });
        if (!ensureLink(join(bin, 'planloom'), cli)) {
          console.warn('保留已有的命令行入口。请直接运行：' + cli);
        }
      }
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code ?? 'UNKNOWN';
      console.warn('无法建立命令行入口（' + code + '）。请直接运行：' + cli);
    }
    console.log(javaVersion + '（' + java + '）');
    console.log('Node ' + nodeVersion + '（' + node + '）');
  } finally {
    await releaseLock();
  }
}

try {
  const [release, javaPath, codex, claude, node] = process.argv.slice(2);
  if (!release || !javaPath) fail('INSTALL_ARGUMENTS_INVALID', '用法：install-planloom <release> <javaPath> [codex] [claude] [node]');
  await install(release, javaPath, codex, claude, node);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
