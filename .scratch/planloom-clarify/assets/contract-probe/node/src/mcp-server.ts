// MCP 协议适配探针（ticket 15 Q17）：读取返回 data；写入以 outcome 区分 APPLIED 与 PENDING_CHANGE；错误保留 Problem.code 与细节并 isError。
import { appendFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import * as z from 'zod/v4';
import { getDraft, getGoalDetail, updateGoal, pauseGoal } from './generated/mcp/endpoints';
import * as S from './generated/mcp/zod';

type ToolResult = { content: { type: 'text'; text: string }[]; structuredContent?: Record<string, unknown>; isError?: boolean };
type Envelope = { data: unknown; status: number; headers: Headers };

const LOG = process.env.PROBE_LOG ?? '/dev/null';
const auth = { Authorization: `Bearer ${process.env.PROBE_MCP_TOKEN ?? 'probe-token'}` };

function result(structured: Record<string, unknown>, isError = false): ToolResult {
  appendFileSync(LOG, JSON.stringify({ t: new Date().toISOString(), structured, isError }) + '\n');
  return { content: [{ type: 'text', text: JSON.stringify(structured) }], structuredContent: structured, ...(isError ? { isError } : {}) };
}

function problem(res: Envelope): ToolResult | undefined {
  if (!res.headers.get('content-type')?.startsWith('application/problem+json')) return undefined;
  const p = S.Problem.parse(res.data);
  return result({ code: p.code, status: p.status, detail: p.detail, problem: p }, true);
}

function read(res: Envelope, schema: z.ZodType<{ data: unknown }>): ToolResult {
  return problem(res) ?? result({ data: schema.parse(res.data).data as unknown });
}

function write(res: Envelope, applied: z.ZodType<{ data: unknown }>, pending: z.ZodType<{ data: unknown }>): ToolResult {
  const err = problem(res);
  if (err) return err;
  const note = 'Not applied yet. The user must confirm it in the Planloom web app.';
  const data = (res.status === 202 ? pending : applied).parse(res.data).data as Record<string, unknown>;
  // WriteOutcomeVO 已自带 outcome，原样透传；否则按状态码包装
  if (typeof data.outcome === 'string') return result(data.outcome === 'PENDING_CHANGE' ? { ...data, note } : data);
  return result(res.status === 202 ? { outcome: 'PENDING_CHANGE', pendingChange: data, note } : { outcome: 'APPLIED', data });
}

const writeHeaders = () => ({ headers: { ...auth, 'Idempotency-Key': randomUUID() } });

serveStdio(() => {
  const server = new McpServer({ name: 'planloom-contract-probe', version: '0.0.1' }, { capabilities: { tools: {} } });
  server.registerTool('get_draft', {
    description: 'Read the day plan draft for a business date. Returns data, which is null when no draft exists.',
    inputSchema: z.object({ businessDate: z.string() }),
  }, async ({ businessDate }) => read(await getDraft(businessDate, { headers: auth }), S.GetDraft200Response));
  server.registerTool('get_goal_detail', {
    description: 'Read the goal detail aggregate by goal id.',
    inputSchema: z.object({ goalId: z.string() }),
  }, async ({ goalId }) => read(await getGoalDetail(goalId, { headers: auth }), S.GetGoalDetail200Response));
  server.registerTool('update_goal', {
    description: 'Update goal fields. Applies directly; may be refused with a VERSION_CONFLICT problem.',
    inputSchema: z.object({ goalId: z.string(), baseVersion: z.number().int(), name: z.string().optional() }),
  }, async ({ goalId, ...body }) => write(await updateGoal(goalId, body, writeHeaders()), S.UpdateGoal200Response, S.UpdateGoal202Response));
  server.registerTool('pause_goal', {
    description: 'Pause a goal. Either applies directly (outcome APPLIED) or creates a pending change that the user must confirm on the web (outcome PENDING_CHANGE).',
    inputSchema: z.object({ goalId: z.string(), baseVersion: z.number().int() }),
  }, async ({ goalId, baseVersion }) => write(await pauseGoal(goalId, { baseVersion }, writeHeaders()), S.PauseGoal200Response, S.PauseGoal202Response));
  return server;
});
