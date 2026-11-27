import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { isolatedRoot, IsolatedInstance, anchorTime } from '/Users/silas/workspace/planloom-site-experience-integration/local/evals/instance.ts';

const repo = '/Users/silas/workspace/planloom-site-experience-integration';
const cli = '/tmp/planloom-inspector-2.16.0/node_modules/.bin/mcp-inspector';
await isolatedRoot(async root => {
  const instance = new IsolatedInstance(root, join(root, 'server.log'));
  await instance.prepare(anchorTime);
  try {
    await instance.start('/tmp/planloom-ticket05-verified.jar');
    const run = (...args) => {
      const result = spawnSync(cli, ['--cli', '--quiet', '--format', 'json', ...args,
        '-e', `PLANLOOM_HOME=${instance.app}`, process.execPath, join(repo, 'local/dist/planloom-mcp.js')],
      { env: instance.env, cwd: instance.home, encoding: 'utf8', timeout: 25000 });
      if (result.error || result.status !== 0) throw new Error(JSON.stringify({ status: result.status,
        error: result.error?.message, stderr: result.stderr }));
      return JSON.parse(result.stdout);
    };
    const health = await instance.health();
    const advertised = run('--method', 'tools/list').result;
    const response = run('--method', 'tools/call', '--tool-name', 'get_health').result;
    const payload = response.structuredContent ?? JSON.parse(response.content[0].text);
    const report = {
      inspectorVersion: spawnSync(cli, ['--cli', '--version'], { env: instance.env, encoding: 'utf8' }).stdout.trim(),
      toolCount: advertised.tools?.length,
      advertisedHealth: advertised.tools?.map(tool => tool.name).includes('get_health'),
      callResultKeys: Object.keys(response).sort(),
      service: payload.service,
      sameJVM: payload.pid === health.pid,
      health: payload.status,
    };
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await instance.stop();
  }
});
