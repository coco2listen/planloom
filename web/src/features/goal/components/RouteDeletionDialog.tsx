import { Ellipsis, X } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { useRef, useState } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { ProblemError } from '../../../lib/http';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { useRouteDeletion, type DeletionBlocker, type DeletionPreview, type DeletionTarget, type ResidualTextMatch } from '../api/route-deletion';

type Props = { goalId: string; target: DeletionTarget; onDeleted: (target: Pick<DeletionTarget, 'kind' | 'name'>) => void };

const blockerLabels: Record<DeletionBlocker['kind'], string> = {
  TASK_ATTRIBUTIONS: '任务归属', OUTCOME_EVIDENCE: '成果证明', PHASE_SWITCH_HISTORY: '阶段切换',
  ACHIEVEMENT_HISTORY: '验收历史', EXIT_CONDITION_REFERENCES: '退出条件引用', PENDING_CHANGES: '待确认变更',
  DEPENDENCY_REFERENCES: '归入本阶段的里程碑',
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

function residueLabel(match: ResidualTextMatch) {
  if (match.field.startsWith('payload.')) return '待确认变更 · 路线编辑输入';
  const [field, revision] = match.field.split(' · 修订 ');
  const [key, side] = field.split('.');
  const suffix = side ? (side === 'before' ? '（变更前）' : '（变更后）') : revision ? ' · 修订 ' + revision : '';
  return (residueEntities[match.entityType] ?? match.entityType) + ' · ' + (residueFields[key] ?? key) + suffix;
}

export function RouteDeletionDialog({ goalId, target, onDeleted }: Props) {
  const api = useRouteDeletion(goalId);
  const idempotency = useIdempotencyKey();
  const loading = useRef<AbortController | undefined>(undefined);
  const deleted = useRef(false);
  const openingFromMenu = useRef(false);
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<unknown>();
  const [outdated, setOutdated] = useState(false);
  const [preview, setPreview] = useState<{ result: DeletionPreview; name: string; version: number }>();
  const label = target.kind === 'phase' ? '阶段' : '里程碑';
  const name = preview?.name ?? target.name;
  const blocked = preview?.result.deletable === false;

  async function prepare() {
    loading.current?.abort();
    const controller = new AbortController();
    loading.current = controller;
    setPreparing(true);
    setError(undefined);
    setPreview(undefined);
    try {
      const next = await api.preview(target, controller.signal);
      if (!controller.signal.aborted) setPreview(next);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure);
    } finally {
      if (!controller.signal.aborted) setPreparing(false);
    }
  }

  function toggle(next: boolean) {
    if (sending) return;
    setOpen(next);
    if (next) {
      setOutdated(false);
      void prepare();
    } else {
      loading.current?.abort();
      idempotency.clear();
    }
  }

  async function confirm() {
    if (!preview?.result.deletable || sending) return;
    const { version, result } = preview;
    const basis = result.previewBasis;
    setSending(true);
    setError(undefined);
    try {
      await api.remove(target, version, basis, idempotency.headers({ version, basis }).headers);
      deleted.current = true;
      setOpen(false);
      idempotency.clear();
    } catch (failure) {
      if (failure instanceof ProblemError && ['PREVIEW_OUTDATED', 'VERSION_CONFLICT', 'DELETION_BLOCKED'].includes(failure.problem.code)) {
        setOutdated(true);
        await prepare();
      } else {
        setError(failure);
      }
    } finally {
      setSending(false);
    }
  }

  return <Dialog open={open} onOpenChange={toggle}>
    {target.kind === 'phase' ? <DialogTrigger asChild>
      <Button type="button" variant="ghost" className="goal-delete-trigger" aria-label={'永久删除阶段「' + target.name + '」'}>
        永久删除
      </Button>
    </DialogTrigger> : <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>
        <Button ref={menuTrigger} type="button" variant="ghost" size="icon-sm" aria-label={'里程碑「' + target.name + '」更多操作'}>
          <Ellipsis size={16} aria-hidden />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="panel goal-milestone-menu" align="end" sideOffset={4}
          onCloseAutoFocus={event => {
            if (openingFromMenu.current) event.preventDefault();
            openingFromMenu.current = false;
          }}>
          <DropdownMenu.Item className="goal-delete-trigger" onSelect={() => {
            openingFromMenu.current = true;
            toggle(true);
          }}>永久删除</DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>}
    <DialogContent className={'goal-deletion-dialog' + (blocked ? ' goal-deletion-blocked' : '')} showCloseButton={false}
      onOpenAutoFocus={event => {
        event.preventDefault();
        cancel.current?.focus();
      }}
      onCloseAutoFocus={event => {
        if (deleted.current) {
          event.preventDefault();
          onDeleted({ kind: target.kind, name });
          api.reload();
        } else if (menuTrigger.current) {
          event.preventDefault();
          menuTrigger.current.focus({ preventScroll: true });
        }
      }}>
      <DialogClose className="list-plain-button goal-deletion-close" aria-label="关闭" disabled={sending}>
        <X size={14} aria-hidden />
      </DialogClose>
      <div className="goal-deletion-heading">
        <DialogTitle>{blocked ? '不能永久删除' : '永久删除'}{label}「{name}」{blocked ? '' : '？'}</DialogTitle>
        <DialogDescription>
          {blocked ? '该' + label + '有以下需要保留的业务历史或引用。'
            : preview ? '该' + label + '没有成果证明、任务归属、退出条件引用、待确认变更或验收历史，可以永久删除。'
              : '查看将删除的关联数据。'}
        </DialogDescription>
      </div>
      {outdated && <p className="goal-lifecycle-outdated" role="alert">预览已过期。请核对更新后的影响再确认。</p>}
      {preparing && <p role="status">正在预览…</p>}
      {error !== undefined && <Feedback error={error} />}
      {preview && <DeletionImpact preview={preview.result} label={label} targetId={target.id} name={name} />}
      <footer className="goal-lifecycle-footer goal-deletion-footer">
        {preview?.result.deletable && <small>永久删除不能撤销；只保留不含被删内容的操作记录。</small>}
        {blocked && target.kind === 'phase' && <small>阶段不设归档；不再推进时，可以在 Goal Planning 对话中提议取消该阶段。</small>}
        <DialogClose asChild><Button ref={cancel} type="button" variant={blocked ? 'default' : 'outline'} disabled={sending}>
          {blocked ? '知道了' : '取消'}
        </Button></DialogClose>
        {!preview && error !== undefined && <Button type="button" onClick={() => void prepare()}>重新预览</Button>}
        {preview?.result.deletable && <Button type="button" variant="destructive" disabled={sending}
          onClick={() => void confirm()}>{sending ? '正在删除…' : '永久删除'}</Button>}
      </footer>
    </DialogContent>
  </Dialog>;
}

function DeletionImpact({ preview, label, targetId, name }: { preview: DeletionPreview; label: string; targetId: string; name: string }) {
  const edges = preview.removedPrecedences ?? [];
  return <div className="goal-deletion-impact">
    {preview.deletable ? <div className="goal-deletion-group">
      <h3>将删除 <span>{1 + preview.conditionCount + edges.length}</span></h3>
      <ul>
        <li>{label}「{name}」</li>
        {preview.conditionCount > 0 && <li>{label === '阶段' ? '退出条件' : '成果条件'} {preview.conditionCount} 条</li>}
        {edges.map(({ predecessor, successor }) => <li key={predecessor.id + '-' + successor.id}>
          先后关系：{predecessor.name} → {successor.name}
        </li>)}
        {edges.some(edge => edge.predecessor.id === targetId) && <li>后继阶段将少一项前置要求。</li>}
      </ul>
    </div> : preview.blockers.map(blocker => <div className="goal-deletion-group" key={blocker.kind}>
      <h3>{blockerLabels[blocker.kind]} <span>{blocker.count}</span></h3>
      <ul>
        {blocker.refs.map(ref => <li key={ref.id}>{blocker.kind === 'OUTCOME_EVIDENCE'
          ? (label === '阶段' ? '退出条件' : '成果条件') + '「' + ref.name + '」' : ref.name}</li>)}
        {blocker.dates.map(date => <li key={date}>{new Intl.DateTimeFormat('zh-CN', {
          month: 'long', day: 'numeric', timeZone: 'UTC',
        }).format(new Date(date))}</li>)}
      </ul>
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
