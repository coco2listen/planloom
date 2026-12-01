import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { integrationRelease } from '../dist/integration-release.js';
import { once } from 'node:events';
import {
  chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync,
  realpathSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { expect, test } from 'vitest';

const local = fileURLToPath(new URL('../', import.meta.url));
const command = resolve(local, '../安装 AI 集成.command');
const entry = join(local, 'dist/planloom-integrations.js');
const approval = '# original\napproval_policy = "on-request"\nsandbox_mode = "read-only"\n';
const skillNames = ['goal-planning', 'plan-tomorrow'];
const codexItems = ['CODEX', 'MCP', 'CODEX', 'SKILL'];

function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'planloom-integration-')));
  t.onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, 'home');
  const codexHome = join(root, 'codex');
  const app = join(root, 'app');
  const bin = join(root, 'bin');
  const project = join(root, "项目 ; $ ' & [ ]");
  const workspace = join(root, 'workspace');
  const config = join(codexHome, 'config.toml');
  const globalSkills = join(home, '.agents', 'skills');
  const projectConfig = join(project, '.codex', 'config.toml');
  const installer = join(app, 'local/dist/planloom-integrations.js');
  const programs = join(app, 'integration-programs.json');
  const mcp = join(app, 'local/dist/planloom-mcp.js');
  const env = { HOME: home, CODEX_HOME: codexHome, CLAUDE_CONFIG_DIR: join(root, 'claude'),
    TMPDIR: tmpdir(), GIT_CEILING_DIRECTORIES: root,
    PLANLOOM_HOME: app, PATH: [bin, '/usr/bin', '/bin'].join(':') };
  for (const path of [home, codexHome, bin, project, workspace, globalSkills, join(app, 'local/dist')]) {
    mkdirSync(path, { recursive: true });
  }
  symlinkSync(entry, installer);
  writeFileSync(mcp, 'export {};\n');
  writeFileSync(join(app, 'config.json'), JSON.stringify({ port: 18080, workspace, name: '隔离规划空间' }));
  for (const skill of skillNames) {
    const dir = join(app, 'skills', skill);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'SKILL.md'), '# Fixture\n');
  }
  writeFileSync(config, approval);
  writeFileSync(join(globalSkills, 'existing'), 'original bytes');
  symlinkSync(process.execPath, join(bin, 'node'));
  symlinkSync('/usr/bin/true', join(bin, 'codex'));
  function pathRecord(value) {
    writeFileSync(programs, JSON.stringify({ node: join(bin, 'node'), codex: join(bin, 'codex'), ...value }));
  }
  pathRecord();
  function run(file, args, input) {
    return spawnSync(file, args, { cwd: root, env, encoding: 'utf-8', timeout: 18000, input });
  }
  function observe(result) {
    return { exit: result.status, stderr: result.stderr, output: JSON.parse(result.stdout || 'null') };
  }
  function snapshot(observed) {
    const canonical = JSON.stringify(observed, null, 2).replaceAll(root, '<sandbox>')
      .replace(/"checkedAt": "[^"]+"/g, '"checkedAt": "<check time>"');
    expect(JSON.parse(canonical)).toMatchSnapshot();
  }
  return { root, home, app, bin, project, workspace, config, globalSkills, projectConfig, env, mcp,
    installer, pathRecord, run, observe, snapshot,
    call: (...args) => observe(run(process.execPath, [installer, ...args])),
    setupToml: (text) => {
      mkdirSync(join(project, '.codex'), { recursive: true });
      writeFileSync(projectConfig, text);
    },
  };
}

test('项目目录校验返回拒绝原因，并解析合法目录的别名', (t) => {
  const f = fixture(t);
  const readonly = join(f.root, 'read-only');
  const alias = join(f.root, 'alias');
  const forbidden = join(f.root, 'forbidden-alias');
  mkdirSync(readonly, { mode: 0o500 });
  symlinkSync(f.project, alias);
  symlinkSync(f.workspace, forbidden);
  const results = [
    'relative', join(f.root, 'missing'), f.config, readonly, forbidden, f.app, f.home, '/System', alias,
  ].map(path => [path, f.call('status', path)]);
  chmodSync(readonly, 0o700);
  f.snapshot(results);
});

test('首次写入与读回幂等、保留 TOML 原字节、记录单一目录并保留旧项目', (t) => {
  const f = fixture(t);
  const original = Buffer.from('# 中文注释\r\nmodel = "fixture"\r\n[mcp_servers.other]\r\ncommand = "node" # other\r\n', 'utf-8');
  f.setupToml(original);
  const first = f.call('install', f.project, ...codexItems);
  const bytes = readFileSync(f.projectConfig);
  const mtime = lstatSync(f.projectConfig, { bigint: true }).mtimeNs;
  const repeated = f.call('install', f.project, ...codexItems);
  const sameMtime = mtime === lstatSync(f.projectConfig, { bigint: true }).mtimeNs;
  // 用隔离配置模拟用户在 Codex 确认信任。
  const trustedConfig = approval + '\n[projects.' + JSON.stringify(f.project) + ']\ntrust_level = "trusted"\n';
  writeFileSync(f.config, trustedConfig);
  const trusted = f.call('status');
  const secondProject = join(f.root, '新的 project');
  mkdirSync(secondProject);
  const moved = f.call('install', secondProject, ...codexItems);
  f.snapshot({ first, repeated, trusted, moved,
    originalTomlBytes: bytes.subarray(0, original.length).equals(original),
    idempotentModificationTime: sameMtime,
    oldFilesRemain: bytes.equals(readFileSync(f.projectConfig)) && skillNames.every(name =>
      readlinkSync(join(f.project, '.agents/skills', name)) === join(f.app, 'skills', name)),
    userConfigUntouchedByInstaller: trustedConfig === readFileSync(f.config, 'utf-8'),
    globalSkills: readFileSync(join(f.globalSkills, 'existing'), 'utf-8'),
    userSkillCreated: existsSync(join(f.globalSkills, 'goal-planning')),
  });
});

test('Codex MCP 状态优先读取项目目录的信任设置，其次读取最近的 Git 根', (t) => {
  const f = fixture(t);
  const child = join(f.project, 'child');
  const nested = join(f.project, 'nested');
  const separate = join(f.project, 'separate');
  const worktree = join(f.project, 'worktree');
  const gitOptions = { env: { ...f.env, GIT_CONFIG_NOSYSTEM: '1' } };
  mkdirSync(child);
  execFileSync('git', ['init', '-q', f.project], gitOptions);
  execFileSync('git', ['-C', f.project, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid',
    'commit', '-qm', 'fixture', '--allow-empty'], gitOptions);
  execFileSync('git', ['-C', f.project, 'worktree', 'add', '-qb', 'linked', worktree], gitOptions);
  execFileSync('git', ['init', '-q', nested], gitOptions);
  execFileSync('git', ['init', '-q', '--separate-git-dir', join(f.root, 'separate.git'), separate], gitOptions);
  const trust = (project, level) => `[projects.${JSON.stringify(project)}]\ntrust_level = "${level}"\n`;
  const outerTrusted = approval + trust(f.project, 'trusted');
  writeFileSync(f.config, outerTrusted);
  for (const project of [child, nested, separate, worktree]) {
    f.call('install', project, 'CODEX', 'MCP');
  }
  const status = (project) => f.call('status', project).output.clients.find(client => client.client === 'CODEX').mcp.state;
  const observed = {
    普通子目录: status(child),
    嵌套仓库: status(nested),
    Git文件指向独立仓库: status(separate),
    关联工作树: status(worktree),
  };
  writeFileSync(f.config, outerTrusted + trust(child, 'untrusted') + trust(nested, 'trusted'));
  expect({
    ...observed,
    普通子目录显式不信任: status(child),
    嵌套仓库显式信任: status(nested),
  }).toMatchInlineSnapshot(`
    {
      "Git文件指向独立仓库": "WRITTEN_UNTRUSTED",
      "关联工作树": "INSTALLED",
      "嵌套仓库": "WRITTEN_UNTRUSTED",
      "嵌套仓库显式信任": "INSTALLED",
      "普通子目录": "INSTALLED",
      "普通子目录显式不信任": "WRITTEN_UNTRUSTED",
    }
  `);
});

test('向已有 MCP 内联表写入 Planloom，保留其余 TOML 字节', (t) => {
  const f = fixture(t);
  const prefix = '# 中文注释\r\n"mcp_servers" = { other = { command = "/usr/bin/true" }';
  const suffix = ' } # existing\r\nmodel = "fixture"\r\n';
  f.setupToml(prefix + suffix);
  const installed = f.call('install', f.project, 'CODEX', 'MCP');
  const actual = readFileSync(f.projectConfig, 'utf-8');
  f.snapshot({ installed: installed.output.items, mcp: installed.output.status.clients[0].mcp,
    preserved: actual.startsWith(prefix) && actual.endsWith(suffix),
    addedInsideOriginalTable: actual.slice(prefix.length, -suffix.length).includes('planloom = {') });
});

test.for(['table', 'inline'])('重新安装为旧 Codex MCP 注册补上逐次创建审批（%s）', (format, t) => {
  const f = fixture(t);
  if (format === 'inline') f.setupToml('mcp_servers = { other = { command = "node" } }\n');
  const installed = f.call('install', f.project, 'CODEX', 'MCP');
  const withApproval = readFileSync(f.projectConfig, 'utf-8');
  const approval = format === 'inline'
    ? ', tools = { create_goal = { approval_mode = "prompt" } }'
    : '\n[mcp_servers.planloom.tools.create_goal]\napproval_mode = "prompt"\n';
  const legacy = withApproval.replace(approval, '');
  f.setupToml(legacy);
  const stale = f.call('status').output.clients[0].mcp;
  const migration = f.call('install', f.project, 'CODEX', 'MCP');
  const migrated = readFileSync(f.projectConfig, 'utf-8');
  const custom = migrated.replace('approval_mode = "prompt"', 'approval_mode = "approve"');
  f.setupToml(custom);
  const conflict = f.call('install', f.project, 'CODEX', 'MCP');
  f.snapshot({
    first: installed.output.items.map(item => item.outcome),
    removed: legacy !== withApproval,
    stale: stale.state,
    migration: migration.output.items.map(item => item.outcome),
    mode: migrated.match(/approval_mode = "([^"]+)"/)?.[1],
    legacyPreserved: migrated.replace(approval, '') === legacy,
    conflict: conflict.output.items.map(item => item.outcome),
    userConfigPreserved: readFileSync(f.projectConfig, 'utf-8') === custom,
  });
});

test('同名 MCP 与 Skill 冲突均不覆盖，其余 Skill 可安装，输出不含凭据', (t) => {
  const f = fixture(t);
  const credential = 'SYNTHETIC_MCP_ENV_CREDENTIAL';
  const original = 'mcp_servers."planloom" = { command = "/usr/bin/false", env = { TOKEN = "' + credential + '" } }\n';
  f.setupToml(original);
  const dir = join(f.project, '.agents/skills');
  mkdirSync(dir, { recursive: true });
  const existing = join(dir, 'goal-planning');
  symlinkSync(f.workspace, existing);
  const observed = f.call('install', f.project, ...codexItems);
  f.snapshot({ observed, originalToml: readFileSync(f.projectConfig, 'utf-8') === original,
    existing: readlinkSync(existing), added: readlinkSync(join(dir, 'plan-tomorrow')),
    leakedCredential: JSON.stringify(observed).includes(credential) });
});

test('隔离项目的安装目标不能经符号链接落到用户配置', (t) => {
  const f = fixture(t);
  symlinkSync(f.env.CODEX_HOME, join(f.project, '.codex'));
  symlinkSync(join(f.home, '.agents'), join(f.project, '.agents'));
  const before = readFileSync(f.config);
  const directorySymlinks = f.call('install', f.project, ...codexItems);
  rmSync(join(f.project, '.codex'));
  rmSync(join(f.project, '.agents'));
  mkdirSync(join(f.project, '.codex'));
  symlinkSync(f.config, f.projectConfig);
  const fileSymlink = f.call('install', f.project, 'CODEX', 'MCP');
  const report = result => ({ exit: result.exit, items: result.output.items });
  f.snapshot({ directorySymlinks: report(directorySymlinks), fileSymlink: report(fileSymlink),
    userConfigUnchanged: before.equals(readFileSync(f.config)),
    userSkillCreated: existsSync(join(f.globalSkills, 'goal-planning')) });
});

test('隔离各客户端安装路径的问题，继续安装其他请求项', (t) => {
  const f = fixture(t);
  fakeClaudeCli(f);
  symlinkSync(f.config, join(f.project, '.mcp.json'));
  symlinkSync(join(f.home, '.agents'), join(f.project, '.claude'));
  const before = readFileSync(f.config);
  const codexOnly = f.call('install', f.project, ...codexItems);
  const mixed = f.call('install', f.project, 'CLAUDE_CODE', 'MCP', 'CODEX', 'MCP',
    'CLAUDE_CODE', 'SKILL', 'CODEX', 'SKILL');

  const other = join(f.root, '第二个项目');
  mkdirSync(other);
  writeFileSync(join(other, '.codex'), '不可用的 Codex 目录');
  symlinkSync(join(f.home, '.agents'), join(other, '.agents'));
  const claudeOnly = f.call('install', other, 'CLAUDE_CODE', 'MCP', 'CLAUDE_CODE', 'SKILL');
  const observe = result => ({ exit: result.exit, items: result.output?.items,
    states: result.output?.status?.clients.map(client => [client.mcp.state, client.skills.state]) });
  f.snapshot({ codexOnly: observe(codexOnly), mixed: observe(mixed), claudeOnly: observe(claudeOnly),
    userConfigUnchanged: before.equals(readFileSync(f.config)), userSkillsUnchanged: !existsSync(join(f.globalSkills, 'goal-planning')) });
});

test('快捷入口提示输入目录，回车使用已记录目录', (t) => {
  const f = fixture(t);
  const selected = f.project + '  ';
  mkdirSync(selected);
  const first = f.run(command, [], selected + '\n');
  const repeated = f.run(command, [], '\n');
  f.pathRecord({ node: process.execPath });
  const alternateNodeEntry = f.call('install', selected, 'CODEX', 'MCP').output.items;
  f.snapshot({ first: f.observe(first), repeated: f.observe(repeated), alternateNodeEntry });
});

test('禁用的注册保留原配置并报告重新启用方法', (t) => {
  const f = fixture(t);
  f.call('install', f.project, 'CODEX', 'MCP');
  const disabled = readFileSync(f.projectConfig, 'utf-8').replace('[mcp_servers.planloom]\n',
    '[mcp_servers.planloom]\nenabled = false\n');
  writeFileSync(f.projectConfig, disabled);
  f.snapshot({ install: f.call('install', f.project, 'CODEX', 'MCP'),
    configUnchanged: disabled === readFileSync(f.projectConfig, 'utf-8') });
});

test('报告缺失或失效的稳定入口，并保持已有注册', (t) => {
  const f = fixture(t);
  f.pathRecord({ codex: undefined });
  const missing = f.call('install', f.project, 'CODEX', 'MCP').output.items;
  f.pathRecord({ codex: join(f.bin, 'removed-codex') });
  const stale = f.call('install', f.project, 'CODEX', 'MCP').output.items;
  f.pathRecord();
  f.call('install', f.project, 'CODEX', 'MCP');
  const before = readFileSync(f.projectConfig);
  rmSync(f.mcp);
  const missingEntry = f.call('install', f.project, 'CODEX', 'MCP').output.items;
  f.snapshot({ missing, stale, missingEntry, preserved: before.equals(readFileSync(f.projectConfig)) });
});

test('发行包更替后核对 Skill 树并仅清理本次客户端已记录的废弃链接', (t) => {
  const f = fixture(t);
  const source = join(f.app, 'skills');
  const codex = join(f.project, '.agents/skills');
  const claude = join(f.project, '.claude/skills');
  const otherProject = join(f.root, 'previous');
  const legacy = join(source, 'retired');
  const userLookalike = join(source, 'user-lookalike');
  const makeSkill = (path, text) => {
    mkdirSync(join(path, 'references'), { recursive: true });
    writeFileSync(join(path, 'SKILL.md'), text);
    writeFileSync(join(path, 'references/release.md'), text + ' reference');
  };
  makeSkill(legacy, 'old managed');
  makeSkill(join(source, 'goal-planning'), 'old');
  f.pathRecord({ claude: '/usr/bin/true' });
  mkdirSync(otherProject);
  f.call('install', otherProject, 'CODEX', 'SKILL');
  const first = f.call('install', f.project, 'CODEX', 'SKILL', 'CLAUDE_CODE', 'SKILL');
  makeSkill(userLookalike, 'user-provided');
  symlinkSync(userLookalike, join(codex, 'user-lookalike'));
  rmSync(legacy, { recursive: true });
  rmSync(userLookalike, { recursive: true });
  makeSkill(join(source, 'goal-planning'), 'new');
  makeSkill(join(source, 'new-skill'), 'newly shipped');
  const reinstalled = f.call('install', f.project, 'CODEX', 'SKILL');
  const repeated = f.call('install', f.project, 'CODEX', 'SKILL');
  const observeClient = output => output.output.status.clients.map(client => client.skills);
  const retired = path => lstatSync(join(path, 'retired'), { throwIfNoEntry: false })?.isSymbolicLink() ?? false;
  f.snapshot({
    first: observeClient(first),
    reinstalled: [reinstalled.output.items, observeClient(reinstalled)],
    repeated: repeated.output.items,
    files: ['goal-planning/SKILL.md', 'goal-planning/references/release.md', 'new-skill/references/release.md']
      .map(path => [path, existsSync(join(codex, path)) ? readFileSync(join(codex, path), 'utf-8') : null]),
    retiredLinks: { codex: retired(codex), claude: retired(claude), oldProject: retired(join(otherProject, '.agents/skills')) },
    userLookalikeIntact: readlinkSync(join(codex, 'user-lookalike')) === userLookalike,
  });
});

test('仅修复本应用已写入的 Codex MCP 旧 Node 入口并保留 TOML 其他字节', (t) => {
  const f = fixture(t);
  const prefix = '# fixture中\r\n"mcp_servers" = { other = { command = "/usr/bin/false" }';
  const suffix = ' } # unrelated config\r\nmodel = "fixture"\r\n';
  f.setupToml(prefix + suffix);
  f.call('install', f.project, 'CODEX', 'MCP');
  const prior = readFileSync(f.projectConfig, 'utf-8');
  const replacement = '/usr/bin/true';
  f.pathRecord({ node: replacement });
  const stale = f.call('status').output.clients[0].mcp;
  const repair = f.call('install', f.project, 'CODEX', 'MCP');
  const repaired = readFileSync(f.projectConfig, 'utf-8');
  const userModified = repaired.replace('planloom = { command', 'planloom = { enabled = true, command');
  writeFileSync(f.projectConfig, userModified);
  f.pathRecord({ node: '/usr/bin/false' });
  const conflict = f.call('install', f.project, 'CODEX', 'MCP');
  f.snapshot({ stale, repair: repair.output.items,
    onlyCommandChanged: repaired === prior.replace(JSON.stringify(join(f.bin, 'node')), JSON.stringify(replacement)),
    conflict: conflict.output.items, userModifiedPreserved: userModified === readFileSync(f.projectConfig, 'utf-8'),
  });
});

test('Codex MCP 更新在配置写入前后中断时都能重试', (t) => {
  const f = fixture(t);
  const original = '# preserved\nmodel = "fixture"\n';
  f.setupToml(original);
  f.call('install', f.project, 'CODEX', 'MCP');
  f.pathRecord({ node: '/usr/bin/true' });
  function interrupt(afterRename) {
    const hook = `import fs from 'node:fs';
      import { syncBuiltinESMExports } from 'node:module';
      const rename = fs.renameSync;
      fs.renameSync = (source, target) => {
        if (target !== ${JSON.stringify(f.projectConfig)}) return rename(source, target);
        if (${afterRename}) rename(source, target);
        throw new Error('interrupted config write');
      };
      syncBuiltinESMExports();`;
    f.env.NODE_OPTIONS = '--import=data:text/javascript,' + encodeURIComponent(hook);
    try {
      f.call('install', f.project, 'CODEX', 'MCP');
    } finally {
      delete f.env.NODE_OPTIONS;
    }
    return f.call('status').output.clients[0].mcp.state;
  }
  const interruptedBefore = interrupt(false);
  const interruptedAfter = interrupt(true);
  f.pathRecord({ node: '/usr/bin/false' });
  const staleAfter = f.call('status').output.clients[0].mcp.state;
  const retry = f.call('install', f.project, 'CODEX', 'MCP');
  expect({ interruptedBefore, interruptedAfter, staleAfter, retry: retry.output.items,
    prefixPreserved: readFileSync(f.projectConfig, 'utf-8').startsWith(original) }).toMatchInlineSnapshot(`
    {
      "interruptedAfter": "WRITTEN_UNTRUSTED",
      "interruptedBefore": "PARTIAL",
      "prefixPreserved": true,
      "retry": [
        {
          "client": "CODEX",
          "kind": "MCP",
          "outcome": "INSTALLED",
        },
      ],
      "staleAfter": "PARTIAL",
    }
  `);
});

test('正式发行包摘要无法核对时不回报安装成功', (t) => {
  const f = fixture(t);
  const reference = join(f.app, 'skills/goal-planning/references');
  mkdirSync(reference);
  writeFileSync(join(reference, 'release.md'), 'release reference');
  writeFileSync(join(f.app, 'local/dist/integration-release.json'), JSON.stringify(integrationRelease(f.app)));
  f.call('install', f.project, ...codexItems);
  rmSync(join(reference, 'release.md'));
  writeFileSync(f.mcp, '// changed');
  const observed = f.call('install', f.project, ...codexItems);
  f.snapshot({ items: observed.output.items, skills: observed.output.status.clients[0].skills.state,
    mcp: observed.output.status.clients[0].mcp,
    configRetained: existsSync(f.projectConfig),
  });
});

test('链接的字面目标与实际 Skill 目录不同时读回内容', (t) => {
  const f = fixture(t);
  const installed = join(f.project, '.agents/skills');
  const packaged = join(f.app, 'skills');
  const renamed = join(f.root, 'other/skills');
  mkdirSync(installed, { recursive: true });
  mkdirSync(join(renamed, 'child'), { recursive: true });
  mkdirSync(join(renamed, 'goal-planning'));
  writeFileSync(join(renamed, 'goal-planning/SKILL.md'), '# Unrelated');
  symlinkSync(join(renamed, 'child'), join(packaged, 'alias'));
  symlinkSync(packaged + '/alias/../goal-planning', join(installed, 'goal-planning'));
  symlinkSync(join(packaged, 'plan-tomorrow'), join(installed, 'plan-tomorrow'));
  const observe = () => f.call('status', f.project).output.clients[0].skills.state;
  const before = observe();
  rmSync(join(installed, 'goal-planning'));
  symlinkSync(join(packaged, 'goal-planning'), join(installed, 'goal-planning'));
  expect({ before, after: observe() }).toMatchInlineSnapshot(`
    {
      "after": "INSTALLED",
      "before": "UNKNOWN",
    }
  `);
});

test('先检查安装项与目录，在确认前不写入项目', (t) => {
  const f = fixture(t);
  const invalid = [['CODEX', 'MCP', '--config', 'unexpected'], ['OTHER', 'MCP'],
    ['CODEX', 'SHELL'], ['CODEX', 'SKILL', 'CODEX', 'SKILL'], ['CODEX'], []]
    .map(items => f.call('install', f.project, ...items));
  f.snapshot({ invalid, projectConfigCreated: existsSync(f.projectConfig), recorded: f.call('recorded-directory') });
});

test('两个应用把目录别名解析到同一项目，安装由共用锁串行化', { timeout: 15000 }, async (t) => {
  const first = fixture(t);
  const second = fixture(t);
  const signal = join(first.root, 'entered');
  const release = join(first.root, 'release');
  const cli = join(first.bin, 'claude');
  writeFileSync(cli, `#!/usr/bin/env node
const fs = require('node:fs')
fs.writeFileSync(${JSON.stringify(signal)}, '')
const timer = setInterval(() => {
  if (!fs.existsSync(${JSON.stringify(release)})) return
  clearInterval(timer)
  const args = process.argv.slice(2)
  const at = args.indexOf('--')
  fs.writeFileSync('.mcp.json', JSON.stringify({mcpServers:{planloom:{type:'stdio',command:args[at+1],args:args.slice(at+2),env:{PLANLOOM_HOME:${JSON.stringify(first.app)}}}}}))
}, 10)
`, { mode: 0o700 });
  first.pathRecord({ claude: cli });
  const child = spawn(process.execPath, [first.installer, 'install', first.project, 'CLAUDE_CODE', 'MCP'],
    { cwd: first.root, env: first.env });
  const closed = once(child, 'close');
  let stdout = '';
  child.stdout.setEncoding('utf-8').on('data', chunk => { stdout += chunk; });
  const alias = join(second.root, 'project alias');
  symlinkSync(first.project, alias);
  try {
    const deadline = Date.now() + 4000;
    while (!existsSync(signal)) {
      if (child.exitCode !== null || Date.now() >= deadline) throw new Error('未调用项目级 Claude Code CLI');
      await delay(10);
    }
    const busy = second.call('install', alias, 'CODEX', 'MCP');
    writeFileSync(release, '');
    const [exit] = await closed;
    const response = JSON.parse(stdout);
    first.snapshot({ first: [exit, response.items, response.status.clients[1].compatibility],
      busy, retry: second.call('install', alias, 'CODEX', 'MCP').output.items });
  } finally {
    writeFileSync(release, '');
    await closed;
  }
});

function fakeClaudeCli(f) {
  const cli = join(f.bin, 'claude');
  writeFileSync(cli, `#!/usr/bin/env node
const fs = require('node:fs')
const args = process.argv.slice(2)
const command = args.indexOf('--')
const environment = args[args.indexOf('--env') + 1].split('=')
if (args.slice(0, 7).join(' ') !== 'mcp add --scope project --transport stdio planloom') process.exit(3)
const servers = fs.existsSync('.mcp.json') ? JSON.parse(fs.readFileSync('.mcp.json', 'utf8')).mcpServers : {}
fs.writeFileSync('.mcp.json', JSON.stringify({mcpServers:{...servers,planloom:{
  type:'stdio',command:args[command+1],args:args.slice(command+2),env:{[environment.shift()]:environment.join('=')},
}}}))
`, { mode: 0o700 });
  f.pathRecord({ claude: cli });
  return cli;
}

test('Claude Code 仅写入项目级 Planloom 注册，保留其他 JSON 内容并可重复执行', (t) => {
  const f = fixture(t);
  fakeClaudeCli(f);
  const projectConfig = join(f.project, '.mcp.json');
  const userConfig = join(f.env.CLAUDE_CONFIG_DIR, '.claude.json');
  mkdirSync(f.env.CLAUDE_CONFIG_DIR);
  writeFileSync(userConfig, '{"mcpServers":{"planloom":{"type":"http","url":"https://example.test/"}}}\n');
  const prefix = '{ "mcpServers": {"其他":{"type":"stdio","command":"true"}';
  const suffix = '}, "extension": {"integer":9007199254740993}}\r\n';
  writeFileSync(projectConfig, prefix + suffix, { mode: 0o600 });
  chmodSync(projectConfig, 0o640);
  const first = f.call('install', f.project, 'CLAUDE_CODE', 'MCP');
  const installed = readFileSync(projectConfig, 'utf-8');
  const repeated = f.call('install', f.project, 'CLAUDE_CODE', 'MCP');
  const registration = JSON.parse(installed).mcpServers.planloom;
  expect({
    first: first.output.items,
    readBack: first.output.status.clients.map(client => client.mcp.state),
    repeated: repeated.output.items,
    unchangedOnRepeat: readFileSync(projectConfig, 'utf-8') === installed,
    untouchedPrefix: installed.startsWith(prefix),
    untouchedSuffix: installed.endsWith(suffix),
    fileMode: (lstatSync(projectConfig).mode & 0o777).toString(8),
    userConfig: readFileSync(userConfig, 'utf-8').trim(),
    registration: JSON.stringify(registration).replaceAll(f.root, '<sandbox>'),
  }).toMatchInlineSnapshot(`
    {
      "fileMode": "640",
      "first": [
        {
          "client": "CLAUDE_CODE",
          "kind": "MCP",
          "outcome": "INSTALLED",
        },
      ],
      "readBack": [
        "NOT_INSTALLED",
        "INSTALLED",
      ],
      "registration": "{\"type\":\"stdio\",\"command\":\"<sandbox>/bin/node\",\"args\":[\"<sandbox>/app/local/dist/planloom-mcp.js\"],\"env\":{\"PLANLOOM_HOME\":\"<sandbox>/app\"}}",
      "repeated": [
        {
          "client": "CLAUDE_CODE",
          "kind": "MCP",
          "outcome": "ALREADY_INSTALLED",
        },
      ],
      "unchangedOnRepeat": true,
      "untouchedPrefix": true,
      "untouchedSuffix": true,
      "userConfig": "{\"mcpServers\":{\"planloom\":{\"type\":\"http\",\"url\":\"https://example.test/\"}}}",
    }
  `);
});

test('替换项目注册文件保留既有权限，与安装进程的 umask 无关', { timeout: 30000 }, (t) => {
  const f = fixture(t);
  fakeClaudeCli(f);
  const counterexamples = [];
  let cases = 0;
  for (const client of ['CODEX', 'CLAUDE_CODE']) {
    for (const mode of [0o600, 0o640, 0o664, 0o750]) {
      for (const mask of ['002', '027', '077']) {
        const project = join(f.root, `project-${cases++}`);
        mkdirSync(join(project, '.codex'), { recursive: true });
        const config = client === 'CODEX' ? join(project, '.codex/config.toml') : join(project, '.mcp.json');
        writeFileSync(config, client === 'CODEX' ? '# 既有配置\n' : '{}\n');
        chmodSync(config, mode);
        const run = f.run('/bin/sh', ['-c', 'umask "$1" && shift && exec "$@"', 'install', mask,
          process.execPath, f.installer, 'install', project, client, 'MCP']);
        const item = f.observe(run).output?.items?.[0];
        const actual = lstatSync(config).mode & 0o777;
        if (run.status !== 0 || item?.outcome !== 'INSTALLED' || actual !== mode) {
          counterexamples.push({ client, mask, mode: mode.toString(8), actual: actual.toString(8),
            status: run.status, outcome: item?.outcome });
        }
      }
    }
  }
  expect({ cases, counterexamples }).toMatchInlineSnapshot(`
    {
      "cases": 24,
      "counterexamples": [],
    }
  `);
});

test('Claude Code 修复先前写入的 MCP 入口，保留同名自定义注册', (t) => {
  const f = fixture(t);
  const claude = fakeClaudeCli(f);
  const config = join(f.project, '.mcp.json');
  f.call('install', f.project, 'CLAUDE_CODE', 'MCP');
  const nextNode = join(f.bin, 'new-node');
  symlinkSync('/usr/bin/true', nextNode);
  f.pathRecord({ node: nextNode, claude });
  const repair = f.call('install', f.project, 'CLAUDE_CODE', 'MCP');
  const after = JSON.parse(readFileSync(config, 'utf-8'));
  const sameName = { ...after.mcpServers.planloom, env: { PLANLOOM_HOME: f.app, ADDON: 'SYNTHETIC_CONFIG_VALUE' } };
  const modified = JSON.stringify({ mcpServers: { planloom: sameName, other: { command: 'true' } } });
  writeFileSync(config, modified);
  const conflict = f.call('install', f.project, 'CLAUDE_CODE', 'MCP');
  expect(JSON.parse(JSON.stringify({
    repair: repair.output.items,
    effectiveCommand: after.mcpServers.planloom.command,
    conflict: conflict.output.items,
    preserved: readFileSync(config, 'utf-8') === modified,
    exposedEnvironment: JSON.stringify(conflict).includes('SYNTHETIC_CONFIG_VALUE'),
  }).replaceAll(f.root, '<sandbox>'))).toMatchInlineSnapshot(`
    {
      "conflict": [
        {
          "client": "CLAUDE_CODE",
          "conflict": {
            "existingTarget": "<sandbox>/bin/new-node",
            "name": "planloom",
          },
          "kind": "MCP",
          "outcome": "CONFLICT",
        },
      ],
      "effectiveCommand": "<sandbox>/bin/new-node",
      "exposedEnvironment": false,
      "preserved": true,
      "repair": [
        {
          "client": "CLAUDE_CODE",
          "kind": "MCP",
          "outcome": "INSTALLED",
        },
      ],
    }
  `);
});

test('Claude Code 保留项目内自有同名 Skill、第三方注册及已更换项目', (t) => {
  const f = fixture(t);
  fakeClaudeCli(f);
  const earlier = join(f.root, 'earlier-project');
  mkdirSync(earlier);
  f.call('install', earlier, 'CLAUDE_CODE', 'MCP', 'CLAUDE_CODE', 'SKILL');
  const earlierConfig = join(earlier, '.mcp.json');
  const originalEarlierConfig = readFileSync(earlierConfig, 'utf-8');
  const directory = join(f.project, '.claude/skills');
  const existingSkill = join(directory, 'goal-planning');
  mkdirSync(existingSkill, { recursive: true });
  writeFileSync(join(existingSkill, 'SKILL.md'), 'third-party content');
  const config = join(f.project, '.mcp.json');
  const original = '{"mcpServers":{"planloom":{"type":"http","url":"https://example.test/"}}}\n';
  writeFileSync(config, original);
  const response = f.call('install', f.project, 'CLAUDE_CODE', 'MCP', 'CLAUDE_CODE', 'SKILL').output;
  expect(JSON.parse(JSON.stringify({
    items: response.items,
    conflictStatus: response.status.clients[1].skills.state,
    thirdPartyMcpPreserved: readFileSync(config, 'utf-8') === original,
    thirdPartySkill: readFileSync(join(existingSkill, 'SKILL.md'), 'utf-8'),
    otherSkill: readlinkSync(join(directory, 'plan-tomorrow')),
    earlierConfigPreserved: readFileSync(earlierConfig, 'utf-8') === originalEarlierConfig,
    earlierSkill: readlinkSync(join(earlier, '.claude/skills/goal-planning')),
  }).replaceAll(f.root, '<sandbox>'))).toMatchInlineSnapshot(`
    {
      "conflictStatus": "CONFLICT",
      "earlierConfigPreserved": true,
      "earlierSkill": "<sandbox>/app/skills/goal-planning",
      "items": [
        {
          "client": "CLAUDE_CODE",
          "conflict": {
            "existingTarget": "当前指向无法安全识别",
            "name": "planloom",
          },
          "kind": "MCP",
          "outcome": "CONFLICT",
        },
        {
          "client": "CLAUDE_CODE",
          "conflict": {
            "existingTarget": "<sandbox>/项目 ; $ ' & [ ]/.claude/skills/goal-planning",
            "name": "goal-planning",
          },
          "kind": "SKILL",
          "outcome": "CONFLICT",
        },
      ],
      "otherSkill": "<sandbox>/app/skills/plan-tomorrow",
      "thirdPartyMcpPreserved": true,
      "thirdPartySkill": "third-party content",
    }
  `);
});

test('发行标记无法核实及 Skill 回执写入失败分别返回对应的安装结果', (t) => {
  const f = fixture(t);
  const marker = join(f.app, 'local/dist/integration-release.js');
  symlinkSync(marker, marker);
  const failedVerification = f.call('install', f.project, 'CODEX', 'SKILL').output.items;
  rmSync(marker);

  const loader = join(f.root, 'receipt-write-fault.cjs');
  writeFileSync(loader, `
    const fs = require('node:fs');
    const makeTemp = fs.mkdtempSync;
    fs.mkdtempSync = (path, ...args) => {
      if (path.includes('/integration-receipts/')) throw new Error('模拟回执目录写入故障');
      return makeTemp(path, ...args);
    };
    require('node:module').syncBuiltinESMExports();
  `);
  const failedReceipt = f.observe(f.run(process.execPath,
    ['--require', loader, f.installer, 'install', f.project, 'CODEX', 'SKILL'])).output.items;
  expect({ failedVerification, failedReceipt,
    links: skillNames.map(name => existsSync(join(f.project, '.agents/skills', name))),
  }).toMatchInlineSnapshot(`
    {
      "failedReceipt": [
        {
          "client": "CODEX",
          "failure": {
            "code": "EXECUTION_FAILED",
            "detail": "Skill 链接可能已更新，但安装回执未能保存。",
          },
          "kind": "SKILL",
          "outcome": "FAILED",
        },
      ],
      "failedVerification": [
        {
          "client": "CODEX",
          "failure": {
            "code": "VERIFICATION_FAILED",
            "detail": "无法核对发行包或已安装的 Skill 文件。",
          },
          "kind": "SKILL",
          "outcome": "FAILED",
        },
      ],
      "links": [
        true,
        true,
      ],
    }
  `);
});

test('Claude Code 暂存命令成功但未生成注册时报告执行失败', (t) => {
  const f = fixture(t);
  f.pathRecord({ claude: '/usr/bin/true' });
  const result = f.call('install', f.project, 'CLAUDE_CODE', 'MCP');
  expect({
    receipt: result.output.items.map(item => [item.outcome, item.failure?.code]),
    projectFile: existsSync(join(f.project, '.mcp.json')),
  }).toMatchInlineSnapshot(`
    {
      "projectFile": false,
      "receipt": [
        [
          "FAILED",
          "EXECUTION_FAILED",
        ],
      ],
    }
  `);
});
