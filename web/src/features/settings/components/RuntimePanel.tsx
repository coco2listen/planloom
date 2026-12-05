import { useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { LoaderCircle } from 'lucide-react';
import { ToggleGroup } from 'radix-ui';
import { queryClient } from '../../../app/providers';
import { DesignAlert } from '../../../components/common/DesignFeedback';
import { UiStatusPill } from '../../../components/common/DesignPills';
import { Dialog } from '../../../components/common/Dialog';
import { FieldRow } from '../../../components/common/FieldRow';
import { Button } from '../../../components/ui/button';
import { ProblemError } from '../../../lib/http';
import { isUncertainWrite } from '../../../lib/useWriteReadBack';
import type { ApiResponse, Problem } from '../../../types/api';
import { useGetPlanningSpace } from '../../setup/api/setup';
import { useOnServiceRecovery } from '../../../app/service-health';
import { runtimeQueryKey, updateLaunchMode, useGetRuntimeStatus } from '../api/settings';
import type { LaunchMode, LaunchModeTarget, RuntimeStatusVO, UpdateLaunchModeDTO } from '../types/settings';
import { SettingsPathRow } from './SettingsPathRow';
import { SettingsReadState } from './SettingsReadState';
import './RuntimePanel.css';

const modeNames: Record<LaunchModeTarget, string> = {
  MANUAL: '手动启动', LOGIN: '登录后自动启动',
};
const choices = [
  { value: 'MANUAL', label: modeNames.MANUAL },
  { value: 'LOGIN', label: modeNames.LOGIN },
] as const;
const failureTitles: Record<NonNullable<Problem['launchModeFailure']>['reason'], string> = {
  PERMISSION_DENIED: '没有写入权限',
  WRITE_FAILED: '写入失败',
  LAUNCHCTL_FAILED: 'launchctl 执行失败',
  TIMEOUT: '切换超时',
};
type LaunchNotice = {
  kind: 'error' | 'warning';
  title: string;
  object?: string;
  action?: { label: '重新检查' | '刷新' } | { label: '重试'; target: LaunchModeTarget };
};
const unverifiedNotice = { kind: 'warning', title: '启动方式切换结果待核实', action: { label: '重新检查' } } as const;
const unknownNotice = { kind: 'warning', title: '无法确认启动方式', action: { label: '刷新' } } as const;
const unrecognizedNotice = { kind: 'warning', title: '启动配置无法识别' } as const;
const origins = { MANAGED: 'launchd', UNMANAGED: '非受管进程', UNKNOWN: '无法确认' };
const timeFormat = new Intl.DateTimeFormat('zh-CN', {
  month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const timeLabel = (date: string | null) => date ? timeFormat.format(new Date(date)) : '—';

export function RuntimePanel({ connected }: { connected: boolean }) {
  const read = useGetRuntimeStatus(true);
  const [unverified, setUnverified] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [notice, setNotice] = useState<LaunchNotice>();
  const [confirmation, setConfirmation] = useState<UpdateLaunchModeDTO>();
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  const requestLocked = useRef(false);
  const panel = useRef<HTMLElement>(null);
  const data = read.data?.data.data;
  const mode = data?.launchMode;
  const write = useMutation({
    mutationFn: updateLaunchMode,
    onSuccess: async (result) => {
      await queryClient.cancelQueries({ queryKey: runtimeQueryKey, exact: true });
      queryClient.setQueryData(runtimeQueryKey, result);
    },
    onError: async (error, { mode: target }) => {
      await queryClient.cancelQueries({ queryKey: runtimeQueryKey, exact: true });
      if (isUncertainWrite(error)) {
        setUnverified(true);
        await queryClient.invalidateQueries({ queryKey: runtimeQueryKey, exact: true, refetchType: 'none' });
        return;
      }
      if (error instanceof ProblemError) {
        const problem: Problem = error.problem;
        if (error.status === 409 && problem.code === 'LAUNCH_MODE_CHANGED') {
          applyReportedMode(problem.actualLaunchMode);
          setNotice({ kind: 'warning', title: '启动方式已在别处更改' });
          await refresh();
          return;
        }
        const failure = problem.launchModeFailure;
        if (problem.code === 'LAUNCH_MODE_UPDATE_FAILED' && failure) {
          applyReportedMode(failure.actualMode);
          setNotice({ kind: 'error', title: failureTitles[failure.reason], object: failure.path?.displayPath,
            action: { label: '重试', target } });
          await refresh();
          return;
        }
      }
      setNotice({ kind: 'error', title: '启动方式切换失败',
        object: error instanceof ProblemError ? error.message : undefined });
    },
    onSettled: () => { requestLocked.current = false; },
  });
  useOnServiceRecovery(() => void refresh());
  const busy = write.isPending || read.isFetching;
  const disabled = !connected || busy || unverified || read.isError || mode === 'UNKNOWN';
  const pending = write.isPending && !notice && !unverified ? write.variables.mode : undefined;
  const modePill = unverified
    ? <UiStatusPill kind="uncertain" onClick={() => setNotice(unverifiedNotice)} />
    : mode === 'UNKNOWN'
      ? <UiStatusPill kind="warning" onClick={() => setNotice(unknownNotice)}>无法确认</UiStatusPill>
      : mode === 'UNRECOGNIZED'
        ? <UiStatusPill kind="warning" onClick={() => setNotice(unrecognizedNotice)}>无法识别</UiStatusPill>
        : undefined;
  const noticeObject = notice === unrecognizedNotice ? data?.launchModeIssue?.configFile.displayPath : notice?.object;

  function applyReportedMode(actualMode: LaunchMode | undefined) {
    if (!actualMode) return;
    queryClient.setQueryData<ApiResponse<RuntimeStatusVO>>(runtimeQueryKey, previous => {
      if (!previous) return;
      const status = previous.data.data;
      const launchModeIssue = actualMode === 'UNRECOGNIZED' ? status.launchModeIssue : null;
      return { ...previous, data: { ...previous.data, data: { ...status, launchMode: actualMode, launchModeIssue } } };
    }, { updatedAt: queryClient.getQueryState(runtimeQueryKey)?.dataUpdatedAt });
  }

  async function refresh() {
    try {
      const result = await read.refetch({ cancelRefetch: false, throwOnError: true });
      if (!result.isSuccess) return;
      const actual = result.data.data.data.launchMode;
      if (actual === 'UNKNOWN') return;
      setUnverified(false);
      setNotice(current => current === unverifiedNotice || current === unknownNotice ? undefined : current);
      return actual;
    } catch {
      // 读回失败时保留待核实状态，读取区块显示重试入口。
    }
  }

  function submit(request: UpdateLaunchModeDTO) {
    if (requestLocked.current) return;
    requestLocked.current = true;
    setConfirmationOpen(false);
    write.mutate(request);
  }

  function choose(target: LaunchModeTarget, expectedMode: UpdateLaunchModeDTO['expectedMode']) {
    setNotice(undefined);
    if (target === expectedMode) return;
    const request = { mode: target, expectedMode };
    if (expectedMode === 'UNRECOGNIZED') {
      setConfirmation(request);
      setConfirmationOpen(true);
    } else submit(request);
  }

  async function actOnNotice() {
    if (!notice?.action || busy) return;
    if (notice.action.label !== '重试') {
      await refresh();
      return;
    }
    if (!connected || !mode) return;
    const expectedMode = mode === 'UNKNOWN' || read.isError ? await refresh() : mode;
    if (expectedMode) choose(notice.action.target, expectedMode);
  }

  return <>
    <h2 className="section-title">本地服务</h2>
    <section ref={panel} tabIndex={-1} className="panel stack settings-panel runtime-panel">
      <SettingsReadState read={read} onRetry={() => void refresh()} label="正在读取运行配置" rows={3} lastRowHeight={41}
        failure="无法读取运行配置。" stale />
      {data && <>
        <dl className="details-list">
          <FieldRow label={<span className="sr-only">运行状态</span>} action={<>
            <Button type="button" variant="ghost" size="sm" className="runtime-refresh"
              disabled={busy || !connected} onClick={() => void refresh()}>刷新</Button>
            <Button type="button" variant="ghost" size="sm" aria-haspopup="dialog"
              onClick={() => setDetailsOpen(true)}>服务诊断</Button>
          </>}>
            {connected ? '运行中' : '无法确认运行状态'}
          </FieldRow>
          <FieldRow label="启动方式">
            <div className="runtime-launch-controls">
              <ToggleGroup.Root type="single" role="radiogroup" aria-label="启动方式" orientation="horizontal"
                className="runtime-launch-segments" aria-busy={pending ? true : undefined}
                value={!unverified && (mode === 'MANUAL' || mode === 'LOGIN') ? mode : ''}
                disabled={disabled && !pending} onValueChange={target => {
                  if (!disabled && mode && (target === 'MANUAL' || target === 'LOGIN')) {
                    choose(target, mode);
                  }
                }}>
                {choices.map(option => <ToggleGroup.Item key={option.value} value={option.value} disabled={option.value === 'LOGIN'}
                  aria-disabled={pending ? true : undefined}>
                  {option.value === pending && <LoaderCircle size={14} aria-hidden="true"
                    className="animate-spin motion-reduce:animate-none" />}
                  {option.label}
                </ToggleGroup.Item>)}
              </ToggleGroup.Root>
              {pending && <span role="status" className="sr-only" aria-label={`正在切换为${modeNames[pending]}`} />}
              {modePill}
            </div>
          </FieldRow>
        </dl>
        <Dialog open={detailsOpen} reading title="服务诊断" design className="settings-surface settings-diagnostic-dialog"
          close={() => setDetailsOpen(false)}>
          <RuntimeDetails data={data} />
        </Dialog>
      </>}
    </section>
    {confirmation && <Dialog open={confirmationOpen} onClosed={() => setConfirmation(current => current === confirmation ? undefined : current)} title="重写系统启动配置？" design showDesignClose={false}
      className="settings-surface runtime-recovery-dialog" close={() => setConfirmationOpen(false)}>
      <dl className="details-list settings-diagnostic-list">
        <FieldRow label="启动方式">{modeNames[confirmation.mode]}</FieldRow>
      </dl>
      <div className="row justify-end">
        <Button variant="outline" onClick={() => setConfirmationOpen(false)}>取消</Button>
        <Button disabled={disabled} onClick={() => submit(confirmation)}>确认恢复</Button>
      </div>
    </Dialog>}
    {notice && <DesignAlert kind={notice.kind} title={notice.title} className="settings-surface"
      objects={noticeObject ? <li>{noticeObject}</li> : undefined}
      onClose={() => setNotice(undefined)} action={notice.action?.label}
      fallbackFocus={() => {
        const refreshButton = panel.current?.querySelector<HTMLButtonElement>('.runtime-refresh:enabled');
        (refreshButton ?? panel.current)?.focus({ preventScroll: true });
      }}
      actionBusy={Boolean(notice.action && busy)} confirm={() => void actOnNotice()} />}
  </>;
}

function RuntimeDetails({ data }: { data: RuntimeStatusVO }) {
  const read = useGetPlanningSpace();
  const log = read.data?.data.data.logDirectory;
  const exit = data.lastExit;

  return <dl className="details-list settings-diagnostic-list">
    <FieldRow label="最近检查">{timeLabel(data.checkedAt)}</FieldRow>
    <FieldRow label="服务地址">{data.serviceUrl}</FieldRow>
    <FieldRow label="进程来源">{origins[data.processKind]}</FieldRow>
    <FieldRow label="最近启动">{timeLabel(data.startedAt)}</FieldRow>
    <FieldRow label="上次正常停止">{timeLabel(data.lastNormalStopAt)}</FieldRow>
    {exit?.kind === 'ABNORMAL' &&
      <FieldRow label="最近异常退出">{exit.terminatingSignal ?? exit.exitCode ?? '原因未知'}</FieldRow>}
    {log
      ? <SettingsPathRow label="日志目录" value={log} short />
      : <FieldRow label="日志目录">{read.isPending ? '正在读取' : '无法读取日志目录'}</FieldRow>}
  </dl>;
}
