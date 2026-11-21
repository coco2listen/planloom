import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { CircleCheck, TriangleAlert, X } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '../../../components/ui/dialog';
import { SettingsPathRow } from '../../settings/components/SettingsPathRow';
import { getSnapshotStatus } from '../api/snapshot';
import { snapshotFailureLabels, type SnapshotStatusVO } from '../types/snapshot';
import './PermanentDeletionResult.css';

type DeletionResult = { title: string; status?: SnapshotStatusVO };

export function usePermanentDeletionResult(onDismiss?: () => void) {
  const [result, setResult] = useState<DeletionResult>();
  const acknowledge = useRef<HTMLButtonElement>(null);
  const success = result?.status && ['CURRENT', 'REMOVED', 'NONE'].includes(result.status.fileState);

  const finish = useEffectEvent(() => onDismiss?.());

  useEffect(() => {
    if (!success) return;
    const timer = window.setTimeout(() => {
      setResult(undefined);
      finish();
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [result, success]);

  async function report(title: string) {
    try {
      const status = (await getSnapshotStatus()).data.data;
      setResult({ title, status });
    } catch {
      setResult({ title });
    }
  }

  const residue = result?.status?.residue;
  const failure = result?.status?.lastFailure && snapshotFailureLabels[result.status.lastFailure.code];
  const warning = residue
    ? `旧快照可能仍包含被删除的内容：新快照生成失败${failure ? '（' + failure + '）' : ''}，旧快照也无法移除。`
    : result?.status?.fileState === 'STALE'
      ? '删除成功，快照清理结果尚未确认：旧快照仍待清理。'
      : '删除成功，快照清理结果尚未确认：暂时无法读取快照状态。';
  const resultDialog = result && (success
    ? <p className="snapshot-deletion-toast" role="status"><CircleCheck size={16} aria-hidden />{result.title}</p>
    : <Dialog open onOpenChange={open => {
      if (!open) {
        setResult(undefined);
        onDismiss?.();
      }
    }}>
      <DialogContent className="snapshot-deletion-result" showCloseButton={false}
        onOpenAutoFocus={event => { event.preventDefault(); acknowledge.current?.focus(); }}>
        <DialogTitle>{result.title}</DialogTitle>
        <DialogDescription className="snapshot-deletion-warning"><TriangleAlert size={16} aria-hidden />
          {warning}
        </DialogDescription>
        {residue && <dl><SettingsPathRow label="快照文件" value={residue.file} /></dl>}
        <p className="muted">{residue
          ? '请在设置的 HTML 快照中重新生成。仍然失败时，可以在访达中手动删除该文件。你自行复制或备份的快照不会被清理。'
          : '旧快照可能仍包含被删除的内容。可以稍后在设置的 HTML 快照中查看实际结果。若有残留，可重新生成或手动删除。'}</p>
        {onDismiss && <p>关闭后返回列表。</p>}
        <div className="snapshot-deletion-buttons">
          <Link className="button-secondary" to="/settings" search={{ category: 'data-snapshot' }}>前往设置</Link>
          <DialogClose asChild><button ref={acknowledge} type="button" className="button-primary">知道了</button></DialogClose>
        </div>
        <DialogClose type="button" className="snapshot-deletion-close" aria-label="关闭"><X aria-hidden size={14} /></DialogClose>
      </DialogContent>
    </Dialog>);

  return { report, resultDialog };
}
