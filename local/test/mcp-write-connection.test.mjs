import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { z } from 'zod/v4';
import { PlanloomError, requestPlanloomWrite } from '../dist/mcp/http.js';

it('MCP 只发表在原规划空间取得的写入读回证据', async () => {
  const home = await mkdtemp(join(tmpdir(), 'planloom-mcp-connection-'));
  const observed = [];
  vi.stubEnv('PLANLOOM_HOME', home);
  try {
    await writeFile(join(home, 'mcp-token'), 'test-token');
    for (const transition of ['before', 'after', 'unchanged', 'no-workspace']) {
      const requests = [];
      const server = createServer(async (incoming, outgoing) => {
        requests.push(incoming.method);
        incoming.resume();
        if (incoming.method === 'PATCH') {
          if (transition === 'before') await config('other');
          outgoing.destroy();
          return;
        }
        if (transition === 'after') await config('other');
        outgoing.writeHead(200, { 'Content-Type': 'application/json' });
        outgoing.end(JSON.stringify({ code: 'SUCCESS', message: '成功', data: { version: 1 } }));
      }).listen(0, '127.0.0.1');
      await once(server, 'listening');
      const port = server.address().port;
      function config(workspace) {
        return writeFile(join(home, 'config.json'), JSON.stringify({ port, workspace: workspace && join(home, workspace) }));
      }

      try {
        await config(transition === 'no-workspace' ? undefined : 'original');
        const responses = { 200: z.object({ version: z.int() }) };
        await requestPlanloomWrite({
          method: 'PATCH', path: '/api/example', body: { version: 0 }, responses,
        }, async read => {
          const { data } = await read({ path: '/api/example', responses });
          return { goalReached: true, fields: {}, version: data.version };
        });
        observed.push({ transition, requests, outcome: 'APPLIED' });
      } catch (error) {
        if (!(error instanceof PlanloomError)) throw error;
        observed.push({ transition, requests, outcome: error.problem.code, version: error.problem.readBack?.version ?? null });
      } finally {
        server.closeAllConnections();
        const closed = once(server, 'close');
        server.close();
        await closed;
      }
    }
  } finally {
    vi.unstubAllEnvs();
    await rm(home, { recursive: true, force: true });
  }

  expect(observed.map(({ transition, requests, outcome, version }) =>
    [transition, requests.join(' '), outcome, String(version)].join(' · ')).join('\n')).toMatchInlineSnapshot(`
    "before · PATCH · RESULT_UNVERIFIED · null
    after · PATCH GET · RESULT_UNVERIFIED · null
    unchanged · PATCH GET · RESULT_UNVERIFIED · 1
    no-workspace · PATCH GET · RESULT_UNVERIFIED · 1"
  `);
});
