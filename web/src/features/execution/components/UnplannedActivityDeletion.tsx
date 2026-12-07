import { deletionNeedsPreview, useDeletionDialog } from '../../../hooks/useDeletionDialog';
import { useRef, useState } from 'react';
import { X } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { Feedback } from '../../../components/common/Feedback';
import { getDayPlan } from '../../dayplan/api/dayplan';
import { deleteUnplannedActivity, previewUnplannedActivityDeletion } from '../api/execution';
import type { UnplannedActivityDeletionPreviewVO, UnplannedActivityVO } from '../types/execution';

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
  const cancel = useRef<HTMLButtonElement>(null);
  const removed = useRef(false);
  const [open, setOpen] = useState(false);
  const [outdated, setOutdated] = useState(false);
  const [error, setError] = useState<unknown>();
  const { abortPreview, prepare, preparing, preview, send, sending, sent } = useDeletionDialog(async signal => {
    const day = (await getDayPlan(businessDate, signal)).data.data;
    const current = day.unplannedActivities.find(row => row.unplannedActivityId === id);
    const { data } = await previewUnplannedActivityDeletion(id, signal);
    if (!current) throw new Error('找不到计划外活动');
    return { result: data.data, activity: current };
  }, { beforePreview: () => setError(undefined), previewFailed: setError });

  const target = preview?.activity ?? activity;
  const blocked = preview?.result.deletable === false;
  const result = preview?.result;

  function toggle(next: boolean) {
    if (sent.current || removed.current) return;
    setOpen(next);
    if (next) {
      setOutdated(false);
      void prepare();
    } else {
      abortPreview();
    }
  }

  async function confirm() {
    if (!result?.deletable || disabled || sent.current) return;
    await send(async () => {
      setError(undefined);
      try {
        await deleteUnplannedActivity(id);
        removed.current = true;
        setOpen(false);
        onDeleted(target.name);
        void refresh();
      } catch (failure) {
        if (deletionNeedsPreview(failure, ['ACTIVITY_HAS_REVIEW_PASS', 'RECORD_NOT_VOIDED'])) {
          setOutdated(true);
          await prepare();
        } else {
          setError(failure);
        }
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={toggle}>
      <DialogTrigger asChild>
        <button type="button" className="day-link day-detail-action" disabled={disabled || removed.current}>永久删除</button>
      </DialogTrigger>
      <DialogContent
        className="grid gap-5 p-[23px] w-[min(520px,calc(100%-32px))] data-[blocked]:w-[min(440px,calc(100%-32px))]"
        data-blocked={blocked || undefined}
        showCloseButton={false}
        onOpenAutoFocus={e => { e.preventDefault(); cancel.current?.focus(); }}
        onCloseAutoFocus={e => {
          if (removed.current) {
            e.preventDefault();
            if (document.activeElement === document.body) restoreFocus?.();
          } else if (blocked) {
            void refresh();
          }
        }}
      >
        <DialogClose className="absolute top-[23px] right-6 grid place-items-center size-7 border-0 rounded-md text-muted-foreground bg-transparent hover:enabled:bg-secondary" aria-label="关闭" disabled={sending}>
          <X size={14} aria-hidden />
        </DialogClose>
        <header className="grid gap-1 pe-7">
          <DialogTitle className="break-anywhere">{blocked ? '不能永久删除' : '永久删除'}计划外活动「{target.name}」{blocked ? '' : '？'}</DialogTitle>
          <DialogDescription>
            {blocked && result
              ? result.blockedReasons.length === 1 && result.blockedReasons.includes('NOT_VOIDED')
                ? '预览时该活动已不是作废状态，可能已在其他窗口恢复。'
                : '该活动当前无法永久删除。'
              : preview ? '该活动已作废，没有有效的复习达标，可以永久删除。' : '正在预览活动及其关联数据。'}
          </DialogDescription>
        </header>
        {outdated && <p role="alert" className="rounded-lg px-3 py-2 bg-warning-soft text-warning">预览已过期，请核对更新后的结果。</p>}
        {preparing && <p role="status">正在读取最新数据…</p>}
        {error != null && <Feedback error={error} />}
        {result && (
          <section className="grid grid-cols-[minmax(0,128px)_minmax(0,1fr)] gap-4 items-start text-[13px] leading-5">
            <h3 className="text-[13px] font-medium">{blocked ? '原因' : '将删除'}</h3>
            <ul className="m-0 p-0 list-none">
              {blocked
                ? result.blockedReasons.map(reason => <li key={reason}>{blockers[reason]}</li>)
                : <>
                  <li>计划外活动「{target.name}」及其备注</li>
                  {result.segmentCount > 0 && <li>执行时段 {result.segmentCount} 段（均已作废）</li>}
                  {result.dispositionCount > 0 && <li>处置意愿记录 {result.dispositionCount} 条</li>}
                  {result.revokedReviewPassCount > 0 && <li>已撤销的复习达标 {result.revokedReviewPassCount} 条</li>}
                </>}
            </ul>
          </section>
        )}
        <footer className="flex items-center justify-end gap-2 flex-wrap">
          {result?.deletable && <small className="me-auto text-xs text-muted-foreground">永久删除后无法撤销。</small>}
          {blocked && <small className="me-auto text-xs text-muted-foreground">关闭后重新读取该活动</small>}
          <DialogClose asChild>
            <Button ref={cancel} type="button" variant={blocked ? 'default' : 'outline'} disabled={sending}>
              {blocked ? '知道了' : '取消'}
            </Button>
          </DialogClose>
          {!preview && error != null && <Button type="button" disabled={disabled} onClick={() => void prepare()}>重新预览</Button>}
          {result?.deletable && (
            <Button type="button" variant="destructive" disabled={disabled || sending} onClick={() => void confirm()}>
              {sending ? '正在删除…' : '永久删除'}
            </Button>
          )}
        </footer>
      </DialogContent>
    </Dialog>
  );
}
