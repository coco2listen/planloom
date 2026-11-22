import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, TriangleAlert } from 'lucide-react';
import { Feedback } from '../../../components/common/Feedback';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { ProblemError } from '../../../lib/http';
import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { SettingsPathRow } from '../../settings/components/SettingsPathRow';
import { SettingsReadState } from '../../settings/components/SettingsReadState';
import { generateSnapshot, snapshotQueryKey, updateSnapshotSettings, useGetSnapshotStatus } from '../api/snapshot';
import { snapshotFailureLabels, type SnapshotStatusVO, type UpdateSnapshotSettingsDTO } from '../types/snapshot';
import './SnapshotPanel.css';

const date = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const fileLabels = {
  NONE: '尚未生成', CURRENT: '已生成', STALE: '清理结果待核实', REMOVED: '旧文件已移除', RESIDUE: '快照仍有残留',
};

function snapshotLabel(status: SnapshotStatusVO, pending: boolean) {
  if (pending || status.generationInProgress) return '生成中';
  if (status.fileState === 'STALE' || status.fileState === 'REMOVED' || status.fileState === 'RESIDUE') return fileLabels[status.fileState];
  if (status.lastFailure && (!status.lastSuccessAt || status.lastFailure.at > status.lastSuccessAt)) return '生成失败';
  return fileLabels[status.fileState];
}

export function SnapshotPanel({ canChange }: { canChange: boolean }) {
  const read = useGetSnapshotStatus();
  const status = read.data?.data.data;
  const client = useQueryClient();
  const recovery = useWriteReadBack(() => read.refetch({ throwOnError: true }));
  const key = useIdempotencyKey();
  const update = useMutation({
    mutationFn: (payload: UpdateSnapshotSettingsDTO) => updateSnapshotSettings(payload, key.headers(payload).headers),
    onSuccess: async result => {
      client.setQueryData(snapshotQueryKey, result);
      key.clear();
      recovery.clear();
      await read.refetch();
    },
    onError: async error => {
      recovery.requireFor(error);
      if (!isUncertainWrite(error)) await read.refetch();
    },
  });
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
  const generating = generate.isPending || status?.generationInProgress;
  const controlsDisabled = !canChange || read.isError || generating || update.isPending || recovery.required;
  const notesExcludedCurrent = status?.fileState === 'CURRENT' && !status.includeNotes
    && snapshotLabel(status, Boolean(generating)) === fileLabels.CURRENT && !read.isError;
  const notesHint = status?.includeNotes
    ? '关闭后将尝试重新生成快照，移除备注与反馈。'
    : '新快照排除备注与反馈。任务名称等文本仍可能含私人信息。';
  const busyElsewhere = generate.error instanceof ProblemError && generate.error.problem.code === 'SNAPSHOT_GENERATION_IN_PROGRESS';
  return <section className={`panel stack settings-panel settings-space-panel snapshot-panel${status ? '' : ' settings-space-read-panel'}`}
    aria-labelledby="snapshot-title" data-notes-excluded={notesExcludedCurrent || undefined}>
    <div className="row between"><h3 id="snapshot-title" className="section-title">HTML 只读快照</h3></div>
    <SettingsReadState read={read} rows={3} label="正在读取快照状态" failure="无法读取快照状态。"
      stale="保留上次核实的快照状态。" />
    {status && <>
      {status.fileState === 'RESIDUE' && <p className="settings-problem"><TriangleAlert size={16} aria-hidden="true" />
        旧快照无法移除，可能仍含{status.staleCauses.map(cause =>
          cause === 'NOTES_EXCLUDED' ? '备注与反馈' : '已永久删除的内容').join('及')}。
        请重试清理，或复制路径后手动删除该文件。
      </p>}
      {status.fileState === 'STALE' && <p className="settings-problem"><TriangleAlert size={16} aria-hidden="true" />
        <span>旧快照可能含私人信息，文件状态待核实。
          <button type="button" className="settings-retry" disabled={read.isFetching}
            onClick={() => void read.refetch()}>刷新状态</button>
        </span>
      </p>}
      {status.fileState === 'REMOVED' && <p className="settings-problem"><TriangleAlert size={16} aria-hidden="true" />
        快照生成失败，已移除旧文件。解决生成失败的原因后可以手动生成。
      </p>}
      <dl className="details-list">
        <div><dt>快照状态</dt><dd className="row between snapshot-state">
          <span><strong data-state={status.fileState}>{snapshotLabel(status, Boolean(generating))}</strong>
            {status.lastSuccessAt && <time dateTime={status.lastSuccessAt}>{date.format(new Date(status.lastSuccessAt))}</time>}</span>
          <button className="button-secondary" type="button" disabled={controlsDisabled}
            onClick={() => { update.reset(); generate.mutate(); }}>
            {status.fileState === 'STALE' || status.fileState === 'RESIDUE' ? '重试清理' : '手动生成'}
          </button>
        </dd></div>
        <SettingsPathRow label={status.fileState === 'NONE' || status.fileState === 'REMOVED' ? '生成位置' : '快照文件'}
          value={status.file} />
        <div className="snapshot-content-row"><dt>快照内容</dt><dd>
          <label className="snapshot-switch-row">
            <input className="snapshot-switch" type="checkbox" role="switch" checked={status.includeNotes}
              aria-describedby="snapshot-notes-privacy" disabled={controlsDisabled} onChange={event => {
                generate.reset();
                update.mutate({ includeNotes: event.target.checked, baseVersion: status.version });
              }} />
            包含备注与反馈
          </label>
          {!notesExcludedCurrent && <p id="snapshot-notes-privacy" className="snapshot-switch-hint" role="status">{notesHint}</p>}
        </dd>
          {notesExcludedCurrent && <dd id="snapshot-notes-privacy" className="snapshot-switch-hint" role="status">{notesHint}</dd>}
        </div>
        {(status.lastSuccessAt || status.lastFailure) && <div><dt>生成记录</dt><dd>
          <details className="snapshot-record"><summary>
            {notesExcludedCurrent ? <>查看生成记录<ChevronDown size={14} aria-hidden="true" /></> : '查看详情'}
          </summary><dl>
            <div><dt>包含日期</dt><dd>生成时业务日期、之前 6 天，以及之后已有正式计划的业务日期</dd></div>
            <div><dt>最近一次成功</dt><dd>{status.lastSuccessAt ? date.format(new Date(status.lastSuccessAt)) : '尚未成功'}</dd></div>
            <div><dt>最近一次失败</dt><dd>{status.lastFailure
              ? date.format(new Date(status.lastFailure.at)) + ' · ' + snapshotFailureLabels[status.lastFailure.code] : '无'}</dd></div>
          </dl></details>
        </dd></div>}
      </dl>
      {!notesExcludedCurrent && <p className="settings-problem"><TriangleAlert size={16} aria-hidden="true" />
        快照是本地可直接阅读的 HTML 文件，可能包含私人信息。请勿上传或分享。
      </p>}
    </>}
    {update.isPending && <Feedback>正在保存快照设置…</Feedback>}
    {update.error && !isUncertainWrite(update.error) && <Feedback error={update.error} />}
    {busyElsewhere && <Feedback>等待超时，另一项生成仍在进行。
      <button type="button" className="settings-retry" onClick={() => { generate.reset(); void read.refetch(); }}>刷新状态</button>
    </Feedback>}
    {generate.error && !busyElsewhere && !recovery.required && !isUncertainWrite(generate.error) &&
      <Feedback error={generate.error} />}
    {recovery.required && <Feedback error={recovery.error}
      retry={() => void recovery.read()}>结果待核实。读回快照状态后可继续操作。</Feedback>}
  </section>;
}
