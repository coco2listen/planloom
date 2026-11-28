import { Link } from '@tanstack/react-router';
import { Fragment, useRef, useState } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle, AlertDialogTrigger,
} from '../../../components/ui/alert-dialog';
import { Button } from '../../../components/ui/button';
import { Skeleton } from '../../../components/ui/skeleton';
import { ProblemError, TransportError } from '../../../lib/http';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { displayDuration } from '../../dayplan/components/DayFrame';
import { useServiceUnavailable } from '../../settings/api/health';
import { useRouteDeletion, type DeletionPreview, type DeletionTarget } from '../api/route-deletion';
import { useGoalMenuDialog, type GoalMenuDialog } from './GoalActionsMenu';
import { GoalImpactReferences, GoalImpactRow } from './GoalImpactRow';
import { deletionBlockerLabels, residueLabel } from './RouteDeletionDialog';

const labels = { goal: '目标', phase: '阶段', milestone: '里程碑' };
type GoalDeletionKind = keyof typeof labels;
type Props<Kind extends GoalDeletionKind> = {
  goalId: string;
  target: DeletionTarget & { kind: Kind };
  onDeleted: (target: { kind: Kind; name: string }) => void;
  blockedSuggestion?: string;
  menu?: GoalMenuDialog;
};

export function GoalDeletionDialog<Kind extends GoalDeletionKind>({
  goalId, target, onDeleted, blockedSuggestion, menu,
}: Props<Kind>) {
  const api = useRouteDeletion(goalId);
  const idempotency = useIdempotencyKey();
  const disconnected = useServiceUnavailable();
  const loading = useRef<AbortController>(undefined);
  const deleted = useRef<string>(undefined);
  const [open, setOpen] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [sending, setSending] = useState(false);
  const [outdated, setOutdated] = useState(false);
  const [failure, setFailure] = useState<{ stage: 'preview' | 'delete'; error: unknown }>();
  const [exists, setExists] = useState<boolean>();
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof api.preview>>>();
  const recovery = useWriteReadBack(async () => {
    if (preview) setExists(await api.targetExists(target, preview.space));
  });
  const label = labels[target.kind];
  const deletingGoal = target.kind === 'goal';
  const action = deletingGoal ? '删除' : '永久删除';
  const name = preview?.name ?? target.name;
  const object = label + '「' + name + '」';
  const blocked = preview?.result.deletable === false;
  const blockers = preview?.result.blockers ?? [];
  const hasActiveReferences = blockers.some(blocker => blocker.taskDependencies || blocker.draftTaskReferences);
  const showBlockedSuggestion = blocked && blockers.some(blocker => !blocker.taskDependencies && !blocker.draftTaskReferences);
  const error = failure?.error;
  const previewFailed = failure?.stage === 'preview';
  const uncertain = failure?.stage === 'delete' && isUncertainWrite(error);
  const missing = error instanceof ProblemError && (error.status === 404 || error.status === 410);
  const failed = failure?.stage === 'delete' && !uncertain;
  const busy = sending || recovery.reading;
  const title = outdated ? '删除范围有变动' : uncertain ? '删除结果待核实'
    : failed ? '删除未完成' : previewFailed ? '无法读取删除预览'
      : blocked ? '不能' + action + object : action + object + '？';

  async function prepare() {
    loading.current?.abort();
    const controller = new AbortController();
    loading.current = controller;
    setOutdated(false);
    setPreparing(true);
    setFailure(undefined);
    setPreview(undefined);
    try {
      const next = await api.preview(target, controller.signal);
      if (!controller.signal.aborted) setPreview(next);
    } catch (error) {
      if (!controller.signal.aborted) setFailure({ stage: 'preview', error: error instanceof TransportError
        ? new Error('未能获取删除预览。请重试预览。', { cause: error }) : error });
    } finally {
      if (!controller.signal.aborted) setPreparing(false);
    }
  }

  function toggle(next: boolean) {
    if (busy) return;
    setOpen(next);
    if (next) {
      void prepare();
    } else {
      menu?.close();
      loading.current?.abort();
      idempotency.clear();
      recovery.clear();
      setExists(undefined);
    }
  }

  async function confirm() {
    if (disconnected || !preview?.result.deletable || busy || recovery.required) return;
    const { version, result, space, name: confirmedName } = preview;
    const basis = result.previewBasis;
    setSending(true);
    try {
      await api.remove(target, version, basis, space, idempotency.headers({ version, basis }).headers);
      deleted.current = confirmedName;
      setOpen(false);
      menu?.close();
      idempotency.clear();
      onDeleted({ kind: target.kind, name: confirmedName });
    } catch (error) {
      if (error instanceof ProblemError && ['PREVIEW_OUTDATED', 'VERSION_CONFLICT', 'DELETION_BLOCKED'].includes(error.problem.code)) {
        idempotency.clear();
        setPreview(undefined);
        setOutdated(true);
        setFailure(undefined);
        recovery.clear();
      } else {
        setFailure({ stage: 'delete', error });
        setExists(undefined);
        recovery.requireFor(error);
      }
    } finally {
      setSending(false);
    }
  }

  useGoalMenuDialog(menu, () => toggle(true));

  return <AlertDialog open={open} onOpenChange={toggle}>
    {!menu && <AlertDialogTrigger asChild>
      <Button type="button" variant="ghost" size="sm" className="goal-delete-trigger" aria-label={action + object}>
        {action}
      </Button>
    </AlertDialogTrigger>}
    <AlertDialogContent className="ui-theme ui-alert goal-impact-dialog goal-route-deletion-dialog"
      overlayClassName="ui-alert-scrim" data-stale={outdated || failure !== undefined || undefined}
      onEscapeKeyDown={event => { if (busy) event.preventDefault(); }}
      onCloseAutoFocus={event => {
        if (deleted.current !== undefined) {
          event.preventDefault();
          deleted.current = undefined;
        } else if (menu) {
          event.preventDefault();
          menu.trigger.current?.focus({ preventScroll: true });
        }
      }}>
      <AlertDialogTitle className="ui-alert-title [overflow-wrap:anywhere]">{title}</AlertDialogTitle>
      <AlertDialogDescription className="sr-only">
        {deletingGoal ? '核对目标删除对当前工作、共享归属和规则的影响。'
          : blocked ? '核对阻断删除的业务记录与引用。' : '核对' + object + '及其关联数据。'}
      </AlertDialogDescription>
      <div className="flex min-h-0 min-w-0 flex-col gap-3 overflow-auto text-sm [overflow-wrap:anywhere]" aria-busy={preparing}>
        {outdated && <p role="alert">影响预览已过期。请刷新预览，核对后再次确认。</p>}
        {preparing && <div role="status" className="flex flex-col gap-2">
          <span className="sr-only">正在预览…</span>
          <Skeleton className="h-9 w-full motion-reduce:animate-none" />
          <Skeleton className="h-9 w-full motion-reduce:animate-none" />
        </div>}
        {(failed || uncertain) && <p>{object}</p>}
        <Feedback error={error} />
        <Feedback error={recovery.error} />
        {uncertain && exists !== undefined && <p role="status">{exists
          ? '当前仍可读取对象。请按原请求重试。'
          : '当前已找不到对象。请按原请求重试以核实删除结果。'}</p>}
        {preview && !failed && !uncertain &&
          <DeletionImpact preview={preview.result} kind={target.kind} targetId={target.id} object={object} />}
        {showBlockedSuggestion && blockedSuggestion && <p className="text-muted-foreground">{blockedSuggestion}</p>}
      </div>
      <footer className="flex flex-wrap items-center justify-end gap-2">
        {preview?.result.deletable && !error && <p className="me-auto text-destructive">删除后无法撤销</p>}
        <AlertDialogCancel type="button" size="sm" disabled={busy}>{blocked || missing ? '关闭' : '返回'}</AlertDialogCancel>
        {!missing && (outdated || previewFailed || hasActiveReferences) && <Button type="button" size="sm" disabled={disconnected}
          onClick={() => void prepare()}>{previewFailed ? '重试预览' : '刷新预览'}</Button>}
        {uncertain && recovery.required && <Button type="button" size="sm" disabled={disconnected || busy}
          onClick={() => void recovery.read()}>{recovery.reading ? '正在读取…' : '重新读取'}</Button>}
        {preview?.result.deletable && !missing && !recovery.required && <Button type="button" size="sm" variant="destructive"
          disabled={disconnected || busy} onClick={() => void confirm()}>
          {sending ? '正在删除…' : uncertain ? '按原请求重试' : failed ? '重试' : deletingGoal ? '确认删除' : action}
        </Button>}
      </footer>
    </AlertDialogContent>
  </AlertDialog>;
}

function DeletionImpact({ preview, kind, targetId, object }: {
  preview: DeletionPreview; kind: GoalDeletionKind; targetId: string; object: string;
}) {
  const conditions = preview.conditionCount ?? 0;
  const edges = preview.removedPrecedences ?? [];
  const shared = preview.tasksKeepingOtherGoals ?? [];
  const exclusive = preview.exclusiveTasksToDelete ?? [];
  const leaving = kind === 'goal' ? '移出当前工作' : '将删除';
  const rules = preview.rulesToDisable ?? [];
  const reducedScope = preview.rulesWithReducedScope ?? [];
  const matches = preview.residue.matches;

  return <>
    {(kind === 'goal' || preview.deletable) && <>
      <section className="flex flex-col gap-1" aria-label={leaving}>
        <h3 className="font-medium">{leaving}</h3>
        <ul role="list" className="flex flex-col gap-1">
          <li>{object}</li>
          {preview.phases?.map(phase => <li key={phase.id}>阶段「{phase.name}」</li>)}
          {preview.milestones?.map(milestone => <li key={milestone.id}>里程碑「{milestone.name}」</li>)}
          {conditions > 0 && <li>{kind === 'phase' ? '退出条件' : '成果条件'} {conditions} 条</li>}
        </ul>
        {edges.length > 0 && <GoalImpactRow label={'将删除 ' + edges.length + ' 条先后关系'}>
          <ul role="list" className="flex flex-col gap-1">
            {edges.map(({ predecessor, successor }) => <li key={predecessor.id + '-' + successor.id}>
              {predecessor.name} → {successor.name}
            </li>)}
          </ul>
          {edges.some(edge => edge.predecessor.id === targetId) && <p>相关后继阶段的前置要求将减少。</p>}
        </GoalImpactRow>}
      </section>
      {exclusive.length > 0 && <section className="flex flex-col gap-1" aria-label="专属任务及子任务">
        <h3 className="font-medium">专属任务及子任务</h3>
        <GoalImpactReferences items={exclusive} />
      </section>}
      {shared.length > 0 && <section className="flex flex-col gap-1" aria-label="保留的共享任务">
        <h3 className="font-medium">保留的共享任务</h3>
        {preview.sharedTaskAttributions ? <ul role="list" className="flex flex-col gap-1">
          {preview.sharedTaskAttributions.map(({ task, remainingGoals }) => <li key={task.id}>
            {task.name} <span className="text-muted-foreground">· 保留归属 {remainingGoals.map((goal, index) =>
              <Fragment key={goal.id}>{index > 0 && '、'}<span>{goal.name}</span></Fragment>)}</span>
          </li>)}
        </ul> : <><p className="text-muted-foreground">任务仍归属其他目标。</p><GoalImpactReferences items={shared} /></>}
      </section>}
      {rules.length > 0 && <GoalImpactRow label="将自动停用的规则" count={rules.length}>
        <GoalImpactReferences items={rules} />
      </GoalImpactRow>}
      {reducedScope.length > 0 && <GoalImpactRow label="适用范围将缩小的规则" count={reducedScope.length}>
        <GoalImpactReferences items={reducedScope} />
      </GoalImpactRow>}
      {kind === 'goal' && <p className="text-muted-foreground">保留已有的日计划、执行记录和投入，仍可按原名称查看。</p>}
    </>}
    {!preview.deletable && <section className="flex flex-col gap-2" aria-label="阻断删除">
      {preview.blockers.map(blocker => {
        const label = blocker.kind === 'DEPENDENCY_REFERENCES' && kind === 'phase'
          ? '归入本阶段的里程碑' : deletionBlockerLabels[blocker.kind];
        if (blocker.taskDependencies) {
          return <GoalImpactRow key={blocker.kind} label={label} count={blocker.count}>
            <div className="flex flex-col gap-2">
              <ul role="list" className="flex flex-col gap-1">
                {blocker.taskDependencies.map(({ task, dependentTask }) => <li key={task.id + '-' + dependentTask.id}>
                  <Link to="/tasks/$taskId" params={{ taskId: dependentTask.id }} target="_blank" rel="noopener noreferrer"
                    className="text-primary font-semibold hover:text-primary-hover">{dependentTask.name}</Link> 强制依赖「{task.name}」。
                </li>)}
              </ul>
              <p>在 Goal Planning 处理这些依赖，再刷新预览。</p>
            </div>
          </GoalImpactRow>;
        }
        if (blocker.draftTaskReferences) {
          return <GoalImpactRow key={blocker.kind} label={label} count={blocker.count}>
            <div className="flex flex-col gap-2">
              <ul role="list" className="flex flex-col gap-1">
                {blocker.draftTaskReferences.map(({ task, draftId, businessDate, planItemId }) =>
                  <li key={draftId + '-' + (planItemId ?? task.id)}>
                    <Link to="/day/$date/draft" params={{ date: businessDate }} target="_blank" rel="noopener noreferrer"
                      className="text-primary font-semibold hover:text-primary-hover">{businessDate} 草稿</Link>
                    {planItemId ? '已安排' : '列出了未安排任务'}「{task.name}」。
                    {planItemId ? '移除相关计划项或拒绝草稿。' : '更新或拒绝草稿。'}
                  </li>)}
              </ul>
              <p>处理后刷新预览。</p>
            </div>
          </GoalImpactRow>;
        }
        return <GoalImpactRow key={blocker.kind} label={label} count={blocker.count}>
          {(blocker.seconds != null || blocker.refs.length > 0 || blocker.dates.length > 0) && <>
            {blocker.seconds != null && <p>累计 {displayDuration(blocker.seconds)}</p>}
            {blocker.refs.length > 0 && <GoalImpactReferences items={blocker.refs} />}
            {blocker.dates.length > 0 && <ul role="list" className="flex flex-col gap-1">
              {blocker.dates.map(date => <li key={date}>{new Intl.DateTimeFormat('zh-CN', {
                month: 'long', day: 'numeric', timeZone: 'UTC',
              }).format(new Date(date))}</li>)}
            </ul>}
          </>}
        </GoalImpactRow>;
      })}
    </section>}
    {matches.length > 0 && <GoalImpactRow label={matches.length + ' 处可能残留的文字'}>
      <ul role="list" className="flex flex-col gap-2">
        {matches.map(match => <li key={JSON.stringify(match)}>
          <p>{residueLabel(match)}</p>
          <p>「{match.snippet}」</p>
        </li>)}
      </ul>
      <p className="mt-2 text-xs">按名称匹配，可能遗漏简称、旧名称或间接提及。即使没有匹配，也可能存在残留。只读历史中的文字可能继续显示。</p>
    </GoalImpactRow>}
  </>;
}
