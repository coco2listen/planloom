// 类型级断言（tsc --noEmit）：hook 与请求函数的返回类型是完整 Result 包装，不隐式解包。
import type { useGetDraft, useGetGoalDetail, getDraft, getGoalDetail, updateGoal, pauseGoal, archiveGoal, GetDraftQueryError } from './generated/web/endpoints';
import type { DraftVO, DraftVOResult, GoalDetailVOResult, GoalVOResult, PendingChangeVOResult, WriteOutcomeVOResult, VoidResult, UpdateGoalDTO, VersionConflictField } from './generated/web/model';
import type { ProblemError } from './lib/http';

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const assert = <T extends true>() => {};

// hook 有重载与泛型 TData，用实例化表达式取默认 TData 的返回类型
type DraftHook = ReturnType<typeof useGetDraft<Awaited<ReturnType<typeof getDraft>>>>;
type GoalHook = ReturnType<typeof useGetGoalDetail<Awaited<ReturnType<typeof getGoalDetail>>>>;
type DraftHookData = NonNullable<DraftHook['data']>;
assert<Equal<DraftHookData['data'], DraftVOResult>>();
assert<Equal<DraftHookData['status'], 200>>();
assert<Equal<DraftHookData['headers'], Headers>>();
assert<Equal<DraftVOResult['data'], DraftVO | null>>();
assert<Equal<NonNullable<GoalHook['data']>['data'], GoalDetailVOResult>>();
assert<Equal<DraftHook['error'], GetDraftQueryError | null>>();
assert<Equal<GetDraftQueryError, ProblemError>>();

type UpdateResult = Awaited<ReturnType<typeof updateGoal>>;
assert<Equal<Extract<UpdateResult, { status: 200 }>['data'], GoalVOResult>>();
assert<Equal<Extract<UpdateResult, { status: 202 }>['data'], PendingChangeVOResult>>();
assert<Equal<UpdateResult['status'], 200 | 202>>();
assert<Equal<Awaited<ReturnType<typeof pauseGoal>>['data'], WriteOutcomeVOResult>>();
assert<Equal<Awaited<ReturnType<typeof archiveGoal>>['data'], VoidResult>>();
assert<Equal<VoidResult['data'], null>>();
assert<Equal<VersionConflictField['currentValue'], unknown>>();

// PATCH 三态在 TS 侧：可清除字段接受 null，不可清除字段拒绝 null，未知字段拒绝
const clear: UpdateGoalDTO = { baseVersion: 1, description: null };
// 反向对照：断言工具本身能发现不一致
// @ts-expect-error DraftVOResult.data 不是 DraftVO（含 null）
assert<Equal<DraftVOResult["data"], DraftVO>>();
// @ts-expect-error name 不可清除
const badNull: UpdateGoalDTO = { baseVersion: 1, name: null };
// @ts-expect-error 未知字段
const badField: UpdateGoalDTO = { baseVersion: 1, status: 'PAUSED' };
export { clear, badNull, badField };
