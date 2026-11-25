import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const integrationManifest = 'local/dist/integration-release.json';

export function fileDigest(path: string) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

export function skillTree(directory: string) {
  const files: Record<string, string> = {};
  function read(directory: string, prefix: string) {
    for (const entry of readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
      const relative = prefix + entry.name;
      const path = join(directory, entry.name);
      if (entry.isDirectory()) read(path, relative + '/');
      else if (entry.isFile()) files[relative] = fileDigest(path);
      else throw new Error('INVALID_SKILL_TREE');
    }
  }
  read(directory, '');
  if (!files['SKILL.md']) throw new Error('INVALID_SKILL_TREE');
  return files;
}

export const isSkillName = (name: string) => /^[a-z0-9][a-z0-9-]{0,63}$/u.test(name);

export function releaseSkills(app: string) {
  const directory = join(app, 'skills');
  return Object.fromEntries(readdirSync(directory, { withFileTypes: true })
    .filter(entry => isSkillName(entry.name) && entry.isDirectory()
      && statSync(join(directory, entry.name, 'SKILL.md'), { throwIfNoEntry: false })?.isFile())
    .sort((a, b) => a.name.localeCompare(b.name, 'en'))
    .map(entry => [entry.name, skillTree(join(directory, entry.name))] as const));
}

export function integrationRelease(app: string) {
  const skills = releaseSkills(app);
  if (!Object.keys(skills).length) throw new Error('EMPTY_SKILL_RELEASE');
  return { skills, mcp: fileDigest(join(app, 'local/dist/planloom-mcp.js')) };
}
