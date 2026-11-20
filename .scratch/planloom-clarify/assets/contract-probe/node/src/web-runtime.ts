// 运行时：对真实 Spring 探针服务调用 Orval 生成的 fetch 函数，核对 mutator 返回值与类型声明一致。
import { QueryClient } from '@tanstack/react-query';
import { getGetDraftQueryOptions, getGetGoalDetailQueryOptions, getHealth, getDraft, getGoalDetail, updateGoal, pauseGoal, archiveGoal, getNullableProbe } from './generated/web/endpoints';
import { ProblemError } from './lib/http';
import * as Z from './generated/mcp/zod';

const results: string[] = [];
let failed = 0;
function check(name: string, ok: boolean, detail: unknown) {
  if (!ok) failed++;
  results.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);
}
async function rejects(name: string, p: Promise<unknown>, status: number, code: string) {
  try {
    const r = await p;
    check(name, false, { resolved: r });
  } catch (e) {
    const ok = e instanceof ProblemError && e.status === status && e.problem.code === code && Z.Problem.safeParse(e.problem).success;
    check(name, ok, e instanceof ProblemError ? { status: e.status, problem: e.problem } : String(e));
  }
}

const health = await getHealth();
check('health envelope', health.status === 200 && health.data.code === 'SUCCESS' && health.data.data.service === 'planloom' && health.headers instanceof Headers
  && Z.GetHealth200Response.safeParse(health.data).success, health.data);

const draft = await getDraft('2026-11-18');
check('draft data null', draft.status === 200 && 'data' in draft.data && draft.data.data === null && Z.GetDraft200Response.safeParse(draft.data).success, draft.data);

const detail = await getGoalDetail('1');
check('goal detail', detail.status === 200 && Array.isArray(detail.data.data.stages) && Z.GetGoalDetail200Response.safeParse(detail.data).success, detail.data.code);

await rejects('goal 404 -> ProblemError', getGoalDetail('404'), 404, 'NOT_FOUND');

process.env.PROBE_CSRF = 'probe-csrf';
const upd = await updateGoal('1', { baseVersion: 1, description: null }, { headers: { 'Idempotency-Key': 'w1' } });
check('patch clear -> 200 GoalVOResult', upd.status === 200 && upd.data.code === 'SUCCESS' && upd.status === 200 && (upd.data.data as { description: unknown }).description === null
  && Z.UpdateGoal200Response.safeParse(upd.data).success, upd.data);

const p200 = await pauseGoal('1', { baseVersion: 1 }, { headers: { 'Idempotency-Key': 'w2' } });
check('pause 200 APPLIED', p200.status === 200 && p200.data.data.outcome === 'APPLIED' && Z.PauseGoal200Response.safeParse(p200.data).success, p200.data);
const p202 = await pauseGoal('202', { baseVersion: 1 }, { headers: { 'Idempotency-Key': 'w3' } });
check('pause 202 PENDING_CHANGE', p202.status === 202 && p202.data.code === 'PENDING_CHANGE_CREATED' && p202.data.data.outcome === 'PENDING_CHANGE'
  && Z.PauseGoal202Response.safeParse(p202.data).success, p202.data);

const arch = await archiveGoal('1', { headers: { 'Idempotency-Key': 'w4' } });
check('archive Result<Void>', arch.status === 200 && arch.data.data === null && Z.ArchiveGoal200Response.safeParse(arch.data).success, arch.data);

await rejects('patch name null -> VALIDATION_FAILED', updateGoal('1', { baseVersion: 1, name: null as unknown as string }, { headers: { 'Idempotency-Key': 'w5' } }), 400, 'VALIDATION_FAILED');
await rejects('patch 409 VERSION_CONFLICT', updateGoal('409', { baseVersion: 1, name: 'x' }, { headers: { 'Idempotency-Key': 'w6' } }), 409, 'VERSION_CONFLICT');

delete process.env.PROBE_CSRF;
await rejects('archive without CSRF', archiveGoal('1', { headers: { 'Idempotency-Key': 'w7' } }), 403, 'REQUEST_REJECTED');

const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const qDraft = await qc.fetchQuery(getGetDraftQueryOptions('2026-11-18'));
check('query options keep envelope', qDraft.status === 200 && qDraft.data.data === null && qDraft.data.code === 'SUCCESS', { status: qDraft.status, data: qDraft.data });
try {
  await qc.fetchQuery(getGetGoalDetailQueryOptions('404'));
  check('query error is ProblemError', false, 'resolved');
} catch (e) {
  check('query error is ProblemError', e instanceof ProblemError && e.problem.code === 'NOT_FOUND', String(e));
}

// 已知失败：Java 对 $ref + type 同级写法生成非空字段，null 被 NON_NULL 省略
const nul = await getNullableProbe();
check('nullable probe zod', Z.GetNullableProbe200Response.safeParse(nul.data).success, Z.GetNullableProbe200Response.safeParse(nul.data).error?.issues);

console.log(results.join('\n'));
process.exit(failed ? 1 : 0);
