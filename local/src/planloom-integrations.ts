#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import {
  accessSync, constants, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync,
  realpathSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const clients = ['CODEX', 'CLAUDE_CODE'] as const;
const skillNames = ['goal-planning', 'plan-tomorrow'] as const;
const programNames = ['node', 'codex', 'claude'] as const;
const serverName = 'planloom';
const unknownTarget = '当前指向无法安全识别';

type Client = typeof clients[number];
type ProgramName = typeof programNames[number];
type Programs = Partial<Record<ProgramName, string>>;
type Kind = 'MCP' | 'SKILL';
type Item = { client: Client; kind: Kind };
type Conflict = { name: string; existingTarget: string };
type CheckFailure = 'PROGRAM_UNAVAILABLE' | 'TIMEOUT' | 'EXECUTION_FAILED' | 'UNPARSEABLE_OUTPUT';
type Check =
  | { state: 'INSTALLED' | 'NOT_INSTALLED' }
  | { state: 'CONFLICT'; conflict: Conflict }
  | { state: 'UNKNOWN'; checkFailure: CheckFailure };
type McpCheck = Check &
  { ambiguousArgs?: true; disabled?: true };
type FailureCode = 'PROGRAM_NOT_INSTALLED' | 'PATH_INVALID' | 'EXECUTION_FAILED' | 'TIMEOUT' | 'VERIFICATION_FAILED';
type Result = Item & (
  | { outcome: 'INSTALLED' | 'ALREADY_INSTALLED' | 'UNCONFIRMED' }
  | { outcome: 'CONFLICT'; conflict: Conflict }
  | { outcome: 'FAILED'; failure: { code: FailureCode; detail?: string } }
);
type LocalPath = { path: string; displayPath: string };
type SkillStatus = {
  state: Check['state'] | 'PARTIAL';
  installedCount: number | null;
  expectedCount: number;
  directory: LocalPath;
  conflicts: Conflict[];
  checkFailure?: CheckFailure;
};
type Program = { program: 'AVAILABLE' | 'NOT_INSTALLED' | 'PATH_INVALID'; programPath?: string };

class InstallerError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

function errorCode(error: unknown) {
  return (error as NodeJS.ErrnoException | undefined)?.code;
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

function json(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function absolute(value: unknown): value is string {
  return typeof value === 'string' && isAbsolute(value) && !/[\x00-\x1f\x7f]/u.test(value);
}

function executable(path: string) {
  try {
    accessSync(path, constants.X_OK);
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

function getProgram(path?: string): Program {
  if (path === undefined) return { program: 'NOT_INSTALLED' };
  return { program: executable(path) ? 'AVAILABLE' : 'PATH_INVALID', programPath: path };
}

function isFile(path: string) {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

function sanitizedTarget(value: unknown): string {
  if (typeof value !== 'string' || value.length > 1024) return unknownTarget;
  // 只展示本机路径或程序名。命令参数、URL、环境变量和原始错误不进入结果。
  if (/^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,63}$/u.test(value)) return value;
  if (!absolute(value) || value.startsWith('//') || value.includes('://') || /\s-{1,2}\w/u.test(value)) {
    return unknownTarget;
  }
  return value;
}

function conflict(name: string, target: unknown): Conflict {
  return { name, existingTarget: sanitizedTarget(target) };
}

function readPrograms(path: string): Programs {
  let content: string;
  try {
    content = readFileSync(path, 'utf-8');
  } catch (error) {
    if (errorCode(error) === 'ENOENT') return {};
    throw error;
  }
  const data = record(json(content));
  if (!data) throw new InstallerError('INVALID_PATH_RECORD');

  const programs: Programs = {};
  for (const name of programNames) {
    const value = data[name];
    if (value !== undefined && !absolute(value)) throw new InstallerError('INVALID_PATH_RECORD');
    if (value !== undefined) programs[name] = value;
  }
  return programs;
}

function savePrograms(path: string, programs: Programs) {
  const content = JSON.stringify(programs, null, 2) + '\n';
  try {
    if (readFileSync(path, 'utf-8') === content) return;
  } catch (error) {
    if (errorCode(error) !== 'ENOENT') throw error;
  }

  const temporaryDirectory = mkdtempSync(join(dirname(path), '.integration-programs-'));
  const temporaryFile = join(temporaryDirectory, 'paths.json');
  try {
    writeFileSync(temporaryFile, content, { mode: 0o600 });
    renameSync(temporaryFile, path);
  } finally {
    rmSync(temporaryDirectory, { recursive: true, force: true });
  }
}

function parseItems(args: string[]): Item[] {
  if (!args.length || args.length > 8 || args.length % 2) {
    throw new InstallerError('INVALID_INSTALL_ITEMS');
  }
  const items: Item[] = [];
  for (let index = 0; index < args.length; index += 2) {
    const [client, kind] = args.slice(index, index + 2);
    if ((client !== 'CODEX' && client !== 'CLAUDE_CODE') || (kind !== 'MCP' && kind !== 'SKILL') ||
      items.some((item) => item.client === client && item.kind === kind)) {
      throw new InstallerError('INVALID_INSTALL_ITEMS');
    }
    items.push({ client, kind });
  }
  return items;
}

function allItems(): Item[] {
  return clients.flatMap((client) => [{ client, kind: 'MCP' }, { client, kind: 'SKILL' }]);
}

function skillStates(directory: string, app: string): Check[] {
  return skillNames.map((name) => {
    const path = join(directory, name);
    const source = join(app, 'skills', name);
    let target = path;
    try {
      const entry = lstatSync(path, { throwIfNoEntry: false });
      if (!entry) return { state: 'NOT_INSTALLED' };
      if (!entry.isSymbolicLink()) return { state: 'CONFLICT', conflict: conflict(name, path) };
      target = resolve(directory, readlinkSync(path));
      // 本地应用目录本身可能经符号链接访问。
      if ((target === source || realpathSync(path) === realpathSync(source)) &&
        statSync(join(source, 'SKILL.md'), { throwIfNoEntry: false })?.isFile()) {
        return { state: 'INSTALLED' };
      }
    } catch (error) {
      if (errorCode(error) !== 'ENOENT') return { state: 'UNKNOWN', checkFailure: 'EXECUTION_FAILED' };
    }
    return { state: 'CONFLICT', conflict: conflict(name, target) };
  });
}

function skillStatus(directory: LocalPath, checks: Check[]): SkillStatus {
  const conflicts = checks.flatMap((check) => check.state === 'CONFLICT' ? [check.conflict] : []);
  const failed = checks.find((check) => check.state === 'UNKNOWN');
  const expectedCount = skillNames.length;
  const installedCount = checks.filter((check) => check.state === 'INSTALLED').length;
  const counts = { directory, conflicts, expectedCount, installedCount };
  if (failed) return { ...counts, state: 'UNKNOWN', installedCount: null, checkFailure: failed.checkFailure };
  if (conflicts.length) return { ...counts, state: 'CONFLICT' };
  if (installedCount === expectedCount) return { ...counts, state: 'INSTALLED' };
  return { ...counts, state: installedCount === 0 ? 'NOT_INSTALLED' : 'PARTIAL' };
}

function codexRegistration(stdout: string, node: string | undefined, entry: string, isolatedHome?: string): McpCheck {
  const found = record(json(stdout));
  if (found?.name !== serverName) return { state: 'UNKNOWN', checkFailure: 'UNPARSEABLE_OUTPUT' };
  const transport = record(found.transport);
  if (!transport) return { state: 'UNKNOWN', checkFailure: 'UNPARSEABLE_OUTPUT' };
  if (transport.type === 'stdio' && node && transport.command === node &&
    Array.isArray(transport.args) && transport.args.length === 1 && transport.args[0] === entry &&
    record(transport.env)?.PLANLOOM_HOME === isolatedHome) {
    if (found.enabled === false) return { state: 'UNKNOWN', checkFailure: 'EXECUTION_FAILED', disabled: true };
    if (found.enabled !== true) return { state: 'UNKNOWN', checkFailure: 'UNPARSEABLE_OUTPUT' };
    return { state: 'INSTALLED' };
  }
  const target = transport.command === node && Array.isArray(transport.args) ? transport.args[0] : transport.command;
  return { state: 'CONFLICT', conflict: conflict(serverName, target) };
}

function claudeRegistration(stdout: string, node: string | undefined, entry: string, isolatedHome?: string): McpCheck {
  const fields = new Map(stdout.split('\n').flatMap((line) => {
    const match = /^\s*(Command|Args|Scope|Type):\s*(.+)\s*$/u.exec(line);
    return match ? [[match[1], match[2].trim()] as const] : [];
  }));
  const command = fields.get('Command');
  const environment = stdout.split('\n').find((line) => line.startsWith('    PLANLOOM_HOME='))?.trim();
  const expectedEnvironment = isolatedHome === undefined ? undefined : 'PLANLOOM_HOME=' + isolatedHome;
  // Claude Code 以空格拼接 Args，含空格时无法确认参数边界。
  if (node && command === node && fields.get('Args') === entry &&
    fields.get('Type') === 'stdio' && environment === expectedEnvironment &&
    /^User(?: config| scope)?\b/i.test(fields.get('Scope') ?? '')) {
    if (!/\s/u.test(entry)) return { state: 'INSTALLED' };
    return { state: 'CONFLICT', conflict: conflict(serverName, entry), ambiguousArgs: true };
  }
  return { state: 'CONFLICT', conflict: conflict(serverName, command === node ? fields.get('Args') : command) };
}

function acquireInstallLock(path: string) {
  // SQLite 写锁随进程退出自动释放，锁库不保存配置或业务数据。
  const lock = new DatabaseSync(path, { timeout: 500 });
  try {
    lock.exec('BEGIN IMMEDIATE');
    return lock;
  } catch (error) {
    lock.close();
    const sqliteCode = (error as { errcode?: number }).errcode;
    if (sqliteCode === 5 || sqliteCode === 6) throw new InstallerError('INSTALLER_BUSY');
    throw error;
  }
}

class IntegrationInstaller {
  readonly #home: string;
  readonly #app: string;
  readonly #isolation: string | undefined;
  readonly #programsPath: string;
  readonly #entry: string;
  #programs: Programs;

  constructor() {
    this.#home = homedir();
    this.#isolation = process.env.PLANLOOM_HOME;
    this.#app = this.#isolation ?? join(this.#home, 'Library/Application Support/Planloom');
    if (!absolute(this.#home) || !absolute(this.#app) ||
      !statSync(this.#app, { throwIfNoEntry: false })?.isDirectory()) {
      throw new InstallerError('INVALID_PLANLOOM_HOME');
    }
    accessSync(this.#app, constants.R_OK | constants.W_OK | constants.X_OK);
    this.#entry = join(this.#app, 'local/dist/planloom-mcp.js');
    this.#programsPath = join(this.#app, 'integration-programs.json');
    this.#programs = readPrograms(this.#programsPath);
  }

  #program(client: Client) {
    return getProgram(this.#programs[client === 'CODEX' ? 'codex' : 'claude']);
  }

  #localPath(path: string, directory = false): LocalPath {
    const displayPath = path.startsWith(this.#home + '/') ? '~' + path.slice(this.#home.length) : path;
    return { path, displayPath: directory ? displayPath + '/' : displayPath };
  }

  #skillsDirectory(client: Client) {
    return join(this.#home, client === 'CODEX' ? '.agents' : '.claude', 'skills');
  }

  #call(path: string, args: string[]) {
    const pathEntries = programNames.flatMap((name) => {
      const program = this.#programs[name];
      return program && !dirname(program).includes(':') ? [dirname(program)] : [];
    });
    return spawnSync(path, args, {
      cwd: this.#app,
      env: {
        HOME: this.#home,
        CODEX_HOME: process.env.CODEX_HOME,
        CLAUDE_CONFIG_DIR: process.env.CLAUDE_CONFIG_DIR,
        PATH: [...new Set([...pathEntries, '/usr/bin', '/bin', '/usr/sbin', '/sbin'])].join(':'),
        LANG: 'en_US.UTF-8',
      },
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 5000,
      killSignal: 'SIGKILL',
      maxBuffer: 1024 * 1024,
    });
  }

  #clientConfigLock(client: Client) {
    const codex = client === 'CODEX';
    const configured = codex ? process.env.CODEX_HOME : process.env.CLAUDE_CONFIG_DIR;
    const defaultDirectory = codex ? join(this.#home, '.codex') : this.#home;
    // Claude Code 显式传入空值时仍改用配置目录内的 .claude.json。
    const directory = configured === '' && !codex ? join(this.#home, '.claude')
      : configured ? resolve(this.#app, configured) : defaultDirectory;
    // 显式 CODEX_HOME 不存在时，官方 CLI 会报错。保留其路径语义。
    if (!codex || !configured) mkdirSync(directory, { recursive: true });
    const config = join(realpathSync(directory), codex ? 'config.toml' : '.claude.json');
    // Codex 会沿 config.toml 的符号链接写入，共用同一目标时也需要共用锁。
    const target = lstatSync(config, { throwIfNoEntry: false }) ? realpathSync(config) : config;
    return join(dirname(target), '.planloom-install-' + basename(target) + '.sqlite');
  }

  #mcpPathFailure(): FailureCode | undefined {
    const node = this.#programs.node;
    if (!node) return 'PROGRAM_NOT_INSTALLED';
    if (!executable(node) || !isFile(this.#entry)) return 'PATH_INVALID';
    return undefined;
  }

  #mcpStatus(client: Client): Check {
    const { disabled, ambiguousArgs, ...status } = this.#readMcp(client);
    if (status.state === 'INSTALLED' && this.#mcpPathFailure()) {
      return { state: 'UNKNOWN', checkFailure: 'EXECUTION_FAILED' };
    }
    return status;
  }

  #readMcp(client: Client): McpCheck {
    const program = this.#program(client);
    if (program.program !== 'AVAILABLE' || !program.programPath) {
      return { state: 'UNKNOWN', checkFailure: 'PROGRAM_UNAVAILABLE' };
    }
    const codex = client === 'CODEX';
    const result = this.#call(program.programPath, ['mcp', 'get', ...(codex ? ['--json'] : []), serverName]);
    if (result.error) {
      return { state: 'UNKNOWN', checkFailure: errorCode(result.error) === 'ETIMEDOUT' ? 'TIMEOUT' : 'EXECUTION_FAILED' };
    }
    if (result.status === 0) {
      return codex
        ? codexRegistration(result.stdout, this.#programs.node, this.#entry, this.#isolation)
        : claudeRegistration(result.stdout, this.#programs.node, this.#entry, this.#isolation);
    }
    const output = [result.stdout.trim(), result.stderr.trim()].filter(Boolean);
    const missingCodex = output[0] === "Error: No MCP server named 'planloom' found.";
    const missingClaude = output[0] === 'No MCP server found with name: planloom' ||
      /^No MCP server named "planloom"\. (?:Run `claude mcp add` to add one\.|Did you mean "[\w-]+"\? Run `claude mcp list` to see all\.|Configured servers: .+)$/u
        .test(output[0] ?? '') && !output[0]?.includes('awaiting approval');
    if (result.status === 1 && output.length === 1 && (codex ? missingCodex : missingClaude)) {
      return { state: 'NOT_INSTALLED' };
    }
    if (!codex && output.some((text) => /^(?:planloom:|No MCP server named "planloom"\.)/m.test(text))) {
      return { state: 'CONFLICT', conflict: conflict(serverName, undefined) };
    }
    return { state: 'UNKNOWN', checkFailure: 'EXECUTION_FAILED' };
  }

  status() {
    return {
      clients: clients.map((client) => {
        const directory = this.#skillsDirectory(client);
        const { program, programPath } = this.#program(client);
        return {
          client,
          program,
          ...(programPath ? { programPath: this.#localPath(programPath) } : {}),
          compatibility: client === 'CODEX' ? 'VERIFIED' : 'UNVERIFIED',
          mcp: this.#mcpStatus(client),
          skills: skillStatus(this.#localPath(directory, true), skillStates(directory, this.#app)),
        };
      }),
      checkedAt: new Date().toISOString(),
    };
  }

  install(items: Item[], discovered?: Programs) {
    const appLock = acquireInstallLock(join(this.#app, '.integration-install.sqlite'));
    const configLocks = new Map<string, DatabaseSync>();
    const inaccessible = new Set<Client>();
    try {
      this.#programs = { ...readPrograms(this.#programsPath), ...discovered };
      // 请求中的项目顺序不同，也按固定客户端顺序获取锁。
      for (const client of clients) {
        if (!items.some(item => item.client === client && item.kind === 'MCP') ||
          this.#program(client).program !== 'AVAILABLE') continue;
        try {
          const path = this.#clientConfigLock(client);
          if (!configLocks.has(path)) configLocks.set(path, acquireInstallLock(path));
        } catch (error) {
          if (error instanceof InstallerError && error.code === 'INSTALLER_BUSY') throw error;
          inaccessible.add(client);
        }
      }
      if (discovered) savePrograms(this.#programsPath, this.#programs);
      const results = items.map((item) => item.kind === 'SKILL' ? this.#installSkills(item)
        : inaccessible.has(item.client) ? failure(item, 'EXECUTION_FAILED') : this.#installMcp(item));
      return { items: results, status: this.status() };
    } finally {
      for (const lock of configLocks.values()) lock.close();
      appLock.close();
    }
  }

  #installMcp(item: Item): Result {
    const program = this.#program(item.client);
    if (program.program !== 'AVAILABLE' || !program.programPath) {
      return failure(item, program.program === 'PATH_INVALID' ? 'PATH_INVALID' : 'PROGRAM_NOT_INSTALLED');
    }
    const current = this.#readMcp(item.client);
    if (current.disabled) {
      return failure(item, 'VERIFICATION_FAILED', 'Codex 已禁用 Planloom MCP。请在 Codex 中启用后重新检查。');
    }
    if (current.state === 'CONFLICT') return { ...item, outcome: 'CONFLICT', conflict: current.conflict };

    const pathFailure = this.#mcpPathFailure();
    const node = this.#programs.node;
    if (pathFailure || !node) return failure(item, pathFailure ?? 'PROGRAM_NOT_INSTALLED');
    if (current.state === 'UNKNOWN') return failure(item, current.checkFailure === 'TIMEOUT' ? 'TIMEOUT' : 'EXECUTION_FAILED');
    if (current.state === 'INSTALLED') return { ...item, outcome: 'ALREADY_INSTALLED' };
    const flags = this.#isolation === undefined ? [] : ['--env', 'PLANLOOM_HOME=' + this.#isolation];
    const scope = item.client === 'CODEX' ? [] : ['--scope', 'user', '--transport', 'stdio'];
    const result = this.#call(program.programPath, ['mcp', 'add', ...scope, serverName, ...flags, '--', node, this.#entry]);
    const actual = this.#readMcp(item.client);
    if (actual.state === 'INSTALLED') {
      const pathFailure = this.#mcpPathFailure();
      return pathFailure ? failure(item, pathFailure) : { ...item, outcome: 'INSTALLED' };
    }
    if (actual.state === 'CONFLICT' && !(actual.ambiguousArgs && result.status === 0)) {
      return { ...item, outcome: 'CONFLICT', conflict: actual.conflict };
    }
    if (result.status === 0) return { ...item, outcome: 'UNCONFIRMED' };
    if (errorCode(result.error) === 'ETIMEDOUT') return failure(item, 'TIMEOUT');
    return failure(item, 'EXECUTION_FAILED');
  }

  #installSkills(item: Item): Result {
    const directory = this.#skillsDirectory(item.client);
    const before = skillStates(directory, this.#app);
    if (before.every((check) => check.state === 'INSTALLED')) return { ...item, outcome: 'ALREADY_INSTALLED' };
    const program = this.#program(item.client);
    if (program.program !== 'AVAILABLE') {
      const existing = before.find((check) => check.state === 'CONFLICT');
      if (existing) return { ...item, outcome: 'CONFLICT', conflict: existing.conflict };
      return failure(item, program.program === 'PATH_INVALID' ? 'PATH_INVALID' : 'PROGRAM_NOT_INSTALLED');
    }
    let failed = before.some((check) => check.state === 'UNKNOWN');
    for (const [index, name] of skillNames.entries()) {
      if (before[index]?.state !== 'NOT_INSTALLED') continue;
      const source = join(this.#app, 'skills', name);
      try {
        if (!statSync(join(source, 'SKILL.md'), { throwIfNoEntry: false })?.isFile()) {
          failed = true;
          continue;
        }
        mkdirSync(directory, { recursive: true });
        symlinkSync(source, join(directory, name), 'dir');
      } catch (error) {
        if (errorCode(error) !== 'EEXIST') failed = true;
      }
    }
    const after = skillStates(directory, this.#app);
    const existing = after.find((check) => check.state === 'CONFLICT');
    if (existing) return { ...item, outcome: 'CONFLICT', conflict: existing.conflict };
    if (after.every((check) => check.state === 'INSTALLED')) return { ...item, outcome: 'INSTALLED' };
    return failed ? failure(item, 'EXECUTION_FAILED') : { ...item, outcome: 'UNCONFIRMED' };
  }
}

function failure(item: Item, code: FailureCode, detail?: string): Result {
  return { ...item, outcome: 'FAILED', failure: { code, detail } };
}

function execute([command, ...args]: string[]) {
  if (command === 'status' && !args.length) return new IntegrationInstaller().status();
  if (command === 'install') {
    const items = parseItems(args);
    return new IntegrationInstaller().install(items);
  }
  if (command === 'discover' && args.length === programNames.length) {
    const discovered: Programs = {};
    for (const [index, name] of programNames.entries()) {
      const candidate = args[index];
      if (candidate === '') continue;
      if (!absolute(candidate) || !executable(candidate)) throw new InstallerError('INVALID_DISCOVERED_PATH');
      discovered[name] = candidate;
    }
    if (!discovered.node) throw new InstallerError('NODE_NOT_INSTALLED');
    return new IntegrationInstaller().install(allItems(), discovered);
  }
  throw new InstallerError('INVALID_COMMAND');
}

try {
  console.log(JSON.stringify(execute(process.argv.slice(2))));
} catch (error) {
  process.exitCode = 1;
  console.log(JSON.stringify({ error: error instanceof InstallerError ? error.code : 'INSTALLER_UNAVAILABLE' }));
}
