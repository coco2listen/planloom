// 最小 stdio MCP 探针：唯一工具 probe_local_http 请求本机 HTTP 服务。
// 协议版本从 stdio 字节流嗅探，写入 PROBE_LOG（stdout 只能放 MCP 消息）。
import { appendFileSync } from 'node:fs';
import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import * as z from 'zod/v4';

const LOG = process.env.PROBE_LOG ?? '/tmp/mcp-probe.log';
const log = (o) => appendFileSync(LOG, JSON.stringify({ t: new Date().toISOString(), pid: process.pid, ...o }) + '\n');

const sniff = (dir, chunk) => {
  for (const line of chunk.toString().split('\n')) {
    if (!line.trim()) continue;
    try {
      const m = JSON.parse(line);
      if (m.method === 'initialize') log({ dir, method: 'initialize', protocolVersion: m.params?.protocolVersion, clientInfo: m.params?.clientInfo });
      else if (m.result?.protocolVersion) log({ dir, negotiated: m.result.protocolVersion, serverInfo: m.result.serverInfo });
      else if (m.method) log({ dir, method: m.method, meta: m.params?._meta });
    } catch {}
  }
};
process.stdin.on('data', (c) => sniff('in', c));
const w = process.stdout.write.bind(process.stdout);
process.stdout.write = (c, ...a) => (sniff('out', c), w(c, ...a));

log({ event: 'start', argv: process.argv.slice(2), cwd: process.cwd() });

serveStdio(() => {
  const server = new McpServer({ name: 'planloom-probe', version: '0.0.1' }, { capabilities: { tools: {} } });
  server.registerTool(
    'probe_local_http',
    { description: 'Fetch a URL on 127.0.0.1 and return status and body.', inputSchema: z.object({ url: z.string() }) },
    async ({ url }) => {
      let text;
      try {
        const r = await fetch(url);
        text = `OK ${r.status} ${await r.text()}`;
      } catch (e) {
        text = `FAIL ${e.name}: ${e.message} cause=${e.cause?.code ?? e.cause?.message ?? ''}`;
      }
      log({ event: 'tool', url, text });
      return { content: [{ type: 'text', text }] };
    },
  );
  return server;
});
