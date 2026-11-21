#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { accessSync, constants, lstatSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { createConnection } from 'node:net';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { lockLocalFile } from './local-file-lock.js';

type LaunchJob = {
  path: string;
  state?: string;
  pid?: number;
  exitCode?: number;
  signal?: string;
};
type Inspection =
  | { kind: 'RUNNING' | 'UNMANAGED'; up: boolean; initialized: boolean; pid: number }
  | { kind: 'STOPPED' | 'EXITED' | 'CONFLICT' | 'UNKNOWN' };

const startTimeout = 35_000;
const stopTimeout = 20_000;

function field(output: string, key: string) {
  return output.split('\n').find(line => line.startsWith('\t' + key + ' = '))?.split(' = ').slice(1).join(' = ');
}

function number(value: string | undefined) {
  return value && /^-?\d+$/u.test(value) ? Number(value) : undefined;
}

function occupied(port: number) {
  return new Promise<boolean | undefined>(resolve => {
    const socket = createConnection({ host: '127.0.0.1', port });
    socket.setTimeout(1000);
    socket.once('connect', () => { socket.destroy(); resolve(true); });
    socket.once('timeout', () => { socket.destroy(); resolve(undefined); });
    socket.once('error', (error: NodeJS.ErrnoException) => resolve(error.code === 'ECONNREFUSED' ? false : undefined));
  });
}

class Runtime {
  readonly home = realpathSync(homedir());
  readonly isolated = process.env.PLANLOOM_HOME !== undefined;
  readonly app: string;
  readonly label: string;
  readonly target: string;
  readonly port: number;
  readonly workspace?: string;
  readonly address: string;
  readonly logs: string;
  readonly manual: string;
  readonly automatic: string;

  constructor() {
    const app = process.env.PLANLOOM_HOME ?? join(this.home, 'Library/Application Support/Planloom');
    if (!isAbsolute(app) || !statSync(app, { throwIfNoEntry: false })?.isDirectory()) {
      throw new Error('找不到 Planloom 应用目录：' + app);
    }
    this.app = realpathSync(app);
    this.label = this.isolated
      ? 'com.planloom.test.' + createHash('sha256').update(this.app).digest('hex').slice(0, 16)
      : 'com.planloom.local';
    this.target = 'gui/' + process.getuid!() + '/' + this.label;
    const config = JSON.parse(readFileSync(join(this.app, 'config.json'), 'utf8'));
    if (!Number.isInteger(config?.port) || config.port < 1 || config.port > 65535) {
      throw new Error('Planloom 本地配置的端口无效。');
    }
    this.port = config.port;
    this.workspace = typeof config.workspace === 'string' && isAbsolute(config.workspace) ? config.workspace : undefined;
    this.address = 'http://127.0.0.1:' + this.port;
    this.logs = this.isolated ? join(this.app, 'logs') : join(this.home, 'Library/Logs/Planloom');
    this.manual = join(this.app, this.label + '.plist');
    this.automatic = this.isolated ? join(this.app, 'LaunchAgents', this.label + '.plist')
      : join(this.home, 'Library/LaunchAgents', this.label + '.plist');
  }

  #launchctl(args: string[], timeout = 3000) {
    return spawnSync('/bin/launchctl', args, { encoding: 'utf8', timeout });
  }

  job(): LaunchJob | null | undefined {
    const job = this.#launchctl(['print', this.target]);
    if (job.status !== 0) {
      return job.stderr?.includes('Could not find service') ? null : undefined;
    }
    const path = field(job.stdout, 'path');
    if (!path || ![this.manual, this.automatic].includes(path)) return undefined;
    return {
      path,
      state: field(job.stdout, 'state'),
      pid: number(field(job.stdout, 'pid')),
      exitCode: number(field(job.stdout, 'last exit code')),
      signal: field(job.stdout, 'last terminating signal'),
    };
  }

  launchConfiguration() {
    const automatic = lstatSync(this.automatic, { throwIfNoEntry: false });
    const path = automatic ? this.automatic : this.manual;
    const result = spawnSync('/usr/bin/plutil', ['-convert', 'json', '-o', '-', '--', path], {
      encoding: 'utf8', timeout: 3000,
    });
    if (result.status !== 0) return undefined;
    const plist = JSON.parse(result.stdout);
    const args: unknown = plist.ProgramArguments;
    if (plist.Label !== this.label || plist.RunAtLoad !== Boolean(automatic) ||
      plist.KeepAlive !== undefined || !Array.isArray(args) || typeof args[0] !== 'string' ||
      !isAbsolute(args[0]) || args.at(-1) !== join(this.app, 'server.jar')) return undefined;
    return { path, java: args[0] as string, automatic: Boolean(automatic) };
  }

  async inspect(job: LaunchJob | null | undefined): Promise<Inspection> {
    try {
      const response = await fetch(this.address + '/api/health', { signal: AbortSignal.timeout(1000) });
      if (response.ok) {
        const { data } = await response.json() as { data?: { service?: string; pid?: number; status?: string; initialized?: boolean } };
        if (data?.service === 'planloom' && Number.isSafeInteger(data.pid) && data.pid! > 0 &&
          (data.status === 'UP' || data.status === 'DEGRADED')) {
          if (job === undefined) return { kind: 'UNKNOWN' };
          return {
            kind: job?.pid === data.pid ? 'RUNNING' : 'UNMANAGED',
            up: data.status === 'UP',
            initialized: data.initialized === true,
            pid: data.pid!,
          };
        }
      }
    } catch {
      // 连接失败后还需区分端口冲突、启动中与已停止。
    }
    const listening = await occupied(this.port);
    if (job === undefined || job?.pid || listening === undefined ||
      (job && job.state !== 'not running' && job.state !== 'exited')) {
      return { kind: 'UNKNOWN' };
    }
    if (listening) return { kind: 'CONFLICT' };
    if (job?.signal && !/^(?:Terminated|SIGTERM)(?:: 15)?$/u.test(job.signal)
      || job?.exitCode !== undefined && job.exitCode !== 0 && job.exitCode !== 143) return { kind: 'EXITED' };
    return { kind: 'STOPPED' };
  }

  async start(job: LaunchJob | null | undefined, current: Inspection) {
    if (current.kind === 'RUNNING') return this.report(current, job, 0, false);
    if (current.kind !== 'STOPPED' && current.kind !== 'EXITED') return this.report(current, job, 1, false);
    if (!this.isolated && (lstatSync(join(this.app, 'test-clock.json'), { throwIfNoEntry: false })
      || Object.keys(process.env).some(key => key.startsWith('PLANLOOM_TEST_'))
      || process.env.SPRING_PROFILES_ACTIVE?.split(/[,\s]+/u).includes('test'))) {
      throw new Error('TEST_CLOCK_FORBIDDEN：正式服务拒绝测试时钟文件或变量。');
    }
    const config = this.launchConfiguration();
    if (!config) throw new Error('启动配置无法识别。请检查 Planloom 的启动配置。');
    try {
      accessSync(config.java, constants.X_OK);
      accessSync(join(this.app, 'server.jar'), constants.R_OK);
    } catch {
      throw new Error('已记录的 Java 或服务程序路径失效。请重新运行安装 Planloom.command。');
    }
    const java = spawnSync(config.java, ['-version'], { encoding: 'utf8', timeout: 5000 });
    if (java.status !== 0 || !/\bversion "25(?:[.+\-"])/u.test(java.stderr ?? '')) {
      throw new Error('已记录的 Java 无法验证为 Java 25。请重新运行安装 Planloom.command。');
    }
    if (job && job.path !== config.path) {
      if (this.#launchctl(['bootout', this.target]).status !== 0) {
        throw new Error('无法重载启动配置。日志：' + this.logs);
      }
      job = null;
    }
    if (job === null) {
      if (this.#launchctl(['bootstrap', this.target.slice(0, this.target.lastIndexOf('/')), config.path]).status !== 0) {
        throw new Error('launchd 未能加载 Planloom。日志：' + this.logs);
      }
      job = this.job();
      if (config.automatic) return this.#waitFor('start');
    }
    if (job?.pid === undefined) {
      // 刚停止的作业仍可能处于 launchd 的启动节流窗口。
      const start = this.#launchctl(['kickstart', this.target], 15_000);
      if (start.error && (start.error as NodeJS.ErrnoException).code === 'ETIMEDOUT') {
        throw new Error('启动结果未确认。日志：' + this.logs);
      }
      if (start.status !== 0) throw new Error('launchd 未能发起启动。日志：' + this.logs);
    }
    return this.#waitFor('start');
  }

  async stop(job: LaunchJob | null | undefined, current: Inspection) {
    if (current.kind === 'STOPPED' || current.kind === 'EXITED' || current.kind === 'CONFLICT') {
      console.log('Planloom 已停止。');
      return 0;
    }
    if (current.kind !== 'RUNNING' || !job || this.job()?.pid !== current.pid) {
      return this.report(current.kind === 'RUNNING' ? { kind: 'UNKNOWN' } : current, job, 1, false);
    }
    if (this.#launchctl(['kill', 'SIGTERM', this.target]).status !== 0) {
      throw new Error('停止结果未确认。日志：' + this.logs);
    }
    return this.#waitFor('stop', current.pid, current.initialized);
  }

  #snapshotReceipt(pid: number, phase: 'START' | 'STOP') {
    try {
      const receipt = JSON.parse(readFileSync(join(this.app, 'runtime-snapshot.json'), 'utf8'));
      if (receipt?.pid === pid && receipt.phase === phase &&
        (receipt.result === 'PUBLISHED' || receipt.result === 'FAILED' || receipt.result === 'SKIPPED')) {
        return receipt.result as 'PUBLISHED' | 'FAILED' | 'SKIPPED';
      }
    } catch {
      // 读回报告时，缺失或无效结果保持未确认。
    }
    return undefined;
  }

  #reportSnapshot() {
    if (!this.workspace) return;
    const file = join(this.workspace, 'snapshot/planloom-snapshot.html');
    let observed: { path?: string; lastSuccessAt?: string; lastFailure?: { at: string; code: string } } | undefined;
    try {
      const saved = JSON.parse(readFileSync(join(this.app, 'runtime-snapshot-status.json'), 'utf8'));
      if (saved?.path === file) observed = saved;
    } catch {
      // 旧安装与读取失败只能回退到文件自身的时间。
    }
    let generated = observed?.lastSuccessAt;
    if (!observed) {
      try {
        const snapshot = statSync(file, { throwIfNoEntry: false });
        if (snapshot?.isFile()) generated = snapshot.mtime.toISOString();
      } catch {
        // 规划空间不可访问时，独立报告进程状态与未核实的快照时间。
      }
    }
    console.log('快照：' + file + (generated ? '（生成于 ' + generated + '）' : '（生成时间待核实）'));
    const failure = observed?.lastFailure;
    console.log('快照最近一次失败：' + (failure ? failure.at + ' ' + failure.code : observed ? '无' : '待核实'));
  }

  async #waitFor(action: 'start' | 'stop', stoppingPid?: number, initialized = false) {
    const deadline = performance.now() + (action === 'start' ? startTimeout : stopTimeout);
    do {
      const job = this.job();
      const state = await this.inspect(job);
      if (action === 'start' && state.kind === 'RUNNING') {
        const snapshot = this.#snapshotReceipt(state.pid, 'START');
        if (snapshot === 'FAILED') console.log('启动后快照生成失败。日志：' + this.logs);
        if (!state.initialized || snapshot) return this.report(state, job, 0, false);
      }
      if (action === 'start' && (state.kind === 'EXITED' || state.kind === 'CONFLICT' || state.kind === 'UNMANAGED')) {
        return this.report(state, job, 1, false);
      }
      if (action === 'stop' && (state.kind === 'STOPPED' || state.kind === 'EXITED' || state.kind === 'CONFLICT')) {
        if (initialized && stoppingPid !== undefined) {
          const snapshot = this.#snapshotReceipt(stoppingPid, 'STOP');
          if (snapshot === 'FAILED') console.log('停止前快照生成失败。日志：' + this.logs);
          if (!snapshot) console.log('停止前快照生成结果未确认。日志：' + this.logs);
        }
        console.log('Planloom 已停止。');
        return 0;
      }
      await delay(150);
    } while (performance.now() < deadline);
    throw new Error((action === 'start' ? '启动' : '停止') + '结果未确认。日志：' + this.logs);
  }

  report(state: Inspection, job: LaunchJob | null | undefined, code: number, details: boolean) {
    switch (state.kind) {
      case 'RUNNING':
      case 'UNMANAGED':
        console.log('Planloom 运行中（' + (state.kind === 'RUNNING' ? '受管进程' : '非受管进程') +
          '），PID ' + state.pid + (state.up ? '。' : '，服务异常。'));
        break;
      case 'STOPPED':
        console.log('Planloom 已停止。');
        break;
      case 'EXITED':
        console.log('Planloom 异常退出。日志：' + this.logs);
        if (job?.signal) console.log('终止信号：' + job.signal);
        if (job?.exitCode !== undefined) console.log('退出码：' + job.exitCode);
        break;
      case 'CONFLICT':
        console.log('端口 ' + this.port + ' 已被占用。');
        break;
      case 'UNKNOWN':
        console.log('Planloom 运行状态无法确认。日志：' + this.logs);
        break;
    }
    if (details) {
      const launch = this.launchConfiguration();
      const noConfiguration = job === null && [this.manual, this.automatic].every(
        path => !lstatSync(path, { throwIfNoEntry: false }),
      );
      const mode = launch?.automatic ? '登录后自动启动'
        : launch || noConfiguration ? '手动启动' : '启动配置无法识别';
      console.log('启动方式：' + mode);
      console.log('服务地址：' + this.address);
      console.log('日志：' + this.logs);
      this.#reportSnapshot();
    }
    return code;
  }
}

try {
  const [command, ...args] = process.argv.slice(2);
  if (args.length || (command !== 'start' && command !== 'stop' && command !== 'status')) {
    throw new Error('用法：planloom start | stop | status');
  }
  const runtime = new Runtime();
  const releaseLock = command === 'status' ? undefined : await lockLocalFile(join(runtime.app, '.runtime.lock'));
  if (releaseLock === null) throw new Error('Planloom 正在更改服务配置，请稍后重试。');
  try {
    const job = runtime.job();
    const current = await runtime.inspect(job);
    if (command === 'start') process.exitCode = await runtime.start(job, current);
    else if (command === 'stop') process.exitCode = await runtime.stop(job, current);
    else process.exitCode = runtime.report(current, job, 'up' in current && current.up ? 0 : 1, true);
  } finally {
    await releaseLock?.();
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
