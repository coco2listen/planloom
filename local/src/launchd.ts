import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

function field(output: string, key: string) {
  const prefix = '\t' + key + ' = ';
  return output.split('\n').find(line => line.startsWith(prefix))?.slice(prefix.length);
}

function number(value: string | undefined) {
  return value && /^-?\d+$/u.test(value) ? Number(value) : undefined;
}

export function inspectLaunchJob(target: string, ownedPaths: readonly string[], timeout: number) {
  const job = spawnSync('/bin/launchctl', ['print', target], { encoding: 'utf8', timeout });
  if (job.error || job.status !== 0) {
    return !job.error && job.stderr?.includes('Could not find service') ? null : undefined;
  }
  const path = field(job.stdout, 'path');
  return {
    path: path && ownedPaths.includes(path) ? path : undefined,
    state: field(job.stdout, 'state'),
    pid: number(field(job.stdout, 'pid')),
    exitCode: number(field(job.stdout, 'last exit code')),
    signal: field(job.stdout, 'last terminating signal'),
  };
}

export function readOwnedLaunchConfiguration(path: string, label: string, app: string, automatic: boolean, timeout: number) {
  const read = spawnSync('/usr/bin/plutil', ['-convert', 'json', '-o', '-', '--', path], { encoding: 'utf8', timeout });
  if (read.status !== 0) return undefined;
  const config = JSON.parse(read.stdout);
  if (config?.Label !== label || config.RunAtLoad !== automatic || config.KeepAlive !== undefined
    || config.WorkingDirectory !== app || !Array.isArray(config.ProgramArguments)
    || config.ProgramArguments.at(-1) !== join(app, 'server.jar')) return undefined;
  return { java: config.ProgramArguments[0] as unknown };
}
