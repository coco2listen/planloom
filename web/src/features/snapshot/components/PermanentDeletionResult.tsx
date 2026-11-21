import { useEffect, useEffectEvent, useState } from 'react';
import { CircleCheck, TriangleAlert } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '../../../components/ui/dialog';
import { SettingsPathRow } from '../../settings/components/SettingsPathRow';
import { getSnapshotStatus } from '../api/snapshot';
import type { SnapshotStatusVO } from '../types/snapshot';
import './PermanentDeletionResult.css';

type DeletionResult = { title: string; status?: SnapshotStatusVO };

export function usePermanentDeletionResult(onDismiss?: () => void) {
  const [result, setResult] = useState<DeletionResult>();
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
  const resultDialog = result && (success
    ? <p className="snapshot-deletion-toast" role="status"><CircleCheck size={16} aria-hidden />{result.title}</p>
    : <Dialog open onOpenChange={open => {
      if (!open) {
        setResult(undefined);
        onDismiss?.();
      }
    }}>
      <DialogContent className="snapshot-deletion-result">
        <DialogTitle>{result.title}</DialogTitle>
        <DialogDescription>{residue
          ? '应用内的数据已删除。'
          : '删除成功，快照清理结果尚未确认'}</DialogDescription>
        {residue && <>
          <p className="snapshot-deletion-warning"><TriangleAlert size={16} aria-hidden />
            旧快照无法移除，新快照也未能生成，旧文件可能仍包含已删除的内容。</p>
          <dl><SettingsPathRow label="快照文件" value={residue.file} /></dl>
        </>}
        <p className="muted">可在设置中查看快照状态并重试清理。</p>
        {onDismiss && <p>关闭后返回列表。</p>}
        <div className="snapshot-deletion-buttons">
          <Link className="button-secondary" to="/settings">前往设置</Link>
          <DialogClose asChild><button type="button" className="button-primary">知道了</button></DialogClose>
        </div>
      </DialogContent>
    </Dialog>);

  return { report, resultDialog };
}
