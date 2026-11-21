import { useMutation, useQueryClient } from '@tanstack/react-query';
import { TriangleAlert } from 'lucide-react';
import { Feedback } from '../../../components/common/Feedback';
import { ProblemError } from '../../../lib/http';
import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { SettingsPathRow } from '../../settings/components/SettingsPathRow';
import { SettingsReadState } from '../../settings/components/SettingsReadState';
import { generateSnapshot, snapshotQueryKey, useGetSnapshotStatus } from '../api/snapshot';
import type { SnapshotStatusVO } from '../types/snapshot';
import './SnapshotPanel.css';

const date = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const fileLabels = {
  NONE: '尚未生成', CURRENT: '已生成', STALE: '清理结果待核实', REMOVED: '旧文件已移除', RESIDUE: '快照仍有残留',
};
const errors = {
  DISK_FULL: '磁盘空间不足',
  PERMISSION_DENIED: '无法写入快照文件',
  ATOMIC_REPLACE_UNSUPPORTED: '目标文件系统不支持原子替换',
  TIMEOUT: '写入超时',
  IO_ERROR: '写入文件失败',
  DATA_READ_FAILED: '无法读取快照所需数据',
};

function snapshotLabel(status: SnapshotStatusVO, pending: boolean) {
  if (pending || status.generationInProgress) return '生成中';
  if (status.lastFailure && (!status.lastSuccessAt || status.lastFailure.at > status.lastSuccessAt)) return '生成失败';
  return fileLabels[status.fileState];
}

export function SnapshotPanel({ canChange }: { canChange: boolean }) {
  const read = useGetSnapshotStatus();
  const status = read.data?.data.data;
  const client = useQueryClient();
  const recovery = useWriteReadBack(() => read.refetch({ throwOnError: true }));
  const generate = useMutation({
    mutationFn: generateSnapshot,
    onSuccess: result => {
      client.setQueryData(snapshotQueryKey, result);
      recovery.clear();
    },
    onError: error => {
      recovery.requireFor(error);
      if (!isUncertainWrite(error)) void read.refetch();
    },
  });
  const busy = generate.isPending || status?.generationInProgress;
  const busyElsewhere = generate.error instanceof ProblemError && generate.error.problem.code === 'SNAPSHOT_GENERATION_IN_PROGRESS';
  return <section className={`panel stack settings-panel settings-space-panel snapshot-panel${status ? '' : ' settings-space-read-panel'}`}
    aria-labelledby="snapshot-title">
    <div className="row between"><h3 id="snapshot-title" className="section-title">HTML 只读快照</h3></div>
    <SettingsReadState read={read} rows={3} label="正在读取快照状态" failure="无法读取快照状态。"
      stale="保留上次核实的快照状态。" />
    {status && <>
      <dl className="details-list">
        <div><dt>快照状态</dt><dd className="row between snapshot-state">
          <span><strong data-state={status.fileState}>{snapshotLabel(status, Boolean(busy))}</strong>
            {status.lastSuccessAt && <time dateTime={status.lastSuccessAt}>{date.format(new Date(status.lastSuccessAt))}</time>}</span>
          <button className="button-secondary" type="button" disabled={!canChange || read.isError || busy || recovery.required}
            onClick={() => generate.mutate()}>手动生成</button>
        </dd></div>
        <SettingsPathRow label={status.fileState === 'NONE' || status.fileState === 'REMOVED' ? '生成位置' : '快照文件'}
          value={status.file} />
        <div><dt>快照内容</dt><dd>{status.includeNotes ? '包含备注与反馈' : '备注与反馈已排除'}</dd></div>
        {(status.lastSuccessAt || status.lastFailure) && <div><dt>生成记录</dt><dd>
          <details className="snapshot-record"><summary>查看详情</summary><dl>
            <div><dt>包含日期</dt><dd>生成时业务日期、之前 6 天，以及之后已有正式计划的业务日期</dd></div>
            <div><dt>最近一次成功</dt><dd>{status.lastSuccessAt ? date.format(new Date(status.lastSuccessAt)) : '尚未成功'}</dd></div>
            <div><dt>最近一次失败</dt><dd>{status.lastFailure
              ? date.format(new Date(status.lastFailure.at)) + ' · ' + errors[status.lastFailure.code] : '无'}</dd></div>
          </dl></details>
        </dd></div>}
      </dl>
      <p className="settings-problem"><TriangleAlert size={16} aria-hidden="true" />
        快照是本地可直接阅读的 HTML 文件，可能包含私人信息。请勿上传或分享。
      </p>
    </>}
    {busyElsewhere && <Feedback>等待超时，另一项生成仍在进行。
      <button type="button" className="settings-retry" onClick={() => { generate.reset(); void read.refetch(); }}>刷新状态</button>
    </Feedback>}
    {generate.error && !busyElsewhere && !recovery.required && !isUncertainWrite(generate.error) &&
      <Feedback error={generate.error} />}
    {recovery.required && <Feedback error={recovery.error}
      retry={() => void recovery.read()}>结果待核实。读回快照状态后可再次生成。</Feedback>}
  </section>;
}
