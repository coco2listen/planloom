import { cp, mkdir, symlink, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

type IntegrationFixture = { home: string; userHome: string; codexHome: string };

const installerEntry = process.env.PLANLOOM_TEST_INSTALLER
  ?? fileURLToPath(new URL('../../local/dist/planloom-integrations.js', import.meta.url));

export async function stageInstallerFiles(service: IntegrationFixture) {
  const dist = resolve(service.home, 'local', 'dist');
  const project = resolve(service.userHome, '项目 & 对话');
  await mkdir(dist, { recursive: true });
  await mkdir(project);
  await symlink(installerEntry, resolve(dist, 'planloom-integrations.js'));
  await symlink(resolve(dirname(installerEntry), 'planloom-mcp.js'), resolve(dist, 'planloom-mcp.js'));
  await writeFile(resolve(service.home, 'local/package.json'), '{"type":"module"}');
  await cp(new URL('../../skills', import.meta.url), resolve(service.home, 'skills'), { recursive: true });
  return project;
}

export async function stageCodex(service: IntegrationFixture) {
  const project = await stageInstallerFiles(service);
  await writeFile(resolve(service.home, 'integration-programs.json'),
    JSON.stringify({ node: process.execPath, codex: '/usr/bin/true' }));
  return {
    project,
    trust: () => writeFile(resolve(service.codexHome, 'config.toml'), `[projects.${JSON.stringify(project)}]\ntrust_level = "trusted"\n`),
  };
}

export function codexInstall(project: string) {
  return { directory: project, items: [{ client: 'CODEX', kind: 'MCP' }, { client: 'CODEX', kind: 'SKILL' }] };
}
