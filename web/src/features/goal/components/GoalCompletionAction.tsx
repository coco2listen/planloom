import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { useServiceUnavailable } from '../../settings/api/health';
import { ChevronDown, CircleCheck, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { ProblemError } from '../../../lib/http';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { useGoalLifecycle } from '../api/lifecycle';
import type { GoalHeader } from '../types/goal';
import type { GoalCompletionPreview, LifecycleTarget } from '../types/lifecycle';

export function GoalCompletionAction({ goal, disabled }: { goal: GoalHeader; disabled?: boolean }) {
  if (goal.allowedActions.includes('COMPLETE')) return <CompletionDialog key="complete" goal={goal} disabled={disabled} undo={false} />;
  if (goal.allowedActions.includes('UNDO_COMPLETION')) return <CompletionDialog key="undo" goal={goal} disabled={disabled} undo />;
  return null;
}

function CompletionDialog({ goal, undo, disabled }: { goal: GoalHeader; undo: boolean; disabled?: boolean }) {
  const api = useGoalLifecycle(goal.goalId);
  const idempotency = useIdempotencyKey();
  const disconnected = useServiceUnavailable();
  const cancel = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState(goal);
  const [preview, setPreview] = useState<GoalCompletionPreview>();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState<unknown>();
  const recovery = useWriteReadBack(api.currentDetail);
  const uncertain = isUncertainWrite(error);
  const busy = loading || saving;

  function reference(header: GoalHeader): LifecycleTarget {
    return { kind: 'goal', id: header.goalId, name: header.name, version: header.version };
  }

  async function prepare(latest = false) {
    setLoading(true);
    setError(undefined);
    setPreview(undefined);
    try {
      const source = latest ? (await api.currentDetail()).goal : goal;
      const data = await api.previewCompletion(reference(source), source.version);
      setTarget(source);
      setPreview(data);
      setStale(false);
    } catch (failure) {
      if (failure instanceof ProblemError && failure.problem.code === 'VERSION_CONFLICT') {
        setStale(true);
      } else {
        setError(failure);
      }
    } finally {
      setLoading(false);
    }
  }

  async function confirm() {
    if (disconnected || recovery.required || busy || (!undo && !preview)) return;
    setSaving(true);
    setError(undefined);
    const action = undo ? 'UNDO_COMPLETION' : 'COMPLETE';
    const baseVersion = target.version;
    const previewBasis = preview?.previewBasis;
    try {
      await api.apply(reference(target), action, baseVersion,
        idempotency.headers({ action, baseVersion, previewBasis }).headers, previewBasis);
      setOpen(false);
      idempotency.clear();
    } catch (failure) {
      recovery.requireFor(failure);
      if (failure instanceof ProblemError && failure.problem.code === 'PREVIEW_OUTDATED') {
        idempotency.clear();
        setStale(true);
        setPreview(undefined);
      } else {
        setError(failure);
      }
    } finally {
      setSaving(false);
    }
  }

  function toggle(next: boolean) {
    if (!next && busy) return;
    recovery.clear();
    setOpen(next);
    if (next) {
      setTarget(goal);
      setStale(false);
      setError(undefined);
      if (!undo) void prepare();
    } else {
      setPreview(undefined);
      idempotency.clear();
    }
  }

  return <Dialog open={open} onOpenChange={toggle}>
    <DialogTrigger asChild><Button type="button" variant="outline" disabled={disabled}>{undo ? '撤销完成' : '确认目标完成'}</Button></DialogTrigger>
    <DialogContent className="goal-lifecycle-dialog goal-completion-dialog" showCloseButton={false}
      onOpenAutoFocus={event => { event.preventDefault(); cancel.current?.focus(); }}>
      <div className="goal-completion-heading">
        <div>
          <DialogTitle>{undo ? `撤销「${target.name}」的完成确认？` : `确认完成「${target.name}」？`}</DialogTitle>
          <DialogDescription>{undo ? '目标将恢复进行中，保留原有完成记录。' : '请确认已满足目标完成标准'}</DialogDescription>
        </div>
        <DialogClose className="list-plain-button" aria-label="关闭" disabled={busy}><X size={16} aria-hidden /></DialogClose>
      </div>
      {!undo && <p className="goal-completion-criteria">{target.completionCriteria || '未填写完成标准'}</p>}
      {loading && <p role="status">正在预览…</p>}
      {stale && <div className="goal-lifecycle-outdated" role="alert">预览已过期，请重新预览。</div>}
      {error !== undefined && <Feedback error={error} retry={recovery.required ? () => void recovery.read() : undefined} />}
      <Feedback error={recovery.error} />
      {preview && <CompletionImpact preview={preview} />}
      <footer className="goal-lifecycle-footer">
        {!undo && <small>确认后可以撤销</small>}
        <DialogClose asChild><Button ref={cancel} type="button" variant="outline" disabled={saving}>取消</Button></DialogClose>
        {!undo && !preview && (stale || error)
          ? <Button type="button" disabled={busy} onClick={() => void prepare(true)}>重新预览</Button>
          : <Button type="button" disabled={disconnected || recovery.required || busy || (!undo && !preview)} onClick={() => void confirm()}>
            {saving ? '正在提交…' : uncertain ? '按原请求重试' : undo ? '撤销完成' : '确认完成'}
          </Button>}
      </footer>
    </DialogContent>
  </Dialog>;
}

function CompletionImpact({ preview }: { preview: GoalCompletionPreview }) {
  const [expanded, setExpanded] = useState(false);
  const groups = [
    { label: '未达成里程碑', items: preview.openMilestones },
    { label: '进行中阶段', items: preview.activePhases },
    { label: '待办任务', items: preview.todoTasks, collapsible: preview.todoTasks.length > 3 },
  ].filter(group => group.items.length > 0);
  if (groups.length === 0) return <p className="goal-lifecycle-context">当前没有未结束的关联事项。</p>;

  return <div className="goal-lifecycle-preview">
    <div className="goal-lifecycle-summary">
      <strong>仍有以下关联事项未结束</strong>
      <div>{groups.map(group => <span key={group.label}>{group.label} {group.items.length}</span>)}</div>
    </div>
    <p className="goal-lifecycle-context">确认后，不会自动改变这些对象的状态。</p>
    <div className="goal-lifecycle-impact">
      {groups.map(({ label, items, collapsible }) => <section key={label}>
        <h3>{label} <span>{items.length}</span></h3>
        <div>
          <ul>{(collapsible && !expanded ? items.slice(0, 3) : items).map(item =>
            <li key={item.id}>{item.name ?? '已删除'}</li>)}</ul>
          {collapsible && <button type="button" className="list-plain-button goal-completion-disclosure" aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}>
            {expanded ? '收起' : `查看另外 ${items.length - 3} 个任务`} <ChevronDown size={12} aria-hidden />
          </button>}
        </div>
      </section>)}
    </div>
  </div>;
}

export function GoalCompletionBanner({ changedAt }: { changedAt: string | null }) {
  const date = changedAt && new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric' }).format(new Date(changedAt));
  return <p className="goal-completion-banner" role="status"><CircleCheck size={16} aria-hidden />
    {date ? `已于 ${date} 确认完成。` : '目标已完成。'}完成标准不能直接修改，需要先撤销完成。
  </p>;
}
