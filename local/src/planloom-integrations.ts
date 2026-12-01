#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  accessSync, chmodSync, constants, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync,
  realpathSync, renameSync, rmSync, statSync, symlinkSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { lockLocalFile } from './local-file-lock.js';
import { fileDigest, integrationManifest, isSkillName, releaseSkills, skillTree } from './integration-release.js';
import { parse, stringify, TomlError } from 'smol-toml';
import type { AST } from 'toml-eslint-parser';

const require = createRequire(import.meta.url);
const clients = ['CODEX', 'CLAUDE_CODE'] as const;
const legacySkillCount = 2;
const programNames = ['node', 'codex', 'claude'] as const;
const serverName = 'planloom';
const goalApproval = { create_goal: { approval_mode: 'prompt' } };
const inlineGoalApproval = 'tools = { create_goal = { approval_mode = "prompt" } }';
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
  { disabled?: true; outdated?: true };
type McpStatus = Check | { state: 'WRITTEN_UNTRUSTED' | 'PARTIAL' };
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
  directory?: LocalPath;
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

function readOptionalFile(path: string) {
  try {
    return readFileSync(path);
  } catch (error) {
    if (errorCode(error) === 'ENOENT') return undefined;
    throw error;
  }
}

function linkedWorktreeMainDirectory(worktree: string) {
  const { status, stdout } = spawnSync('/usr/bin/git', ['-C', worktree, 'worktree', 'list', '--porcelain', '-z'], {
    env: { GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' },
    encoding: 'utf-8',
    timeout: 1000,
    killSignal: 'SIGKILL',
    maxBuffer: 128 * 1024,
  });
  if (status !== 0) return undefined;
  const [main, ...linked] = stdout.split('\0\0').map(entry => entry.split('\0')[0]);
  if (!main.startsWith('worktree ') || !linked.includes('worktree ' + worktree)) return undefined;
  return main.slice('worktree '.length);
}

function saveAtomically(path: string, content: Buffer, previous: Buffer | undefined, previousMode?: number) {
  if (previous?.equals(content)) return;
  const temporaryDirectory = mkdtempSync(join(dirname(path), '.planloom-integration-'));
  const temporaryFile = join(temporaryDirectory, 'next');
  try {
    writeFileSync(temporaryFile, content, { mode: 0o600, flush: true });
    if (previousMode !== undefined) chmodSync(temporaryFile, previousMode);
    const current = readOptionalFile(path);
    if (previous ? !current?.equals(previous) : current !== undefined) {
      throw new InstallerError('INSTALL_CONFIG_CHANGED');
    }
    renameSync(temporaryFile, path);
  } finally {
    rmSync(temporaryDirectory, { recursive: true, force: true });
  }
}

function saveRecord(path: string, value: unknown) {
  saveAtomically(path, Buffer.from(JSON.stringify(value, null, 2) + '\n'), readOptionalFile(path));
}

function contained(directory: string, path: string) {
  const rest = relative(directory, path);
  return !isAbsolute(rest) && rest !== '..' && !rest.startsWith('../');
}

function canonicalOrSelf(path: string) {
  try {
    return realpathSync.native(path);
  } catch (error) {
    if (errorCode(error) === 'ENOENT') return path;
    throw error;
  }
}

function writableDirectory(path: string) {
  const stat = statSync(path);
  if (!stat.isDirectory() || (stat.mode & 0o222) === 0) {
    throw new InstallerError('INTEGRATION_DIRECTORY_NOT_WRITABLE');
  }
  try {
    accessSync(path, constants.R_OK | constants.W_OK | constants.X_OK);
  } catch {
    throw new InstallerError('INTEGRATION_DIRECTORY_NOT_WRITABLE');
  }
}

function fixedDirectory(project: string, components: string[]) {
  if (realpathSync.native(project) !== project) {
    throw new InstallerError('INTEGRATION_DIRECTORY_FORBIDDEN');
  }
  let current = project;
  for (const component of components) {
    current = join(current, component);
    const info = lstatSync(current, { throwIfNoEntry: false });
    if (!info) continue;
    if (!info.isDirectory() || realpathSync.native(current) !== current) {
      throw new InstallerError('INTEGRATION_DIRECTORY_FORBIDDEN');
    }
    writableDirectory(current);
  }
  return current;
}

function fixedFile(directory: string, name: string) {
  const path = join(directory, name);
  const info = lstatSync(path, { throwIfNoEntry: false });
  if (info && (!info.isFile() || info.nlink !== 1 || realpathSync.native(path) !== path)) {
    throw new InstallerError('INTEGRATION_DIRECTORY_FORBIDDEN');
  }
  return { path, info };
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

function skillStatus(directory: LocalPath | undefined, expectedCount: number, checks: Check[], obsolete: Check[] = []): SkillStatus {
  const conflicts = [...checks, ...obsolete].flatMap(check => check.state === 'CONFLICT' ? [check.conflict] : []);
  const failed = [...checks, ...obsolete].find(check => check.state === 'UNKNOWN');
  const installedCount = checks.filter(check => check.state === 'INSTALLED').length;
  const counts = { directory, conflicts, expectedCount, installedCount };
  if (failed) return { ...counts, state: 'UNKNOWN', installedCount: null, checkFailure: failed.checkFailure };
  if (conflicts.length) return { ...counts, state: 'CONFLICT' };
  if (obsolete.some(check => check.state === 'INSTALLED')) return { ...counts, state: 'PARTIAL' };
  if (installedCount === expectedCount) return { ...counts, state: 'INSTALLED' };
  return { ...counts, state: installedCount === 0 ? 'NOT_INSTALLED' : 'PARTIAL' };
}

function linkIdentity(path: string) {
  const info = lstatSync(path, { bigint: true, throwIfNoEntry: false });
  return info?.isSymbolicLink() ? [info.dev, info.ino, info.birthtimeNs].join(':') : undefined;
}

function linkState(directory: string, name: string, source: string, verifiedTree?: ReturnType<typeof skillTree>): Check {
  const path = join(directory, name);
  try {
    const info = lstatSync(path, { throwIfNoEntry: false });
    if (!info) return { state: 'NOT_INSTALLED' };
    const link = info.isSymbolicLink() ? readlinkSync(path) : undefined;
    const target = link === undefined ? path : resolve(directory, link);
    if (target !== source) return { state: 'CONFLICT', conflict: conflict(name, target) };
    // 安装器写入的绝对路径直接引用已校验的发行包。其他链接仍需读回实际内容。
    if (verifiedTree && (link === source ? !statSync(path).isDirectory()
      : JSON.stringify(skillTree(path)) !== JSON.stringify(verifiedTree))) {
      return { state: 'UNKNOWN', checkFailure: 'EXECUTION_FAILED' };
    }
    return { state: 'INSTALLED' };
  } catch {
    return { state: 'UNKNOWN', checkFailure: 'EXECUTION_FAILED' };
  }
}

function sameProgram(value: unknown, recorded: string | undefined) {
  if (value === recorded) return recorded !== undefined;
  if (!recorded || !absolute(value)) return false;
  try {
    return realpathSync.native(value) === realpathSync.native(recorded);
  } catch {
    return false;
  }
}

function registration(found: unknown, node: string | undefined, entry: string, isolatedHome?: string): McpCheck {
  const config = record(found);
  const env = record(config?.env);
  const sameCommand = sameProgram(config?.command, node);
  if (sameCommand && config && Array.isArray(config.args) &&
      config.args.length === 1 && config.args[0] === entry && config.url === undefined &&
      (config.type === undefined || config.type === 'stdio') &&
      (isolatedHome === undefined ? !env?.PLANLOOM_HOME : env?.PLANLOOM_HOME === isolatedHome)) {
    if (config.enabled === false) {
      return { state: 'UNKNOWN', checkFailure: 'EXECUTION_FAILED', disabled: true };
    }
    return { state: 'INSTALLED' };
  }
  const target = sameCommand && Array.isArray(config?.args) ? config.args[0] : config?.command;
  return { state: 'CONFLICT', conflict: conflict(serverName, target) };
}

function codexRegistration(found: unknown, node: string | undefined, entry: string, isolatedHome?: string): McpCheck {
  const status = registration(found, node, entry, isolatedHome);
  const config = record(found);
  const tool = record(record(config?.tools)?.create_goal);
  if (status.state === 'INSTALLED' && tool?.approval_mode !== goalApproval.create_goal.approval_mode) {
    return { state: 'CONFLICT', conflict: conflict(serverName, config?.command) };
  }
  return status;
}

const projectConfigDecoder = new TextDecoder('utf-8', { fatal: true });

function configData(bytes: Buffer, codex: boolean) {
  const content = projectConfigDecoder.decode(bytes);
  const config = record(codex ? parse(content, { integersAsBigInt: true }) : JSON.parse(content));
  if (!config) throw new InstallerError('INVALID_PROJECT_CONFIG');
  return config;
}

function claudeRegistration(found: unknown, node: string | undefined, entry: string, isolatedHome?: string): McpCheck {
  const config = record(found);
  const environment = config?.env === undefined ? {} : record(config.env);
  if (!config || Object.keys(config).some(key => !['command', 'args', 'type', 'env'].includes(key)) ||
      !environment || Object.keys(environment).length !== (isolatedHome === undefined ? 0 : 1)) {
    return { state: 'CONFLICT', conflict: conflict(serverName, config?.command) };
  }
  return registration(config, node, entry, isolatedHome);
}

function replaceConfigBytes(previous: Buffer, source: string, start: number, end: number, text: string, suffix = '') {
  const bom = previous.length - Buffer.byteLength(source);
  const byteOffset = (offset: number) => bom + Buffer.byteLength(source.slice(0, offset));
  return Buffer.concat([previous.subarray(0, byteOffset(start)), Buffer.from(text),
    previous.subarray(byteOffset(end)), Buffer.from(suffix)]);
}

function writeClaudeRegistration(previous: Buffer | undefined, entry: unknown) {
  const value = JSON.stringify(entry);
  const property = JSON.stringify(serverName) + ': ' + value;
  if (!previous) return Buffer.from('{\n  "mcpServers": {\n    ' + property + '\n  }\n}\n');
  const { isMap, isNode, parseDocument }: typeof import('yaml') = require('yaml');
  const source = projectConfigDecoder.decode(previous);
  // JSON 的 CR 只能出现在空白中。替换成空格后用 YAML 的 JSON schema 定位，保持字符偏移。
  const { contents: root, errors } = parseDocument(source.replaceAll('\r', ' '), { schema: 'json', prettyErrors: false });
  if (errors.length || !isMap(root)) throw new InstallerError('INVALID_PROJECT_CONFIG');
  const servers = root.get('mcpServers', true);
  if (servers !== undefined && !isMap(servers)) throw new InstallerError('INVALID_PROJECT_CONFIG');
  const parent = servers ?? root;
  const existing = servers?.get(serverName, true);
  const last = parent.items.at(-1);
  const anchor = existing ?? last?.value ?? parent;
  if (!isNode(anchor) || !anchor.range) throw new InstallerError('INVALID_PROJECT_CONFIG');
  const [start, end] = anchor.range;
  const offset = existing ? start : last ? end : start + 1;
  const insertion = existing ? value : (last ? ', ' : '') + (servers ? property : '"mcpServers": {' + property + '}');
  return replaceConfigBytes(previous, source, offset, existing ? end : offset, insertion);
}

function insertInlineRegistration(previous: Buffer, command: string, entry: string, isolatedHome?: string) {
  const { getStaticTOMLValue, parseTOML }: typeof import('toml-eslint-parser') = require('toml-eslint-parser');
  const source = projectConfigDecoder.decode(previous);
  const ast = parseTOML(source);
  for (const statement of ast.body[0].body) {
    if (statement.type !== 'TOMLKeyValue' || statement.value.type !== 'TOMLInlineTable' ||
        statement.key.keys.length !== 1 || getStaticTOMLValue(statement.key)[0] !== 'mcp_servers') continue;
    const inline = statement.value;
    const last = inline.body.at(-1);
    const offset = last?.range[1] ?? inline.range[0] + 1;
    const environment = isolatedHome === undefined ? '' : ', env = { PLANLOOM_HOME = ' + JSON.stringify(isolatedHome) + ' }';
    const insertion = (last ? ', ' : ' ') + serverName + ' = { command = ' + JSON.stringify(command) +
      ', args = ' + JSON.stringify([entry]) + environment + ', ' + inlineGoalApproval + ' }';
    return replaceConfigBytes(previous, source, offset, offset, insertion);
  }
  throw new InstallerError('INVALID_PROJECT_CONFIG');
}

function updateCodexRegistration(previous: Buffer, command: string, addApproval: boolean) {
  const { getStaticTOMLValue, parseTOML }: typeof import('toml-eslint-parser') = require('toml-eslint-parser');
  function codexCommandValue(statements: (AST.TOMLKeyValue | AST.TOMLTable)[], parents: string[] = []): AST.TOMLContentNode | undefined {
    for (const statement of statements) {
      const keys = [...parents, ...getStaticTOMLValue(statement.key)];
      if (keys.some((key, index) => key !== ['mcp_servers', serverName, 'command'][index])) continue;
      if (statement.type === 'TOMLTable') {
        const found = codexCommandValue(statement.body, keys);
        if (found) return found;
      } else if (keys.length === 3) {
        return statement.value;
      } else if (statement.value.type === 'TOMLInlineTable') {
        const found = codexCommandValue(statement.value.body, keys);
        if (found) return found;
      }
    }
  }

  const source = projectConfigDecoder.decode(previous);
  const old = codexCommandValue(parseTOML(source).body[0].body);
  if (!old) throw new InstallerError('INVALID_PROJECT_CONFIG');
  const inline = old.parent.type === 'TOMLKeyValue' && old.parent.parent.type === 'TOMLInlineTable';
  const insert = addApproval && inline ? ', ' + inlineGoalApproval : '';
  const suffix = addApproval && !inline
    ? '\n' + stringify({ mcp_servers: { [serverName]: { tools: goalApproval } } })
    : '';
  return replaceConfigBytes(previous, source, old.range[0], old.range[1], JSON.stringify(command) + insert, suffix);
}

async function acquireInstallLock(path: string) {
  const releaseLock = await lockLocalFile(path);
  if (!releaseLock) throw new InstallerError('INSTALLER_BUSY');
  return releaseLock;
}

function acquireProjectLock(project: string) {
  // 不在项目或用户配置中写入锁文件。不同应用实例通过实际目录的设备号和 inode 共用锁。
  const lockDirectory = join(realpathSync.native('/tmp'), 'planloom-integration-locks-' + process.getuid?.());
  try {
    mkdirSync(lockDirectory, { mode: 0o700 });
  } catch (error) {
    if (errorCode(error) !== 'EEXIST') throw error;
  }
  const info = lstatSync(lockDirectory);
  if (!info.isDirectory() || info.uid !== process.getuid?.() || (info.mode & 0o077) !== 0) {
    throw new InstallerError('INSTALLER_UNAVAILABLE');
  }
  const { dev, ino } = statSync(project, { bigint: true });
  const key = createHash('sha256').update(dev + ':' + ino).digest('hex');
  return acquireInstallLock(fixedFile(lockDirectory, key + '.lock').path);
}

class IntegrationInstaller {
  readonly #home: string;
  readonly #app: string;
  readonly #isolation: string | undefined;
  readonly #programsPath: string;
  readonly #recordedPath: string;
  readonly #entry: string;
  #programs: Programs;

  constructor() {
    this.#home = realpathSync.native(homedir());
    this.#isolation = process.env.PLANLOOM_HOME;
    const configured = this.#isolation ?? join(this.#home, 'Library/Application Support/Planloom');
    if (!absolute(configured) || !statSync(configured, { throwIfNoEntry: false })?.isDirectory()) {
      throw new InstallerError('INVALID_PLANLOOM_HOME');
    }
    this.#app = realpathSync.native(configured);
    accessSync(this.#app, constants.R_OK | constants.W_OK | constants.X_OK);
    this.#entry = join(this.#app, 'local/dist/planloom-mcp.js');
    this.#programsPath = join(this.#app, 'integration-programs.json');
    this.#recordedPath = join(this.#app, 'integration-directory.json');
    this.#programs = readPrograms(this.#programsPath);
  }

  recordedDirectory() {
    const bytes = readOptionalFile(this.#recordedPath);
    if (!bytes) return null;
    const path = json(bytes.toString('utf-8'));
    if (!absolute(path)) throw new InstallerError('INVALID_DIRECTORY_RECORD');
    return path;
  }

  #program(client: Client) {
    return getProgram(this.#programs[client === 'CODEX' ? 'codex' : 'claude']);
  }

  #localPath(path: string, directory = false): LocalPath {
    const displayPath = path.startsWith(this.#home + '/') ? '~' + path.slice(this.#home.length) : path;
    return { path, displayPath: directory ? displayPath + '/' : displayPath };
  }

  #codexHome() {
    return resolve(this.#home, process.env.CODEX_HOME || '.codex');
  }

  #validateDirectory(input: string) {
    if (!absolute(input) || input.length > 4096) throw new InstallerError('INTEGRATION_DIRECTORY_INVALID');
    let project: string;
    try {
      project = realpathSync.native(input);
    } catch (error) {
      if (errorCode(error) === 'ENOENT' || errorCode(error) === 'ENOTDIR') {
        throw new InstallerError('INTEGRATION_DIRECTORY_NOT_FOUND');
      }
      if (errorCode(error) === 'ELOOP') throw new InstallerError('INTEGRATION_DIRECTORY_INVALID');
      throw new InstallerError('INTEGRATION_DIRECTORY_NOT_WRITABLE');
    }
    if (!absolute(project)) throw new InstallerError('INTEGRATION_DIRECTORY_INVALID');
    if (!statSync(project).isDirectory()) throw new InstallerError('INTEGRATION_DIRECTORY_NOT_FOUND');

    const spaceConfig = readOptionalFile(join(this.#app, 'config.json'));
    const workspace = spaceConfig && record(JSON.parse(spaceConfig.toString('utf-8')))?.workspace;
    const protectedPaths = [
      this.#app, ...(absolute(workspace) ? [workspace] : []),
      this.#codexHome(), ...['.codex', '.agents', '.claude'].map(name => join(this.#home, name)),
      ...(process.env.CLAUDE_CONFIG_DIR ? [resolve(this.#home, process.env.CLAUDE_CONFIG_DIR)] : []),
    ].map(canonicalOrSelf);
    const systemPaths = [
      '/System', '/Library', '/Applications', '/bin', '/sbin', '/usr', '/opt', '/dev',
      '/etc', '/var', '/Volumes/Preboot', '/private/etc', '/private/var',
    ].map(canonicalOrSelf);
    const temporaryRoots = ['/tmp', '/var/folders'].map(canonicalOrSelf);
    const temporary = temporaryRoots.some(root => project !== root && contained(root, project));
    const system = systemPaths.some(path => contained(path, project));
    const product = protectedPaths.some(path => contained(path, project));
    const systemRoots = ['/', '/private', '/Users', '/Volumes', '/cores', '/tmp', '/var/folders'].map(canonicalOrSelf);
    if (project === this.#home || systemRoots.includes(project) || product || (system && !temporary)) {
      throw new InstallerError('INTEGRATION_DIRECTORY_FORBIDDEN');
    }
    writableDirectory(project);

    return project;
  }

  #receiptPath(item: Item, project: string, create = false) {
    const { dev, ino } = statSync(project, { bigint: true });
    const identity = createHash('sha256').update(JSON.stringify([project, String(dev), String(ino)])).digest('hex');
    const directory = fixedDirectory(this.#app, ['integration-receipts']);
    if (create) mkdirSync(directory, { recursive: true, mode: 0o700 });
    return fixedFile(fixedDirectory(this.#app, ['integration-receipts']), identity + '-' + item.client + '-' + item.kind + '.json').path;
  }

  #releaseManifest() {
    const bytes = readOptionalFile(join(this.#app, integrationManifest));
    if (!bytes) {
      if (lstatSync(join(this.#app, 'local/dist/integration-release.js'), { throwIfNoEntry: false })) {
        throw new InstallerError('INVALID_INTEGRATION_RELEASE');
      }
      return undefined;
    }
    const manifest = record(JSON.parse(bytes.toString('utf-8')));
    if (!manifest || !record(manifest.skills) || typeof manifest.mcp !== 'string') {
      throw new InstallerError('INVALID_INTEGRATION_RELEASE');
    }
    return manifest;
  }

  #skillRelease() {
    try {
      const skills = releaseSkills(this.#app);
      const manifest = this.#releaseManifest();
      const serialized = JSON.stringify(skills);
      if (!Object.keys(skills).length || manifest && JSON.stringify(manifest.skills) !== serialized) return null;
      return { skills, digest: createHash('sha256').update(serialized).digest('hex') };
    } catch {
      return null;
    }
  }

  #skillReceipt(item: Item, project: string) {
    const bytes = readOptionalFile(this.#receiptPath(item, project));
    if (!bytes) return { digest: undefined, owned: new Map<string, string>() };
    const receipt = record(JSON.parse(bytes.toString('utf-8')));
    const owned = Object.entries(record(receipt?.owned) ?? {});
    if (!receipt || typeof receipt.digest !== 'string' || !record(receipt.owned)
        || owned.some(([name, identity]) => !isSkillName(name) || typeof identity !== 'string')) {
      throw new InstallerError('INVALID_INTEGRATION_RECEIPT');
    }
    return { digest: receipt.digest, owned: new Map(owned as [string, string][]) };
  }

  #obsoleteSkill(directory: string, name: string, identity: string) {
    const source = join(this.#app, 'skills', name);
    const check = linkState(directory, name, source);
    if (check.state === 'INSTALLED' && linkIdentity(join(directory, name)) !== identity) {
      return { state: 'CONFLICT', conflict: conflict(name, source) } as const;
    }
    return check;
  }

  #skillChecks(directory: string, skills: ReturnType<typeof releaseSkills>, owned: Map<string, string>) {
    const checks = Object.entries(skills).map(([name, tree]) => ({
      name, check: linkState(directory, name, join(this.#app, 'skills', name), tree),
    }));
    const obsolete = [...owned].filter(([name]) => !Object.hasOwn(skills, name)).map(([name, identity]) => ({
      name, identity, check: this.#obsoleteSkill(directory, name, identity),
    }));
    return { checks, obsolete };
  }

  #skillStatus(client: Client, project: string | null, release = this.#skillRelease()) {
    if (!release) return skillStatus(undefined, legacySkillCount, [{ state: 'UNKNOWN', checkFailure: 'EXECUTION_FAILED' }]);
    const { skills } = release;
    const expectedCount = Object.keys(skills).length;
    let path: LocalPath | undefined;
    try {
      if (!project) return skillStatus(undefined, expectedCount, []);
      const directory = this.#skillsDirectory(client, project);
      path = this.#localPath(directory, true);
      const { owned } = this.#skillReceipt({ client, kind: 'SKILL' }, project);
      const { checks, obsolete } = this.#skillChecks(directory, skills, owned);
      return skillStatus(path, expectedCount, checks.map(entry => entry.check), obsolete.map(entry => entry.check));
    } catch {
      return skillStatus(path, expectedCount, [{ state: 'UNKNOWN', checkFailure: 'EXECUTION_FAILED' }]);
    }
  }

  #skillsDirectory(client: Client, project: string) {
    return fixedDirectory(project, [client === 'CODEX' ? '.agents' : '.claude', 'skills']);
  }

  #mcpFile(client: Client, project: string) {
    return client === 'CODEX' ? fixedFile(fixedDirectory(project, ['.codex']), 'config.toml')
      : fixedFile(fixedDirectory(project, []), '.mcp.json');
  }

  #trust(project: string) {
    try {
      const source = readOptionalFile(join(this.#codexHome(), 'config.toml'));
      if (!source) return false;
      const projects = record(configData(source, true).projects);
      if (projects && Object.hasOwn(projects, project)) return record(projects[project])?.trust_level === 'trusted';
      // 独立仓库使用最近的 Git 根，已登记的 linked worktree 使用主工作树。
      for (let directory = project; directory !== dirname(directory); directory = dirname(directory)) {
        const marker = lstatSync(join(directory, '.git'), { throwIfNoEntry: false });
        if (marker) {
          const main = marker.isFile() ? linkedWorktreeMainDirectory(directory) : undefined;
          return record(projects?.[main ?? directory])?.trust_level === 'trusted';
        }
      }
      return false;
    } catch {
      return undefined;
    }
  }

  #callClaude(path: string, args: string[], project: string) {
    const pathEntries = programNames.flatMap((name) => {
      const program = this.#programs[name];
      return program && !dirname(program).includes(':') ? [dirname(program)] : [];
    });
    const home = mkdtempSync(join(this.#app, '.integration-claude-'));
    try {
      return spawnSync(path, args, {
        cwd: project,
        env: {
          HOME: home,
          CLAUDE_CONFIG_DIR: join(home, '.claude'),
          PATH: [...new Set([...pathEntries, '/usr/bin', '/bin', '/usr/sbin', '/sbin'])].join(':'),
          LANG: 'en_US.UTF-8',
        },
        encoding: 'utf-8',
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 5000,
        killSignal: 'SIGKILL',
        maxBuffer: 1024 * 1024,
      });
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  }

  #mcpPathFailure(): FailureCode | undefined {
    const node = this.#programs.node;
    if (!node) return 'PROGRAM_NOT_INSTALLED';
    if (!executable(node) || !isFile(this.#entry)) return 'PATH_INVALID';
    try {
      const manifest = this.#releaseManifest();
      if (manifest && manifest.mcp !== fileDigest(this.#entry)) return 'VERIFICATION_FAILED';
    } catch {
      return 'VERIFICATION_FAILED';
    }
    return undefined;
  }

  #mcpStatus(client: Client, project: string): McpStatus {
    const { disabled, outdated, ...status } = this.#readMcp(client, project);
    if (outdated) return { state: 'PARTIAL' };
    if (status.state !== 'INSTALLED') return status;
    const pathFailure = this.#mcpPathFailure();
    if (pathFailure === 'VERIFICATION_FAILED') return { state: 'UNKNOWN', checkFailure: 'UNPARSEABLE_OUTPUT' };
    if (pathFailure || this.#program(client).program !== 'AVAILABLE') {
      return { state: 'UNKNOWN', checkFailure: 'PROGRAM_UNAVAILABLE' };
    }
    if (client !== 'CODEX') return status;
    const trusted = this.#trust(project);
    if (trusted === undefined) return { state: 'UNKNOWN', checkFailure: 'UNPARSEABLE_OUTPUT' };
    return trusted ? status : { state: 'WRITTEN_UNTRUSTED' };
  }

  #readMcp(client: Client, project: string): McpCheck {
    try {
      const { path } = this.#mcpFile(client, project);
      const bytes = readOptionalFile(path);
      if (!bytes) return { state: 'NOT_INSTALLED' };
      const data = configData(bytes, client === 'CODEX');
      const servers = data[client === 'CODEX' ? 'mcp_servers' : 'mcpServers'];
      if (servers === undefined) return { state: 'NOT_INSTALLED' };
      const entries = record(servers);
      if (!entries) return { state: 'CONFLICT', conflict: conflict(serverName, undefined) };
      if (!Object.hasOwn(entries, serverName)) return { state: 'NOT_INSTALLED' };
      const value = entries[serverName];
      const verify = client === 'CODEX' ? codexRegistration : claudeRegistration;
      const status = verify(value, this.#programs.node, this.#entry, this.#isolation);
      if (status.state !== 'CONFLICT') return status;
      const owned = client === 'CODEX' ? this.#codexOwnedCommand({ client, kind: 'MCP' }, project, value)
        : this.#ownsClaudeRegistration(project, value);
      return owned ? { ...status, outdated: true } : status;
    } catch (error) {
      return { state: 'UNKNOWN', checkFailure:
        error instanceof SyntaxError || error instanceof TomlError || error instanceof InstallerError && error.code === 'INVALID_PROJECT_CONFIG'
          ? 'UNPARSEABLE_OUTPUT' : 'EXECUTION_FAILED' };
    }
  }

  status(input?: string) {
    const recorded = this.recordedDirectory();
    const selected = input ?? recorded;
    const project = selected === null ? null : this.#validateDirectory(selected);
    const skillRelease = this.#skillRelease();
    return {
      directory: project ? this.#localPath(project) : null,
      recordedDirectory: recorded ? this.#localPath(recorded) : null,
      clients: clients.map((client) => {
        const { program, programPath } = this.#program(client);
        return {
          client,
          program,
          ...(programPath ? { programPath: this.#localPath(programPath) } : {}),
          compatibility: client === 'CODEX' ? 'VERIFIED' : 'UNVERIFIED',
          mcp: project ? this.#mcpStatus(client, project) : { state: 'NOT_INSTALLED' },
          skills: this.#skillStatus(client, project, skillRelease),
        };
      }),
      checkedAt: new Date().toISOString(),
    };
  }

  async install(input: string, items: Item[], discovered?: Programs) {
    // 与正式发行包切换共用应用锁，保证写入和读回使用同一发行包。
    const releaseApp = await acquireInstallLock(fixedFile(this.#app, '.runtime.lock').path);
    try {
      const project = this.#validateDirectory(input);
      const releaseProject = await acquireProjectLock(project);
      try {
        if (this.#validateDirectory(project) !== project) {
          throw new InstallerError('INTEGRATION_DIRECTORY_FORBIDDEN');
        }
        this.#programs = { ...readPrograms(this.#programsPath), ...discovered };
        if (discovered) saveRecord(this.#programsPath, this.#programs);
        saveRecord(this.#recordedPath, project);
        const results = items.map(item => this.#installItem(item, project));
        return { items: results, status: this.status(project) };
      } finally {
        await releaseProject();
      }
    } finally {
      await releaseApp();
    }
  }

  #installItem(item: Item, project: string): Result {
    try {
      if (item.kind === 'SKILL') this.#skillsDirectory(item.client, project);
      else this.#mcpFile(item.client, project);
    } catch {
      return failure(item, 'EXECUTION_FAILED', item.kind === 'SKILL'
        ? '项目中的 Skill 目录不可用。' : '项目中的 MCP 配置路径不可用。');
    }
    return item.kind === 'SKILL' ? this.#installSkills(item, project) : this.#installMcp(item, project);
  }

  #installMcp(item: Item, project: string): Result {
    const program = this.#program(item.client);
    if (program.program !== 'AVAILABLE' || !program.programPath) {
      return failure(item, program.program === 'PATH_INVALID' ? 'PATH_INVALID' : 'PROGRAM_NOT_INSTALLED');
    }
    const current = this.#readMcp(item.client, project);
    if (current.disabled) {
      return failure(item, 'VERIFICATION_FAILED', 'Codex 已禁用 Planloom MCP。请在 Codex 中启用后重新检查。');
    }
    if (current.state === 'CONFLICT' && !current.outdated) {
      return { ...item, outcome: 'CONFLICT', conflict: current.conflict };
    }

    const pathFailure = this.#mcpPathFailure();
    const node = this.#programs.node;
    if (pathFailure === 'VERIFICATION_FAILED') return failure(item, pathFailure, '无法核对发行包中的 MCP 入口。');
    if (pathFailure || !node) return failure(item, pathFailure ?? 'PROGRAM_NOT_INSTALLED');
    if (current.state === 'UNKNOWN') return failure(item, 'EXECUTION_FAILED');
    if (current.state === 'INSTALLED') return { ...item, outcome: 'ALREADY_INSTALLED' };

    let writeResult: 'written' | 'timed-out' | 'failed' = 'failed';
    try {
      if (item.client === 'CODEX') {
        writeResult = this.#writeCodex(item, project, node) ? 'written' : 'failed';
      } else {
        writeResult = this.#writeClaude(project, program.programPath, node);
      }
    } catch {
      // 写入返回失败时仍读回可观察结果。
    }
    const actual = this.#readMcp(item.client, project);
    if (actual.state === 'INSTALLED') {
      const pathFailure = this.#mcpPathFailure();
      if (pathFailure) return failure(item, pathFailure);
      return { ...item, outcome: 'INSTALLED' };
    }
    if (actual.state === 'CONFLICT' && !actual.outdated) return { ...item, outcome: 'CONFLICT', conflict: actual.conflict };
    if (writeResult === 'written') return { ...item, outcome: 'UNCONFIRMED' };
    return failure(item, writeResult === 'timed-out' ? 'TIMEOUT' : 'EXECUTION_FAILED');
  }

  #ownsClaudeRegistration(project: string, registration: unknown) {
    const receipt = readOptionalFile(this.#receiptPath({ client: 'CLAUDE_CODE', kind: 'MCP' }, project));
    const owned = receipt && json(receipt.toString('utf-8'));
    return Array.isArray(owned) && owned.some(entry => isDeepStrictEqual(entry, registration));
  }

  #writeClaude(project: string, program: string, node: string): 'written' | 'timed-out' | 'failed' {
    const { path, info } = this.#mcpFile('CLAUDE_CODE', project);
    const previous = readOptionalFile(path);
    const existing = previous && record(configData(previous, false).mcpServers)?.[serverName];
    if (existing !== undefined && !this.#ownsClaudeRegistration(project, existing)) return 'failed';
    // 官方 CLI 会重排 .mcp.json，并移除 mcpServers 之外的字段。只取其生成的 Planloom 注册。
    const staging = mkdtempSync(join(this.#app, '.integration-claude-project-'));
    try {
      const environment = this.#isolation === undefined ? [] : ['--env', 'PLANLOOM_HOME=' + this.#isolation];
      const result = this.#callClaude(program,
        ['mcp', 'add', '--scope', 'project', '--transport', 'stdio', serverName, ...environment, '--', node, this.#entry],
        staging);
      const incomplete = errorCode(result.error) === 'ETIMEDOUT' ? 'timed-out' : 'failed';
      const generated = readOptionalFile(fixedFile(staging, '.mcp.json').path);
      if (!generated) return incomplete;
      const entry = record(configData(generated, false).mcpServers)?.[serverName];
      if (claudeRegistration(entry, node, this.#entry, this.#isolation).state !== 'INSTALLED') return incomplete;
      const content = writeClaudeRegistration(previous, entry);
      configData(content, false);
      this.#mcpFile('CLAUDE_CODE', project);
      // 在写入前记录两个精确版本。更新中断时，仍可核实原注册归属并重试。
      const receipt = this.#receiptPath({ client: 'CLAUDE_CODE', kind: 'MCP' }, project, true);
      saveRecord(receipt, existing === undefined ? [entry] : [existing, entry]);
      saveAtomically(path, content, previous, info ? info.mode & 0o777 : undefined);
      saveRecord(receipt, [entry]);
      return 'written';
    } finally {
      rmSync(staging, { recursive: true, force: true });
    }
  }

  #codexOwnedCommand(item: Item, project: string, value: unknown) {
    const bytes = readOptionalFile(this.#receiptPath(item, project));
    const receipt = bytes && record(json(bytes.toString('utf-8')));
    const configured = record(value);
    if (!receipt || !configured) return;
    const commands = Array.isArray(receipt.commands) ? receipt.commands : [receipt.command];
    if (!absolute(configured.command) || !commands.includes(configured.command)) return;
    const expectedKeys = this.#isolation === undefined ? ['command', 'args'] : ['command', 'args', 'env'];
    if (JSON.stringify(configured.tools) === JSON.stringify(goalApproval)) expectedKeys.push('tools');
    const env = record(configured.env);
    if (Object.keys(configured).length === expectedKeys.length && expectedKeys.every(key => Object.hasOwn(configured, key))
        && Array.isArray(configured.args) && configured.args.length === 1
        && configured.args[0] === this.#entry
        && (this.#isolation === undefined || env && Object.keys(env).length === 1 && env.PLANLOOM_HOME === this.#isolation)) {
      return configured.command;
    }
  }

  #writeCodex(item: Item, project: string, command: string) {
    const directory = fixedDirectory(project, ['.codex']);
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    const { path, info } = this.#mcpFile('CODEX', project);
    const previous = readOptionalFile(path);
    const servers = previous && configData(previous, true).mcp_servers;
    const registrations = record(servers);
    if (servers !== undefined && !registrations) return false;
    const existing = registrations && Object.hasOwn(registrations, serverName);
    const oldCommand = existing ? this.#codexOwnedCommand(item, project, registrations[serverName]) : undefined;
    if (existing && !oldCommand) return false;

    let content: Buffer;
    if (previous && oldCommand) {
      content = updateCodexRegistration(previous, command, record(registrations?.[serverName])?.tools === undefined);
      const actual = record(configData(content, true).mcp_servers)?.[serverName];
      if (codexRegistration(actual, command, this.#entry, this.#isolation).state !== 'INSTALLED') return false;
    } else {
      const entry = {
        command,
        args: [this.#entry],
        ...(this.#isolation === undefined ? {} : { env: { PLANLOOM_HOME: this.#isolation } }),
        tools: goalApproval,
      };
      const addition = stringify({ mcp_servers: { [serverName]: entry } });
      content = Buffer.concat([previous ?? Buffer.alloc(0), Buffer.from('\n' + addition + '\n')]);
      try {
        configData(content, true);
      } catch (error) {
        if (!previous || !(error instanceof TomlError)) throw error;
        // 内联表必须在原位置扩展。通过语法节点定位插入点，不重排配置。
        content = insertInlineRegistration(previous, command, this.#entry, this.#isolation);
        configData(content, true);
      }
    }
    // 配置原子替换的前后两种状态都能核实归属并重试。
    const receipt = this.#receiptPath(item, project, true);
    saveRecord(receipt, { commands: oldCommand ? [oldCommand, command] : [command] });
    this.#mcpFile('CODEX', project);
    saveAtomically(path, content, previous, info ? info.mode & 0o777 : undefined);
    saveRecord(receipt, { command });
    return true;
  }

  #installSkills(item: Item, project: string): Result {
    try {
      const directory = this.#skillsDirectory(item.client, project);
      const release = this.#skillRelease();
      if (!release) throw new InstallerError('INVALID_INTEGRATION_RELEASE');
      const { skills, digest } = release;
      const receipt = this.#skillReceipt(item, project);
      const { checks, obsolete } = this.#skillChecks(directory, skills, receipt.owned);
      if (receipt.digest === digest && checks.every(({ check }) => check.state === 'INSTALLED') && !obsolete.length) {
        return { ...item, outcome: 'ALREADY_INSTALLED' };
      }
      const program = this.#program(item.client);
      if (program.program !== 'AVAILABLE') {
        const existing = [...checks, ...obsolete].find(({ check }) => check.state === 'CONFLICT')?.check;
        if (existing?.state === 'CONFLICT') return { ...item, outcome: 'CONFLICT', conflict: existing.conflict };
        return failure(item, program.program === 'PATH_INVALID' ? 'PATH_INVALID' : 'PROGRAM_NOT_INSTALLED');
      }

      const owned = receipt.owned;
      let failed = false;
      for (const { name, check } of checks) {
        if (check.state !== 'NOT_INSTALLED') continue;
        try {
          mkdirSync(directory, { recursive: true, mode: 0o700 });
          this.#skillsDirectory(item.client, project);
          const installed = join(directory, name);
          symlinkSync(join(this.#app, 'skills', name), installed, 'dir');
          const identity = linkIdentity(installed);
          if (identity) owned.set(name, identity);
        } catch (error) {
          if (errorCode(error) !== 'EEXIST') failed = true;
        }
      }
      for (const { name, identity } of obsolete) {
        try {
          this.#skillsDirectory(item.client, project);
          const latest = this.#obsoleteSkill(directory, name, identity);
          if (latest.state === 'INSTALLED') unlinkSync(join(directory, name));
          else if (latest.state === 'UNKNOWN' || latest.state === 'CONFLICT') continue;
          owned.delete(name);
        } catch {
          failed = true;
        }
      }
      try {
        saveRecord(this.#receiptPath(item, project, true), { digest, owned: Object.fromEntries([...owned].sort()) });
      } catch {
        return failure(item, 'EXECUTION_FAILED', 'Skill 链接可能已更新，但安装回执未能保存。');
      }
      const after = this.#skillStatus(item.client, project);
      if (after.conflicts[0]) return { ...item, outcome: 'CONFLICT', conflict: after.conflicts[0] };
      if (after.state === 'INSTALLED') return { ...item, outcome: 'INSTALLED' };
      return failed ? failure(item, 'EXECUTION_FAILED') : { ...item, outcome: 'UNCONFIRMED' };
    } catch {
      return failure(item, 'VERIFICATION_FAILED', '无法核对发行包或已安装的 Skill 文件。');
    }
  }
}

function failure(item: Item, code: FailureCode, detail?: string): Result {
  return { ...item, outcome: 'FAILED', failure: { code, detail } };
}

function execute([command, ...args]: string[]) {
  if (command === 'recorded-directory' && !args.length) return new IntegrationInstaller().recordedDirectory();
  if (command === 'status' && args.length <= 1) return new IntegrationInstaller().status(args[0]);
  if (command === 'install') {
    const [directory = '', ...selection] = args;
    const items = parseItems(selection);
    return new IntegrationInstaller().install(directory, items);
  }
  if (command === 'discover' && args.length === programNames.length + 1) {
    const [directory, ...paths] = args;
    const discovered: Programs = {};
    for (const [index, name] of programNames.entries()) {
      const candidate = paths[index];
      if (candidate === '') continue;
      if (!absolute(candidate) || !executable(candidate)) throw new InstallerError('INVALID_DISCOVERED_PATH');
      discovered[name] = candidate;
    }
    if (!discovered.node) throw new InstallerError('NODE_NOT_INSTALLED');
    return new IntegrationInstaller().install(directory, allItems(), discovered);
  }
  throw new InstallerError('INVALID_COMMAND');
}

try {
  const args = process.argv.slice(2);
  const result = await execute(args);
  console.log(args[0] === 'recorded-directory' && result !== null ? result : JSON.stringify(result));
} catch (error) {
  process.exitCode = 1;
  console.log(JSON.stringify({ error: error instanceof InstallerError ? error.code : 'INSTALLER_UNAVAILABLE' }));
}
