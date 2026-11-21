import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ChevronDown, Copy, TriangleAlert } from 'lucide-react';
import { Dialog } from '../../../components/common/Dialog';
import { queryClient } from '../../../app/providers';
import { ProblemError, request } from '../../../lib/http';
import { useGetPlanningSpace } from '../../setup/api/setup';
import { useOnServiceRecovery } from '../api/health';
import { SettingsReadState } from './SettingsReadState';
import './RuntimePanel.css';

type Target = 'MANUAL' | 'LOGIN';
type Mode = Target | 'UNRECOGNIZED' | 'UNKNOWN';
type RuntimeStatus = {
  processKind: 'MANAGED' | 'UNMANAGED' | 'UNKNOWN';
  serviceUrl: string;
  startedAt: string;
  lastNormalStopAt: string | null;
  lastExit: { kind: 'NORMAL' | 'ABNORMAL' | 'UNKNOWN'; exitCode?: number; terminatingSignal?: string } | null;
  launchMode: Mode;
  checkedAt: string;
};
const runtimeKey = ['/api/settings/runtime'] as const;
const choices: ReadonlyArray<{ mode: Target; title: string; description: string }> = [
  { mode: 'MANUAL', title: '手动启动', description: '需要时用 planloom start 启动' },
  { mode: 'LOGIN', title: '登录后自动启动', description: '登录 macOS 后启动；异常退出后需手动重启' },
];
const modeNames: Record<Mode, string> = {
  MANUAL: '手动启动', LOGIN: '登录后自动启动', UNRECOGNIZED: '启动配置无法识别', UNKNOWN: '无法确认',
};
const reasons: Record<string, string> = {
  PERMISSION_DENIED: '权限被拒绝', WRITE_FAILED: '无法写入', LAUNCHCTL_FAILED: '无法核实 launchd 配置', TIMEOUT: '检查超时',
};
const timeFormat = new Intl.DateTimeFormat('zh-CN', {
  month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const timeLabel = (date: string | null) => date ? timeFormat.format(new Date(date)) : '—';

export function RuntimePanel({ active, connected }: { active: boolean; connected: boolean }) {
  const read = useQuery({
    queryKey: runtimeKey, queryFn: ({ signal }) => request<RuntimeStatus>(runtimeKey[0], { signal }), enabled: active,
  });
  const [changing, setChanging] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [confirmation, setConfirmation] = useState<Target>();
  const [openDetails, setOpenDetails] = useState(false);
  const [copyStatus, setCopyStatus] = useState('');
  const data = read.data?.data.data;
  const write = useMutation({
    mutationFn: (payload: { mode: Target; expectedMode: Exclude<Mode, 'UNKNOWN'> }) =>
      request<RuntimeStatus>(runtimeKey[0] + '/launch-mode', { method: 'PUT', json: payload }),
    onSuccess: async (result) => {
      await queryClient.cancelQueries({ queryKey: runtimeKey });
      queryClient.setQueryData(runtimeKey, result);
      setChanging(false);
    },
    onError: async () => {
      setVerifying(true);
      setChanging(false);
      await refresh();
    },
  });
  useOnServiceRecovery(() => { if (active || verifying) void refresh(); });
  const problem = write.error instanceof ProblemError ? write.error.problem : undefined;
  const failure = problem?.launchModeFailure;
  const busy = write.isPending || read.isFetching;
  const disabled = !connected || busy || verifying || read.isError || data?.launchMode === 'UNKNOWN';

  async function refresh() {
    const result = await read.refetch({ cancelRefetch: false });
    if (result.isSuccess && result.data.data.data.launchMode !== 'UNKNOWN') setVerifying(false);
  }

  function switchTo(mode: Target, expected?: 'UNRECOGNIZED') {
    if (disabled || !data || data.launchMode === 'UNKNOWN') return;
    setConfirmation(undefined);
    write.mutate({ mode, expectedMode: expected ?? data.launchMode });
  }

  if (!active) return null;
  return <>
    <h2 className="section-title">本地服务</h2>
    <section className="panel stack settings-panel runtime-panel">
      <SettingsReadState read={read} label="正在读取运行配置" rows={3} lastRowHeight={41}
        failure="无法读取运行配置。" stale="保留上次读取的运行配置。" />
      {data && <>
        <dl className="details-list runtime-summary">
          <div><dt>运行状态</dt><dd className="row between">
            <span className="runtime-state" data-process={connected ? data.processKind : 'UNKNOWN'}>{!connected ? '无法确认' : data.processKind === 'UNMANAGED'
              ? '运行中（非受管进程）' : '运行中'}</span>
            <button className="button-secondary runtime-refresh" onClick={() => void refresh()} disabled={busy || !connected}>刷新状态</button>
          </dd></div>
        </dl>
        <details className="settings-space-details" open={openDetails} onToggle={event => setOpenDetails(event.currentTarget.open)}>
          <summary>
            <span className="settings-summary-closed">查看服务详情</span>
            <span className="settings-summary-open">收起服务详情</span>
            <ChevronDown size={14} aria-hidden="true" />
          </summary>
          {openDetails && <RuntimeDetails data={data} />}
        </details>
        <dl className="details-list runtime-summary">
          <div><dt>启动方式</dt><dd className="row between">
            <span>{verifying ? '结果待核实' : modeNames[data.launchMode]}</span>
            {data.launchMode !== 'UNRECOGNIZED' && <button className="button-secondary" aria-expanded={changing}
              disabled={disabled} onClick={() => setChanging(!changing)}>{changing ? '收起选项' : '更改启动方式'}</button>}
          </dd></div>
        </dl>
        {changing && <fieldset className="runtime-choices" disabled={disabled}>
          <legend className="sr-only">启动方式选项</legend>
          {choices.map(({ mode, title, description }) => <label key={mode}>
            <input type="radio" name="launch-mode" checked={mode === data.launchMode} onChange={() => switchTo(mode)} />
            <span>{title}<small>{description}</small></span>
          </label>)}
          <p>切换只影响以后的登录，当前服务继续运行。</p>
        </fieldset>}
        {!verifying && data.launchMode === 'UNRECOGNIZED' && <div className="stack runtime-recovery">
          <div className="settings-problem"><TriangleAlert size={16} aria-hidden="true" />
            启动配置无法解析，或与 launchd 状态不符。恢复前会重新读取实际状态。
          </div>
          <div className="row">{choices.map(({ mode, title }) => <button key={mode} className="button-secondary"
            disabled={disabled} onClick={() => setConfirmation(mode)}>恢复为{title}</button>)}</div>
        </div>}
        {verifying && <div className="settings-problem" role="status">
          <TriangleAlert size={16} aria-hidden="true" />切换请求结束后无法确认启动方式，请先刷新状态。
        </div>}
        {!verifying && write.error && <div className="settings-read-failure" role="alert">
          <TriangleAlert size={16} aria-hidden="true" />
          <div className="stack">
            <strong>{problem ? '启动方式切换失败' : '已重新读取启动方式'}</strong>
            {failure && <span>{failure.path?.displayPath} {reasons[failure.reason]}</span>}
            {problem && !failure && <span>{problem.detail}</span>}
            {failure && <div className="row">
              <CopyLogDirectory status={copyStatus} report={setCopyStatus} />
              {write.variables && data.launchMode !== 'UNRECOGNIZED' && <button className="settings-retry"
                disabled={disabled} onClick={() => switchTo(write.variables.mode)}>重试</button>}
            </div>}
          </div>
        </div>}
      </>}
    </section>
    {confirmation && <Dialog title={`恢复为${modeNames[confirmation]}？`} close={() => setConfirmation(undefined)}>
      <div className="runtime-confirm"><small>启动方式</small><p>{modeNames[confirmation]}</p></div>
      <p className="muted">确认后按所选方式重写系统启动配置。当前服务继续运行。</p>
      <div className="row justify-end">
        <button className="button-secondary" onClick={() => setConfirmation(undefined)}>取消</button>
        <button className="button-primary" disabled={disabled} onClick={() => switchTo(confirmation, 'UNRECOGNIZED')}>确认恢复</button>
      </div>
    </Dialog>}
  </>;
}

function RuntimeDetails({ data }: { data: RuntimeStatus }) {
  const read = useGetPlanningSpace();
  const log = read.data?.data.data.logDirectory;
  const [copyStatus, setCopyStatus] = useState('');
  const exit = data.lastExit;
  const origin = { MANAGED: 'launchd', UNMANAGED: '非受管进程', UNKNOWN: '无法确认' };
  return <dl className="details-list">
    <div><dt>最近检查</dt><dd>{timeLabel(data.checkedAt)}</dd></div>
    <div><dt>服务地址</dt><dd>{data.serviceUrl}</dd></div>
    <div><dt>进程来源</dt><dd>{origin[data.processKind]}{data.processKind === 'UNMANAGED' && ' · planloom stop 不会终止此进程'}</dd></div>
    <div><dt>最近启动</dt><dd>{timeLabel(data.startedAt)}</dd></div>
    <div><dt>上次正常停止</dt><dd>{timeLabel(data.lastNormalStopAt)}</dd></div>
    {data.processKind === 'UNMANAGED' && <div><dt>退出原因</dt><dd>未知</dd></div>}
    {exit?.kind === 'ABNORMAL' && <div><dt>最近异常退出</dt><dd>{exit.terminatingSignal ?? exit.exitCode ?? '原因未知'}</dd></div>}
    <div><dt>日志目录</dt><dd className="settings-path">
      <span>{log?.displayPath ?? (read.isPending ? '正在读取' : '无法读取日志目录')}</span>
      {log && <CopyLogDirectory status={copyStatus} report={setCopyStatus} />}
    </dd></div>
  </dl>;
}

function CopyLogDirectory({ status, report }: { status: string; report: (status: string) => void }) {
  const read = useGetPlanningSpace();
  const log = read.data?.data.data.logDirectory;
  if (!log) return null;
  return <><button className="button-secondary" aria-label="复制日志目录" onClick={async () => {
    try { await navigator.clipboard.writeText(log.path); report('已复制'); }
    catch { report('复制失败'); }
  }}><Copy size={14} aria-hidden="true" />复制</button>
    {status && <span role="status">{status}</span>}</>;
}
