import { deletionNeedsPreview, useDeletionDialog } from '../../../hooks/useDeletionDialog';
import { useRef, useState } from 'react';
import { X } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { Feedback } from '../../../components/common/Feedback';
import { TransportError } from '../../../lib/http';
import { getWorkspaceAdmission } from '../../../app/workspace-admission';
import { getDayPlan } from '../../dayplan/api/dayplan';
import { residueLabel } from '../../goal/components/deletion-copy';
import { deleteUnplannedActivity, previewUnplannedActivityDeletion, readExecutionDeletion } from '../api/execution';
import type { UnplannedActivityDeletionPreviewVO, UnplannedActivityVO } from '../types/execution';
import './UnplannedActivityDeletion.css';

const blockers: Record<UnplannedActivityDeletionPreviewVO['blockedReasons'][number], string> = {
  NOT_VOIDED: '未作废：只能永久删除已作废的计划外活动',
  CARRIES_REVIEW_PASS: '请先撤销有效的复习达标。',
  TIMER_RUNNING: '请先结束正在运行的计时。',
};

export function UnplannedActivityDeletion({ activity, disabled, onDeleted, restoreFocus, refresh }: {
  activity: UnplannedActivityVO;
  disabled: boolean;
  onDeleted: (name: string) => void;
  restoreFocus?: () => void;
  refresh: () => Promise<unknown>;
}) {
  const { unplannedActivityId: id, businessDate } = activity;
  const previewWorkspace = useRef<string>(undefined);
  const cancel = useRef<HTMLButtonElement>(null);
  const removed = useRef(false);
  const [open, setOpen] = useState(false);
  const [outdated, setOutdated] = useState(false);
  const [readBack, setReadBack] = useState(false);
  const [readError, setReadError] = useState('');
  const [error, setError] = useState<unknown>();
  const { abortPreview, prepare, preparing, preview, send, sending, sent, setPreparing } =
    useDeletionDialog(async signal => {
      const workspace = getWorkspaceAdmission().workspace?.path;
      const current = await readCurrent(signal);
      const { data } = await previewUnplannedActivityDeletion(id, signal);
      if (!workspace || getWorkspaceAdmission().workspace?.path !== workspace) throw new Error('规划空间已切换，请重新预览。');
      previewWorkspace.current = workspace;
      if (!current) throw new Error('找不到计划外活动');
      return { result: data.data, activity: current };
    }, {
      beforePreview: () => setError(undefined),
      previewFailed: setError,
    });
  const target = preview?.activity ?? activity;
  const blocked = preview?.result.deletable === false;
  const uncertain = preview && error instanceof TransportError && error.uncertain;

  async function readCurrent(signal?: AbortSignal) {
    const day = (await getDayPlan(businessDate, signal)).data.data;
    return day.unplannedActivities.find(row => row.unplannedActivityId === id);
  }

  function toggle(next: boolean) {
    if (sent.current || removed.current) return;
    setOpen(next);
    if (next) {
      setOutdated(false);
      setReadBack(false);
      void prepare();
    } else {
      abortPreview();
    }
  }

  async function confirm() {
    if (!preview?.result.deletable || disabled || sent.current || uncertain) return;
    if (!previewWorkspace.current || getWorkspaceAdmission().workspace?.path !== previewWorkspace.current) return;
    const { previewBasis } = preview.result;
    const { version } = preview.activity;
    await send(async () => {
      setError(undefined);
      setReadBack(false);
      try {
        await deleteUnplannedActivity(id, version, previewBasis);
        finish();
      } catch (failure) {
        if (deletionNeedsPreview(failure, ['VERSION_CONFLICT', 'PREVIEW_OUTDATED', 'ACTIVITY_HAS_REVIEW_PASS', 'RECORD_NOT_VOIDED'])) {
              setOutdated(true);
          await prepare();
        } else {
          setError(failure);
          if (failure instanceof TransportError && failure.uncertain) await readAfterUncertain();
        }
      }
    });
  }

  function finish() {
    removed.current = true;
    setOpen(false);
    onDeleted(target.name);
    void refresh();
  }

  async function readAfterUncertain() {
    setPreparing(true);
    setReadError('');
    try {
      if (!previewWorkspace.current || getWorkspaceAdmission().workspace?.path !== previewWorkspace.current) {
        throw new Error('请回到原规划空间核实删除事实。');
      }
      const record = await readExecutionDeletion(businessDate, 'UNPLANNED_ACTIVITY', id);
      if (getWorkspaceAdmission().workspace?.path !== previewWorkspace.current) throw new Error('规划空间已切换。');
      if (record) finish();
      else setReadBack(true);
    } catch (failure) {
      setReadBack(false);
      setReadError(failure instanceof Error ? failure.message : '暂时无法核实删除结果。');
    } finally {
      setPreparing(false);
    }
  }

  return <Dialog open={open} onOpenChange={toggle}>
    <DialogTrigger asChild><button type="button" className="day-link day-detail-action" disabled={disabled || removed.current}>
      永久删除
    </button></DialogTrigger>
    <DialogContent className="activity-deletion-dialog" data-blocked={blocked || undefined} showCloseButton={false}
      onOpenAutoFocus={event => { event.preventDefault(); cancel.current?.focus(); }}
      onCloseAutoFocus={event => {
        if (removed.current) {
          event.preventDefault();
          if (document.activeElement === document.body) restoreFocus?.();
        } else if (blocked) {
          void refresh();
        }
      }}>
      <DialogClose className="activity-deletion-close" aria-label="关闭" disabled={sending}><X size={14} aria-hidden /></DialogClose>
      <header className="activity-deletion-heading">
        <DialogTitle>{blocked ? '不能永久删除' : '永久删除'}计划外活动「{target.name}」{blocked ? '' : '？'}</DialogTitle>
        <DialogDescription>{blocked
          ? preview.result.blockedReasons.length === 1 && preview.result.blockedReasons.includes('NOT_VOIDED')
            ? '预览时该活动已不是作废状态，可能已在其他窗口恢复。'
            : '该活动当前无法永久删除。'
          : preview ? '该活动已作废，没有有效的复习达标，可以永久删除。' : '正在预览活动及其关联数据。'}</DialogDescription>
      </header>
      {outdated && <p role="alert" className="day-alert">预览已过期，请核对更新后的结果。</p>}
      {preparing && <p role="status">正在读取最新数据…</p>}
      {error != null && <Feedback error={error} />}
      {uncertain && readError && <p role="status">{readError}</p>}
      {uncertain && readBack && <p role="status">未读到该活动的删除记录。原请求结果待核实，继续删除须重新预览并确认。</p>}
      {preview && (blocked
        ? <section className="activity-deletion-group">
          <h3>原因</h3>
          <ul>{preview.result.blockedReasons.map(reason => <li key={reason}>{blockers[reason]}</li>)}</ul>
        </section>
        : <DeletionImpact preview={preview.result} name={target.name} />)}
      <footer className="activity-deletion-actions">
        {preview?.result.deletable && <small className="muted">永久删除不能撤销。只保留不含被删内容的操作记录。</small>}
        {blocked && <small className="muted">关闭后重新读取该活动</small>}
        <DialogClose asChild><Button ref={cancel} type="button" variant={blocked ? 'default' : 'outline'} disabled={sending}>
          {blocked ? '知道了' : '取消'}
        </Button></DialogClose>
        {!preview && error != null && <Button type="button" disabled={disabled} onClick={() => void prepare()}>重新预览</Button>}
        {uncertain && !readBack && <Button type="button" variant="outline" disabled={disabled || preparing}
          onClick={() => void readAfterUncertain()}>读取最新结果</Button>}
        {uncertain && readBack && <Button type="button" variant="outline" disabled={disabled || preparing}
          onClick={() => { setReadBack(false); void prepare(); }}>重新预览</Button>}
        {preview?.result.deletable && !uncertain && <Button type="button" variant="destructive"
          disabled={disabled || sending} onClick={() => void confirm()}>
          {sending ? '正在删除…' : '永久删除'}
        </Button>}
      </footer>
    </DialogContent>
  </Dialog>;
}

function DeletionImpact({ preview, name }: { preview: UnplannedActivityDeletionPreviewVO; name: string }) {
  const { segmentCount, dispositionCount, revokedReviewPassCount, residualTextMatches } = preview;
  return <>
    <section className="activity-deletion-group">
      <h3>将删除</h3>
      <ul>
        <li>计划外活动「{name}」及其备注</li>
        {segmentCount > 0 && <li>执行时段 {segmentCount} 段（均已作废）</li>}
        {dispositionCount > 0 && <li>处置意愿记录 {dispositionCount} 条</li>}
        {revokedReviewPassCount > 0 && <li>已撤销的复习达标 {revokedReviewPassCount} 条</li>}
      </ul>
    </section>
    <section className="activity-deletion-residue">
      <h3>{residualTextMatches.length ? '以下文字提到了该名称，删除后不会自动修改' : '未发现匹配的残留文字'}</h3>
      {residualTextMatches.map(match => <section className="activity-deletion-group" key={JSON.stringify(match)}>
        <h3 title={'记录 ' + match.entityId}>{residueLabel(match)}</h3>
        <p>「{match.snippet}」</p>
      </section>)}
      <p className="muted">按名称匹配，可能遗漏简称、旧名称或间接提及。没有匹配不代表没有残留。只读的历史在删除后仍可能显示这些文字。</p>
    </section>
  </>;
}
