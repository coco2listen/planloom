import { useGetHealth, useServiceUnavailable } from '../../../app/service-health';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { displayDuration } from '../../../lib/business-time';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { ProblemError, TransportError } from '../../../lib/http';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { useRouteDeletion, type DeletionBlocker, type DeletionPreview, type DeletionTarget, type ResidualTextMatch } from '../api/route-deletion';
import { useGetPlanningSpace } from '../../setup/api/setup';

import { useGoalMenuDialog, type GoalMenuDialog } from './GoalActionsMenu';

type Props<Kind extends DeletionTarget['kind']> = {
  menu?: GoalMenuDialog;
  goalId?: string;
  target: DeletionTarget & { kind: Kind };
  onDeleted: (target: { kind: Kind; name: string }) => void;
};

type PreparedDeletion = Awaited<ReturnType<ReturnType<typeof useRouteDeletion>['preview']>>;
type PendingDeletion = { preview: PreparedDeletion; headers: HeadersInit; error?: unknown };

export const deletionBlockerLabels: Record<DeletionBlocker['kind'], string> = {
  TASK_ATTRIBUTIONS: '任务归属', OUTCOME_EVIDENCE: '成果证明', PHASE_SWITCH_HISTORY: '阶段切换',
  ACHIEVEMENT_HISTORY: '验收历史', EXIT_CONDITION_REFERENCES: '退出条件引用', PENDING_CHANGES: '待确认变更',
  DEPENDENCY_REFERENCES: '依赖引用', EXECUTION_INVESTMENT: '执行投入', EXECUTION_RECORDS: '执行记录',
  PLAN_OR_DRAFT_REFERENCES: '计划与草稿引用', SUBTASKS: '子任务', EVIDENCE_REFERENCES: '成果证明引用',
  REVIEW_SEQUENCE: '复习序列', ATTRIBUTION_CORRECTIONS: '历史归属更正', COMPLETION_HISTORY: '完成确认历史',
  EXTERNAL_TASK_DEPENDENCIES: '外部任务的强制依赖', ACTIVE_DRAFT_REFERENCES: '待执行草稿引用',
};
const residueEntities: Record<string, string> = {
  GOAL: '目标', PHASE: '阶段', MILESTONE: '里程碑', TASK: '任务', DECISION: '决策', DRAFT: '草稿',
  DRAFT_REVISION: '草稿修订', DRAFT_REVISION_ITEM: '草稿计划项', DRAFT_REVISION_UNSCHEDULED: '草稿未安排任务',
  PLAN_VERSION_ITEM: '正式计划版本', PENDING_CHANGE: '待确认变更', RULE: '规则', PLAN_ITEM_EXECUTION: '计划项', UNPLANNED_ACTIVITY: '计划外活动',
  OUTCOME_CONDITION: '成果条件', OUTCOME_EVIDENCE: '成果证明', FIELD_REVISION: '字段修订',
};
const residueFields: Record<string, string> = {
  name: '名称', question: '问题', conclusion: '结论', description: '说明', currentLevel: '当前水平',
  expectedOutcome: '期望成果', completionCriteria: '完成标准', resourceLimits: '资源限制', executionScope: '执行范围',
  materials: '资料与出处', steps: '步骤', rejectedReason: '拒绝理由', aiSummary: 'AI 说明', aiReason: 'AI 安排理由',
  lifeTitle: '活动名称', reason: '未安排原因', aiNote: 'AI 说明', rejectReason: '拒绝理由', body: '正文',
  note: '备注', executionPosition: '执行位置', issue: '问题', content: '内容', linkUrl: '链接', localPath: '本地路径',
};

export function residueLabel(match: ResidualTextMatch) {
  if (match.field.startsWith('payload.')) return '待确认变更 · 路线编辑输入';
  const [field, revision] = match.field.split(' · 修订 ');
  const [key, side] = field.split('.');
  const suffix = side ? (side === 'before' ? '（变更前）' : '（变更后）') : revision ? ' · 修订 ' + revision : '';
  return (residueEntities[match.entityType] ?? match.entityType) + ' · ' + (residueFields[key] ?? key) + suffix;
}

export function RouteDeletionDialog<Kind extends DeletionTarget['kind']>({ goalId, target, onDeleted, menu }: Props<Kind>) {
  const api = useRouteDeletion(goalId);
  const idempotency = useIdempotencyKey();
  const disconnected = useServiceUnavailable();
  const cache = useQueryClient();
  const pid = useGetHealth(undefined, false).data?.data.data.pid;
  const workspace = useGetPlanningSpace({ pid, enabled: pid !== undefined && !disconnected });
  const space = workspace.data?.data.data.status === 'AVAILABLE' ? workspace.data.data.data.database.path : undefined;
  const pendingKey = (path?: string) => ['route-deletion-write', target.kind, path, target.id] as const;
  const { data: pending } = useQuery<PendingDeletion | null>({ queryKey: pendingKey(space), enabled: false, meta: { retainOnWorkspaceChange: true } });
  const loading = useRef<AbortController | undefined>(undefined);
  const deleted = useRef(false);
  const sent = useRef(false);
  const reopened = useRef(false);
  const cancel = useRef<HTMLButtonElement>(null);
  const action = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [sending, setSending] = useState(false);
  const [failure, setError] = useState<unknown>();
  const [outdated, setOutdated] = useState(false);
  const [exists, setExists] = useState<boolean>();
  const [freshPreview, setPreview] = useState<PreparedDeletion>();
  const preview = pending?.preview ?? freshPreview;
  const error = pending?.error ?? failure;
  const recovery = useWriteReadBack(async () => {
    if (preview) setExists(await api.targetExists(target, preview.space));
    returnSafeFocus();
  });
  const label = { phase: '阶段', milestone: '里程碑', goal: '目标', task: '任务' }[target.kind];
  const routeTarget = target.kind === 'phase' || target.kind === 'milestone';
  const name = preview?.name ?? target.name;
  const blocked = preview?.result.deletable === false;
  const uncertain = isUncertainWrite(error);
  const missing = error instanceof ProblemError && (error.status === 404 || error.status === 410);
  const writing = sending || Boolean(pending && !pending.error);
  const busy = writing || recovery.reading;
  const retryPreview = outdated || (!preview && error !== undefined && !missing);
  const readBack = uncertain && (exists === undefined || recovery.required);
  const confirmable = preview?.result.deletable && !missing && !readBack;
  const requireFor = useEffectEvent(recovery.requireFor);
  const pendingError = pending?.error;
  useEffect(() => { if (pendingError) requireFor(pendingError); }, [pendingError]);
  useEffect(() => {
    if (pending !== null || !reopened.current) return;
    reopened.current = false;
    setOpen(false);
    menu?.close();
  }, [menu, pending]);

  function returnSafeFocus() {
    if (document.activeElement === action.current) cancel.current?.focus({ preventScroll: true });
  }

  async function prepare() {
    loading.current?.abort();
    const controller = new AbortController();
    loading.current = controller;
    setPreparing(true);
    setOutdated(false);
    setError(undefined);
    setPreview(undefined);
    try {
      const next = await api.preview(target, controller.signal);
      if (!controller.signal.aborted) {
        setPreview(next);
        returnSafeFocus();
      }
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof TransportError
        ? new Error('未能获取删除预览。请重试预览。', { cause: failure }) : failure);
    } finally {
      if (!controller.signal.aborted) setPreparing(false);
    }
  }

  function toggle(next: boolean) {
    if (!next && (sent.current || busy)) return;
    setOpen(next);
    if (next) {
      reopened.current = Boolean(pending && !pending.error);
      if (!pending) void prepare();
    } else {
      menu?.close();
      loading.current?.abort();
      if (!uncertain) {
        idempotency.clear();
        recovery.clear();
        setExists(undefined);
      }
    }
  }

  async function confirm() {
    if (disconnected || !confirmable || !preview || sent.current || busy) return;
    const key = pendingKey(preview.space);
    const prior = cache.getQueryData<PendingDeletion | null>(key);
    if (prior && (!prior.error || exists === undefined || recovery.required)) return;
    const prepared = prior?.preview ?? preview;
    const { version, result: { previewBasis: basis }, space } = prepared;
    const headers = prior?.headers ?? idempotency.headers({ version, basis }).headers;
    sent.current = true;
    setSending(true);
    setError(undefined);
    setExists(undefined);
    cache.setQueryData<PendingDeletion>(key, { preview: prepared, headers });
    try {
      await api.remove(target, version, basis, space, headers);
      cache.setQueryData(key, null);
      deleted.current = true;
      setOpen(false);
      menu?.close();
      idempotency.clear();
      if (routeTarget) api.reload();
      onDeleted({ kind: target.kind, name });
    } catch (failure) {
      if (isUncertainWrite(failure)) {
        cache.setQueryData<PendingDeletion>(key, { preview: prepared, headers, error: failure });
      } else {
        cache.setQueryData(key, null);
      }
      if (failure instanceof ProblemError && ['PREVIEW_OUTDATED', 'VERSION_CONFLICT', 'DELETION_BLOCKED'].includes(failure.problem.code)) {
        idempotency.clear();
        setOutdated(true);
        setPreview(undefined);
        recovery.clear();
        returnSafeFocus();
      } else {
        setError(failure);
        recovery.requireFor(failure);
      }
    } finally {
      sent.current = false;
      setSending(false);
    }
  }

  useGoalMenuDialog(menu, () => toggle(true));
  return <Dialog open={open} onOpenChange={toggle}>
    {!menu && <DialogTrigger asChild>
      <Button type="button" variant="ghost" className="goal-delete-trigger" aria-label={'永久删除阶段「' + target.name + '」'}>
        永久删除
      </Button>
    </DialogTrigger>}
    <DialogContent className={'goal-deletion-dialog' + (blocked ? ' goal-deletion-blocked' : '')} showCloseButton={false}
      onEscapeKeyDown={event => { if (busy) event.preventDefault(); }}
      onOpenAutoFocus={event => {
        event.preventDefault();
        cancel.current?.focus();
      }}
      onCloseAutoFocus={event => {
        if (deleted.current) {
          event.preventDefault();
        } else if (menu) {
          event.preventDefault();
          menu.trigger.current?.focus({ preventScroll: true });
        }
      }}>
      <DialogClose className="list-plain-button goal-deletion-close" aria-label="关闭" aria-disabled={busy || undefined}>
        <X size={14} aria-hidden />
      </DialogClose>
      <div className="goal-deletion-heading">
        <DialogTitle>{blocked ? '不能永久删除' : '永久删除'}{label}「{name}」{blocked ? '' : '？'}</DialogTitle>
        <DialogDescription>
          {blocked ? '该' + label + '有以下需要保留的业务历史或引用。'
            : preview ? (routeTarget
                ? '该' + label + '没有成果证明、任务归属、退出条件引用、待确认变更或验收历史，可以永久删除。'
                : '请核对' + label + '及其关联数据的删除范围。')
              : '查看将删除的关联数据。'}
        </DialogDescription>
      </div>
      {outdated && <p className="goal-lifecycle-outdated" role="alert">预览已过期。请重新预览，核对更新后的影响再确认。</p>}
      {preparing && <p role="status">正在预览…</p>}
      {error !== undefined && <Feedback error={error} />}
      <Feedback error={recovery.error} />
      {uncertain && exists !== undefined && <p role="status">{exists
        ? '当前仍可读取' + label + '。请按原请求重试。'
        : '当前已找不到' + label + '。请按原请求重试以核实删除结果。'}</p>}
      {preview && !uncertain && !missing && <DeletionImpact preview={preview.result} label={label} targetId={target.id} name={name} />}
      <footer className="goal-lifecycle-footer goal-deletion-footer">
        {preview?.result.deletable && !error && <small>永久删除不能撤销；只保留不含被删内容的操作记录。</small>}
        {blocked && !routeTarget && <small>如果不再推进，可以先取消{label}，再归档。</small>}
        {blocked && target.kind === 'phase' && <small>阶段不设归档；不再推进时，可以在 Goal Planning 对话中提议取消该阶段。</small>}
        <DialogClose asChild><Button ref={cancel} type="button" variant={blocked ? 'default' : 'outline'} aria-disabled={busy || undefined}>
          {blocked || missing ? '知道了' : '取消'}
        </Button></DialogClose>
        {(preparing || retryPreview || readBack || confirmable) && <Button type="button" ref={action}
          variant={confirmable ? 'destructive' : 'default'} aria-disabled={disconnected || busy || preparing || undefined}
          onClick={() => {
            if (disconnected || busy || preparing) return;
            if (retryPreview) void prepare();
            else if (readBack) void recovery.read();
            else void confirm();
          }}>
          {preparing ? '正在预览…' : retryPreview ? '重新预览' : recovery.reading ? '正在读取…' : readBack ? '重新读取'
            : writing ? '正在删除…' : uncertain ? '按原请求重试' : error ? '重试' : '永久删除'}
        </Button>}
      </footer>
    </DialogContent>
  </Dialog>;
}

function DeletionImpact({ preview, label, targetId, name }: { preview: DeletionPreview; label: string; targetId: string; name: string }) {
  const edges = preview.removedPrecedences ?? [];
  const conditions = preview.conditionCount ?? 0;
  const phases = preview.phases ?? [];
  const milestones = preview.milestones ?? [];
  const consequences = [
    { label: '将移出的专属任务', refs: preview.exclusiveTasksToDelete ?? [] },
    { label: '仍保留其他目标归属的任务', refs: preview.tasksKeepingOtherGoals ?? [] },
    { label: '将自动停用的规则', refs: preview.rulesToDisable ?? [] },
    { label: '将解除的目标归属', refs: preview.attributionGoals ?? [] },
  ];
  return <div className="goal-deletion-impact">
    {preview.deletable ? <div className="goal-deletion-group">
      <h3>将删除 <span>{1 + conditions + phases.length + milestones.length + edges.length}</span></h3>
      <ul>
        <li>{label}「{name}」{label === '任务' && '及其完成标准和执行详情'}</li>
        {phases.map(phase => <li key={phase.id}>阶段「{phase.name}」</li>)}
        {milestones.map(milestone => <li key={milestone.id}>里程碑「{milestone.name}」</li>)}
        {conditions > 0 && <li>{label === '阶段' ? '退出条件' : '成果条件'} {conditions} 条</li>}
        {edges.map(({ predecessor, successor }) => <li key={predecessor.id + '-' + successor.id}>
          先后关系：{predecessor.name} → {successor.name}
        </li>)}
        {edges.some(edge => edge.predecessor.id === targetId) && <li>后继阶段将少一项前置要求。</li>}
      </ul>
    </div> : preview.blockers.map(blocker => <div className="goal-deletion-group" key={blocker.kind}>
      <h3>{blocker.kind === 'DEPENDENCY_REFERENCES' && label === '阶段'
        ? '归入本阶段的里程碑' : deletionBlockerLabels[blocker.kind]} <span>{blocker.count}</span></h3>
      <ul>
        {blocker.seconds != null && <li>累计 {displayDuration(blocker.seconds)}</li>}
        {blocker.refs.map(ref => <li key={ref.id}>{blocker.kind === 'OUTCOME_EVIDENCE'
          ? (label === '阶段' ? '退出条件' : '成果条件') + '「' + ref.name + '」' : ref.name}</li>)}
        {blocker.dates.map(date => <li key={date}>{new Intl.DateTimeFormat('zh-CN', {
          month: 'long', day: 'numeric', timeZone: 'UTC',
        }).format(new Date(date))}</li>)}
      </ul>
    </div>)}
    {preview.deletable && consequences.filter(item => item.refs.length > 0).map(item =>
      <div className="goal-deletion-group" key={item.label}>
        <h3>{item.label} <span>{item.refs.length}</span></h3>
        <ul>{item.refs.map(ref => <li key={ref.id}>{ref.name}</li>)}</ul>
      </div>)}
    {(preview.deletable || preview.residue.matches.length > 0) && <section className="goal-delete-residue">
      <h3>{preview.residue.matches.length > 0 ? '以下文字提到了该名称，删除后不会自动修改' : '未发现匹配的残留文字'}</h3>
      {preview.residue.matches.map(match => <div className="goal-deletion-group" key={JSON.stringify(match)}>
        <h3 title={'记录 ' + match.entityId}>{residueLabel(match)} <span>1</span></h3><p>「{match.snippet}」</p>
      </div>)}
      <p className="muted">按名称匹配，可能遗漏简称、旧名称或间接提及；没有匹配不代表没有残留。只读的历史在删除后仍可能显示这段文字。</p>
    </section>}
  </div>;
}
