import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { useServiceUnavailable } from '../../settings/api/health';
import { X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { ProblemError } from '../../../lib/http';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { useGoalLifecycle } from '../api/lifecycle';
import type { Reference } from '../types/goal';
import { useGoalMenuDialog, type GoalMenuDialog, type GoalMenuEntry } from './GoalActionsMenu';
import { lifecycleActions, type ArchiveAction, type LifecycleAction, type LifecycleImpact, type LifecycleTarget } from '../types/lifecycle';

type Props = { goalId: string; target: LifecycleTarget; allowed: readonly string[] };
const actions = ['PAUSE', 'RESUME', 'CANCEL', 'ARCHIVE', 'UNARCHIVE'] as const;

function actionVerb(action: LifecycleAction | ArchiveAction) {
  return action === 'ARCHIVE' ? '归档' : action === 'UNARCHIVE' ? '取消归档' : lifecycleActions[action];
}

export function goalLifecycleMenuEntries({ goalId, target, allowed }: Props): GoalMenuEntry[] {
  const object = target.kind === 'goal' ? '目标' : '里程碑';
  return actions.filter(action => allowed.includes(action)).map(action => ({
    id: action, label: action === 'UNARCHIVE' ? '取消归档' : actionVerb(action) + object,
    render: menu => <LifecycleActionButton goalId={goalId} target={target} action={action} menu={menu} />,
  }));
}

type Preview = { data: LifecycleImpact; version: number };

export function GoalLifecycleActions({ goalId, target, allowed }: Props) {
  const available = actions.filter(action => allowed.includes(action));
  if (available.length === 0) return null;
  return <div className="goal-lifecycle-controls">
    {available.map(action => <LifecycleActionButton key={action} goalId={goalId} target={target} action={action} />)}
  </div>;
}

function LifecycleActionButton({ goalId, target, action, menu }: Omit<Props, 'allowed'> & { action: LifecycleAction | ArchiveAction; menu?: GoalMenuDialog }) {
  const api = useGoalLifecycle(goalId);
  const idempotency = useIdempotencyKey();
  const disconnected = useServiceUnavailable();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [preview, setPreview] = useState<Preview>();
  const [outdated, setOutdated] = useState(false);
  const [error, setError] = useState<unknown>();
  const recovery = useWriteReadBack(api.currentDetail);
  const original = useRef<{ version: number; basis: string | undefined }>(undefined);
  const uncertain = isUncertainWrite(error);
  const archive = action === 'ARCHIVE' || action === 'UNARCHIVE';
  const verb = actionVerb(action);
  const object = target.kind === 'goal' ? '目标' : '里程碑';
  const name = preview && ('goal' in preview.data ? preview.data.goal.name : preview.data.milestone.name) || target.name;

  async function prepare(latest = false) {
    if (archive) return;
    setRefreshing(true);
    setError(undefined);
    setPreview(undefined);
    try {
      let version = latest ? await api.currentVersion(target) : target.version;
      let data;
      try {
        data = await api.preview(target, action, version);
      } catch (failure) {
        if (latest || !(failure instanceof ProblemError) || failure.problem.code !== 'VERSION_CONFLICT') throw failure;
        version = await api.currentVersion(target);
        data = await api.preview(target, action, version);
      }
      setPreview({ data, version });
    } catch (failure) {
      setError(failure);
    } finally {
      setRefreshing(false);
    }
  }

  async function confirm() {
    if (disconnected || recovery.required || (!archive && !preview)) return;
    setError(undefined);
    setBusy(true);
    const { version, basis } = original.current ?? { version: preview?.version ?? target.version, basis: preview?.data.previewBasis };
    try {
      await api.apply(target, action, version, idempotency.headers({ action, version, basis }).headers, basis);
      setOpen(false);
      menu?.close();
      idempotency.clear();
    } catch (failure) {
      original.current = isUncertainWrite(failure) ? { version, basis } : undefined;
      recovery.requireFor(failure);
      if (failure instanceof ProblemError && failure.problem.code === 'PREVIEW_OUTDATED') {
        idempotency.clear();
        setOutdated(true);
        await prepare(true);
      } else {
        setError(failure);
      }
    } finally {
      setBusy(false);
    }
  }

  function onToggle(next: boolean) {
    if (!next && (busy || refreshing)) return;
    setOpen(next);
    if (next) {
      original.current = undefined;
      recovery.clear();
      setOutdated(false);
      setError(undefined);
      void prepare();
    } else {
      menu?.close();
      setPreview(undefined);
      idempotency.clear();
    }
  }

  useGoalMenuDialog(menu, () => onToggle(true));
  return <Dialog open={open} onOpenChange={onToggle}>
    {!menu && <DialogTrigger asChild>
      <Button type="button" data-action={action.toLowerCase()} variant={action === 'CANCEL' ? 'destructive' : action === 'PAUSE' ? 'ghost' : 'outline'}
        aria-label={target.kind === 'milestone' ? `${verb}${object}「${target.name}」` : undefined}>
        {action === 'UNARCHIVE' ? verb : verb + object}
      </Button>
    </DialogTrigger>}
    <DialogContent className="goal-lifecycle-dialog" showCloseButton={false} onCloseAutoFocus={event => {
      if (menu) {
        event.preventDefault();
        menu.trigger.current?.focus({ preventScroll: true });
      }
    }}>
      <div className="goal-lifecycle-dialog-heading">
        <DialogTitle>{verb}{object}「{name}」？</DialogTitle>
        <DialogClose className="list-plain-button" aria-label="关闭" disabled={busy || refreshing}><X size={16} aria-hidden /></DialogClose>
      </div>
      <DialogDescription className="sr-only">{archive ? '确认目标归档状态' : '确认本次操作的影响'}</DialogDescription>
      {outdated && <div className="goal-lifecycle-outdated" role="alert">
        预览已过期。{preview ? '请核对重新生成的预览后再确认。' : '请重新预览。'}
      </div>}
      {refreshing && <p role="status">正在预览…</p>}
      {error !== undefined && <Feedback error={error} retry={recovery.required ? () => void recovery.read() : undefined} />}
      <Feedback error={recovery.error} />
      {archive && <p>{action === 'ARCHIVE' ? '归档后可通过「包含已归档」在目标列表查看。' : '取消归档后可在目标列表按状态查看。'}</p>}
      {!archive && preview && <LifecycleImpactContent data={preview.data} action={action} />}
      <footer className="goal-lifecycle-footer">
        {action === 'CANCEL' && <small>取消后不可恢复</small>}
        {action === 'PAUSE' && <small>暂停后可以恢复</small>}
        <DialogClose asChild><Button type="button" variant="outline" disabled={busy || refreshing}>{action === 'CANCEL' ? '返回' : '取消'}</Button></DialogClose>
        {!archive && error && !preview
          ? <Button type="button" disabled={refreshing} onClick={() => void prepare(true)}>重新预览</Button>
          : <Button type="button" variant={action === 'CANCEL' ? 'destructive' : 'default'}
            disabled={disconnected || recovery.required || busy || refreshing || (!archive && !preview)}
            onClick={() => void confirm()}>{uncertain ? '按原请求重试' : '确认' + verb}</Button>}
      </footer>
    </DialogContent>
  </Dialog>;
}

export function LifecycleImpactContent({ data, action }: { data: LifecycleImpact; action: LifecycleAction }) {
  const verb = lifecycleActions[action];
  const goal = 'goal' in data;
  const descriptions = goal ? {
    PAUSE: '仍可记录成果证明、确认里程碑达成。阶段切换要等恢复后确认。',
    RESUME: '目标回到进行中，关联任务按当前归属路径参与排程。',
    CANCEL: '阶段、里程碑和成果证明将变为只读。',
  } : {
    PAUSE: '只经该里程碑归属的任务暂停排程。',
    RESUME: '里程碑回到未达成，符合条件的关联任务恢复排程。',
    CANCEL: '只经该里程碑归属的任务停止参与排程。',
  };
  const groups = [
    ...(goal ? [
      { label: '进行中阶段', items: data.activePhases },
      { label: '未达成里程碑', items: data.openMilestones },
    ] : []),
    { label: '将不可排程的任务', badge: '将不可排程', items: data.tasksLosingSchedulability },
    { label: '恢复可排程的任务', badge: '恢复可排程', items: data.tasksRegainingSchedulability },
    ...(!goal ? [{ label: '退出条件引用', items: data.exitConditionsReferencing }] : []),
    { label: '待确认变更', items: data.pendingChangesToInvalidate, suffix: ' · 确认取消时转为已失效' },
  ].filter(group => group.items.length > 0);
  const shared = goal && data.sharedTasksStillSchedulableCount;
  return <div className="goal-lifecycle-preview">
    <div className="goal-lifecycle-description"><strong>{verb}后</strong><p>{descriptions[action]}</p></div>
    {groups.length > 0 && <>
      <div className="goal-lifecycle-summary">
        <strong>以下关联对象会受到影响</strong>
        <div>{groups.map(group => <span key={group.label}>{group.badge ?? group.label} {group.items.length}</span>)}</div>
      </div>
      <p className="goal-lifecycle-context muted">
        {shared ? '共享任务 ' + shared + ' 个仍可经其他目标参与排程。' : ''}
        {goal ? '阶段、里程碑与任务保留各自状态。' : '任务保留各自状态。'}
      </p>
      <div className="goal-lifecycle-impact">
        {groups.map(group => <ImpactGroup key={group.label} {...group} />)}
      </div>
    </>}
  </div>;
}

function ImpactGroup({ label, items, suffix }: { label: string; items: Reference[]; suffix?: string }) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? items : items.slice(0, 3);
  return <section>
    <h3>{label} <span>{items.length}</span></h3>
    <div>
      <ul>{visible.map(item => <li key={item.id}>{item.name ?? '已删除'}{suffix}</li>)}</ul>
      {items.length > 3 && <button type="button" className="list-plain-button goal-attribute-toggle" aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}>{expanded ? '收起' : '查看另外 ' + (items.length - 3) + ' 个任务'}</button>}
    </div>
  </section>;
}
