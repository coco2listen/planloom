import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ChevronRight, LoaderCircle, Trash2 } from 'lucide-react';
import { queryClient } from '../../../app/providers';
import { DesignAlert } from '../../../components/common/DesignFeedback';
import { UiStatusPill } from '../../../components/common/DesignPills';
import { Dialog } from '../../../components/common/Dialog';
import { FieldRow } from '../../../components/common/FieldRow';
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogMedia, AlertDialogTitle,
} from '../../../components/ui/alert-dialog';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { ProblemError } from '../../../lib/http';
import { cancelRelocation, planningSpaceProcessQueryKey, planningSpaceQueryKey, scheduleRelocation, type useGetPlanningSpace } from '../../setup/api/setup';
import type { PlanningSpaceVO, RelocationVO } from '../../setup/types/setup';
import type { ApiResponse } from '../../../types/api';
import { healthQueryKey } from '../../../app/service-health';
import type { HealthVO } from '../types/health';
import type { useRestartLocalService } from '../hooks/useRestartLocalService';
import { SettingsPathCopy, SettingsPathRow, shortSettingsPath } from './SettingsPathRow';
import { SettingsReadState } from './SettingsReadState';
import './PlanningSpacePanel.css';

type SpaceNotice = { label: string; title: string; reason?: string; path?: string; kind: 'error' | 'warning'; changeLocation?: boolean };
type PendingRelocation = NonNullable<PlanningSpaceVO['pendingRelocation']>;

const cloudProviders = {
  ICLOUD_DRIVE: 'iCloud Drive', DROPBOX: 'Dropbox', ONEDRIVE: 'OneDrive', GOOGLE_DRIVE: 'Google Drive', BOX: 'Box',
  OTHER: null,
};

function cloudStatus({ cloudSync }: PlanningSpaceVO) {
  const provider = cloudSync.provider && cloudProviders[cloudSync.provider];
  if (cloudSync.state === 'NONE') return '未检测到已知同步目录';
  if (cloudSync.state === 'SYNCED' && provider) return `位于 ${provider}`;
  return '位置可能参与云同步';
}

function spaceNotices(data: PlanningSpaceVO, degraded: boolean): SpaceNotice[] {
  const notices: SpaceNotice[] = [];
  if (data.cloudSync.state !== 'NONE') {
    notices.push({ kind: 'warning', label: '云同步目录', title: '规划空间' + cloudStatus(data),
      path: data.location.path, changeLocation: true });
  }
  const remainingPaths = [...new Set([data.backupPath, data.residualPath].filter((path): path is string => typeof path === 'string' && path.length > 0))];
  for (const path of remainingPaths) {
    const backup = path === data.backupPath || path.startsWith(data.directory + '/.planloom-workspace-');
    notices.push({ kind: 'warning', label: backup ? '备份残留' : '残留路径',
      title: backup ? '升级临时备份未清理' : '更换位置后的残留路径', path });
  }
  if (data.relocationFailure) {
    notices.push({ kind: 'error', label: '上次更换失败', title: data.relocationFailure,
      path: data.relocationFailureTargetPath ?? undefined });
  }
  if (degraded || data.status === 'UNAVAILABLE') {
    notices.push({ kind: 'error', label: '数据库不可用', title: '数据库无法打开',
      reason: data.reason ?? undefined, path: data.database.path });
  }
  return notices;
}

async function cachePlanningSpace(response: ApiResponse<PlanningSpaceVO>, pid: number) {
  const stillCurrent = () => queryClient.getQueryData<ApiResponse<HealthVO>>(healthQueryKey)?.data.data.pid === pid;
  if (!stillCurrent()) return false;
  const scopedKey = planningSpaceProcessQueryKey(pid);
  await Promise.all([
    queryClient.cancelQueries({ queryKey: planningSpaceQueryKey, exact: true }),
    queryClient.cancelQueries({ queryKey: scopedKey, exact: true }),
  ]);
  if (!stillCurrent()) return false;
  queryClient.setQueryData(scopedKey, response);
  queryClient.setQueryData(planningSpaceQueryKey, response);
  return true;
}

export function PlanningSpacePanel({ read, current, pid, verified, degraded, restart }: {
  read: ReturnType<typeof useGetPlanningSpace>;
  current: ReturnType<typeof useGetPlanningSpace>;
  pid?: number;
  verified: boolean;
  degraded: boolean;
  restart: ReturnType<typeof useRestartLocalService>;
}) {
  const currentData = current.data?.data.data;
  const data = currentData ?? read.data?.data.data;
  const owner = data && data.appDirectory.path + '\n' + data.database.path;
  const [dialog, setDialog] = useState<{ kind: 'change' | 'details'; owner: string }
    | { kind: 'restart'; owner: string; relocation: PendingRelocation }>();
  const [closing, setClosing] = useState(false);
  const [restartTarget, setRestartTarget] = useState<PendingRelocation>();
  const [notice, setNotice] = useState<SpaceNotice>();
  const enabled = verified && !restart.busy;
  const notices = data ? spaceNotices(data, degraded) : [];
  const activeDialog = dialog?.owner === owner ? dialog : undefined;

  useLayoutEffect(() => {
    if (dialog && owner && dialog.owner !== owner) {
      setDialog(undefined);
      setNotice(undefined);
    }
  }, [dialog, owner]);

  function openDialog() {
    if (owner) {
      setClosing(false);
      setDialog({ kind: 'change', owner });
    }
  }

  function startRestart(relocation: PendingRelocation) {
    if (!enabled) return;
    setClosing(true);
    setRestartTarget(relocation);
    void restart.restart(relocation.id);
  }

  return <>
    <h2 className="section-title">数据存储</h2>
    <div className="panel stack settings-panel settings-space-panel">
      <SettingsReadState read={current.isError ? current : read} onRetry={() => {
        void read.refetch({ cancelRefetch: false });
        if (pid !== undefined) void current.refetch({ cancelRefetch: false });
      }} label="正在读取规划空间" rows={2} failure="无法读取规划空间" stale />
      {data && <>
        <div className="settings-space-location">
          <Button type="button" variant="ghost" size="sm" className="settings-space-path" aria-haspopup="dialog"
            aria-label={`查看规划空间本地路径，${shortSettingsPath(data.location.displayPath)}`} onClick={() => {
              if (owner) setDialog({ kind: 'details', owner });
            }}>
            <span className="settings-space-path-regular">{shortSettingsPath(data.location.displayPath)}</span>
            <span className="settings-space-path-compact" aria-hidden="true">
              {data.location.path === '/' ? '/' : '…/' + data.location.path.split('/').filter(Boolean).at(-1)}
            </span>
            <ChevronRight className="size-4" aria-hidden="true" />
          </Button>
          {!verified && notices.length === 0 && <UiStatusPill kind="missing">状态待核实</UiStatusPill>}
          <div className="settings-space-actions">
            <SettingsPathCopy key={data.location.path} label="规划空间位置" path={data.location.path} />
            <Button type="button" variant="outline" size="sm" aria-haspopup="dialog" disabled={!enabled} onClick={openDialog}>
              {restart.busy && <LoaderCircle className="animate-spin motion-reduce:animate-none" data-icon="inline-start" aria-hidden="true" />}
              更换位置
            </Button>
          </div>
        </div>
        {notices.length > 0 && <div className="row settings-space-status">
          {notices.map(item => <UiStatusPill key={item.label + item.path}
            kind={item.kind} onClick={() => setNotice(item)}>
            {item.label}
          </UiStatusPill>)}
        </div>}
      </>}
    </div>
    {data && <Dialog open={activeDialog?.kind === 'details'} reading title="本地路径" design
      className="settings-surface settings-space-details-dialog" close={() => setDialog(undefined)}>
        <dl className="details-list settings-diagnostic-list">
          <FieldRow label="云同步检测">{cloudStatus(data)}</FieldRow>
          <SettingsPathRow label="数据库文件" value={data.database} short />
          <SettingsPathRow label="应用目录" value={data.appDirectory} short />
          <SettingsPathRow label="日志目录" value={data.logDirectory} short />
        </dl>
    </Dialog>}
    {activeDialog && activeDialog.kind !== 'details' && data && pid !== undefined && <RelocationDialog data={data} pid={pid} enabled={enabled}
      confirmRestart={activeDialog.kind === 'restart' ? activeDialog.relocation : undefined}
      degraded={degraded || data.status !== 'AVAILABLE'}
      open={!closing} onClosed={() => setDialog(current => current === activeDialog ? undefined : current)} close={() => setClosing(true)} scheduled={relocation => setDialog({ kind: 'restart', owner: activeDialog.owner, relocation })}
      restart={startRestart} />}
    {notice && <DesignAlert className="settings-surface" kind={notice.kind} title={notice.title} onClose={() => setNotice(undefined)}
      objects={notice.reason || notice.path ? <>{notice.reason && <li>{notice.reason}</li>}
        {notice.path && <li>{notice.path}</li>}</> : undefined}
      action={notice.changeLocation && enabled ? '更换位置' : undefined}
      confirm={() => { setNotice(undefined); openDialog(); }} />}
    {restart.state === 'failed' && restartTarget && <DesignAlert className="settings-surface" kind="error" title="重启失败" onClose={restart.dismissNotice}
      action={enabled ? '重试' : undefined} confirm={() => startRestart(restartTarget)} />}
    {restart.state === 'relocation-changed' && <DesignAlert className="settings-surface" kind="warning" title="规划空间更换安排已变更，请核对当前安排。"
      objects={currentData?.pendingRelocation ? <li>{currentData.pendingRelocation.directory}</li> : undefined}
      onClose={restart.dismissNotice} action={enabled ? '查看更换安排' : undefined}
      confirm={() => { restart.dismissNotice(); openDialog(); }} />}
    {restart.state === 'incomplete' && <DesignAlert className="settings-surface" kind="warning" title="本地服务尚未重启" onClose={restart.dismissNotice} />}
  </>;
}

function RelocationDialog({ data, pid, enabled, degraded, close, scheduled, restart, confirmRestart, open, onClosed }: {
  data: PlanningSpaceVO;
  pid: number;
  enabled: boolean;
  degraded: boolean;
  close: () => void;
  scheduled: (relocation: PendingRelocation) => void;
  confirmRestart?: PendingRelocation;
  open: boolean;
  onClosed: () => void;
  restart: (relocation: PendingRelocation) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const later = useRef<HTMLButtonElement>(null);
  const confirmationTrigger = useRef<HTMLButtonElement>(null);
  const wasConfirmingRemoval = useRef(false);
  const deletionPending = useRef(false);
  const [directory, setDirectory] = useState('');
  const [mode, setMode] = useState<RelocationVO['mode']>(degraded ? 'NEW' : 'MOVE');
  const [remove, setRemove] = useState(false);
  const [removalOpen, setRemovalOpen] = useState(false);
  const [confirmation, setConfirmation] = useState('');
  const [problem, setProblem] = useState<{ title: string; path?: string }>();
  const schedule = useMutation({
    mutationFn: ({ input, servicePid }: { input: Parameters<typeof scheduleRelocation>[0]; servicePid: number }) =>
      scheduleRelocation(input, servicePid),
    onSuccess: async (response, operation) => {
      const relocation = response.data.data.pendingRelocation;
      if (await cachePlanningSpace(response, operation.servicePid) && relocation) scheduled(relocation);
    },
    onError: async (error, request) => {
      setRemovalOpen(false);
      setProblem({ title: error instanceof ProblemError ? error.message : '无法确认更换结果', path: request.input.directory });
      await queryClient.refetchQueries({ queryKey: planningSpaceQueryKey, type: 'active' });
    },
    onSettled: () => { deletionPending.current = false; },
  });
  const cancel = useMutation({
    mutationFn: ({ servicePid, relocation }: { servicePid: number; relocation: PendingRelocation }) =>
      cancelRelocation(servicePid, relocation.id),
    onSuccess: async (response, operation) => { await cachePlanningSpace(response, operation.servicePid); },
    onError: async (error, { servicePid, relocation }) => {
      await queryClient.refetchQueries({ queryKey: planningSpaceQueryKey, type: 'active' });
      const current = queryClient.getQueryState<ApiResponse<PlanningSpaceVO>>(planningSpaceProcessQueryKey(servicePid));
      const changed = error instanceof ProblemError && error.problem.code === 'PLANNING_SPACE_RELOCATION_CHANGED';
      const path = changed ? (current?.status === 'success' ? current.data?.data.data.pendingRelocation?.directory : undefined) : relocation.directory;
      setProblem({ title: error instanceof ProblemError ? error.message : '无法确认取消更换的结果', path });
    },
  });
  const pending = data.pendingRelocation;
  const busy = schedule.isPending || cancel.isPending;
  const activeMode = degraded ? 'NEW' : mode;
  const confirmRemoval = !degraded && activeMode === 'NEW' && remove;
  const canSubmit = enabled && !busy && !pending && directory.trim() !== '';
  const canDelete = canSubmit && confirmRemoval && confirmation === data.directory;
  const showRemoval = removalOpen && confirmRemoval && !pending && !problem;

  useLayoutEffect(() => {
    if (degraded) {
      setMode('NEW');
      setRemove(false);
      setRemovalOpen(false);
      setConfirmation('');
    }
  }, [degraded]);

  useLayoutEffect(() => {
    if (pending && removalOpen) setRemovalOpen(false);
    if (!pending && !busy && !problem && !removalOpen) {
      const target = wasConfirmingRemoval.current ? confirmationTrigger : input;
      target.current?.focus({ preventScroll: true });
    }
    wasConfirmingRemoval.current = removalOpen;
  }, [pending, busy, problem, removalOpen]);

  useLayoutEffect(() => {
    if (confirmRestart) later.current?.focus({ preventScroll: true });
  }, [confirmRestart]);

  function scheduleChange(deleteOldDirectory: boolean) {
    if (deletionPending.current) return;
    deletionPending.current = deleteOldDirectory;
    schedule.mutate({ servicePid: pid, input: {
      directory: directory.trim(), mode: activeMode, deleteOldDirectory,
      confirmation: deleteOldDirectory ? confirmation : undefined,
    } });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;
    if (confirmRemoval) {
      setConfirmation('');
      setRemovalOpen(true);
      return;
    }
    scheduleChange(false);
  }

  return <>
    <Dialog open={open} onClosed={onClosed} title={confirmRestart ? '现在重启 Planloom？' : pending ? '已安排更换' : '更换规划空间位置'} design showDesignClose={false}
      close={close} busy={busy} initialFocus={() => input.current}
      onEscapeKeyDown={event => {
        if (!showRemoval && !problem) return;
        event.preventDefault();
        if (busy || deletionPending.current) return;
        if (showRemoval) setRemovalOpen(false);
        else setProblem(undefined);
      }}
      className={pending || confirmRestart ? 'settings-surface settings-restart-dialog' : `settings-surface settings-relocation-dialog${showRemoval ? ' invisible' : ''}`}>
      {confirmRestart ? <div className="row justify-end">
        <Button ref={later} type="button" variant="outline" onClick={close}>稍后</Button>
        <Button type="button" disabled={!enabled} onClick={() => restart(confirmRestart)}>现在重启</Button>
      </div> : pending ? <>
        <dl className="settings-relocation-target"><FieldRow label="目标位置">{pending.directory}</FieldRow></dl>
        <div className="row justify-end">
          <Button type="button" variant="outline" disabled={!enabled || busy} onClick={() => cancel.mutate({ servicePid: pid, relocation: pending })}>取消更换</Button>
          <Button type="button" disabled={!enabled || busy} onClick={() => restart(pending)}>现在重启</Button>
        </div>
      </> : <form className="stack" onSubmit={submit}>
        <fieldset className="stack settings-relocation-fields" disabled={!enabled || busy}>
          <label className="field"><span>新位置</span>
            <Input ref={input} value={directory} required maxLength={4096} onChange={event => setDirectory(event.target.value)} />
          </label>
          <fieldset className="settings-relocation-options">
            <legend className="sr-only">更换方式</legend>
            <label className="row"><input type="radio" name="relocation-mode" checked={activeMode === 'MOVE'}
              disabled={degraded} onChange={() => setMode('MOVE')} />搬迁当前数据</label>
            <label className="row"><input type="radio" name="relocation-mode" checked={activeMode === 'NEW'}
              onChange={() => setMode('NEW')} />在新位置新建空规划空间</label>
          </fieldset>
          {!degraded && activeMode === 'NEW' && <label className="row">
            <input type="checkbox" checked={remove} onChange={event => setRemove(event.target.checked)} />同时删除旧目录
          </label>}
        </fieldset>
        <div className="row justify-end">
          <Button type="button" variant="ghost" disabled={busy} onClick={close}>取消</Button>
          <Button type="submit" ref={confirmationTrigger} disabled={!canSubmit}>确认更换</Button>
        </div>
      </form>}
    </Dialog>
    <AlertDialog open={showRemoval} onOpenChange={open => {
      if (!open && !busy && !deletionPending.current) setRemovalOpen(false);
    }}>
      <AlertDialogContent size="sm" className="ui-theme settings-surface settings-relocation-delete" overlayClassName="ui-alert-scrim"
        onEscapeKeyDown={event => { if (busy || deletionPending.current) event.preventDefault(); }}
        onCloseAutoFocus={event => {
          event.preventDefault();
          if (!busy && !problem) confirmationTrigger.current?.focus({ preventScroll: true });
        }}>
        <AlertDialogHeader>
          <AlertDialogMedia className="bg-destructive/10 text-destructive"><Trash2 aria-hidden="true" /></AlertDialogMedia>
          <AlertDialogTitle>将永久删除旧目录</AlertDialogTitle>
          <AlertDialogDescription asChild><code className="wrap-anywhere">{data.directory}</code></AlertDialogDescription>
        </AlertDialogHeader>
        <form className="grid gap-4" aria-busy={busy} onSubmit={event => {
          event.preventDefault();
          if (canDelete) scheduleChange(true);
        }}>
          <dl className="settings-relocation-target">
            <FieldRow label="新位置">{directory.trim()}</FieldRow>
          </dl>
          <label className="field"><span>旧目录完整路径</span>
            <Input value={confirmation} disabled={!enabled || busy} required maxLength={4096}
              autoComplete="off" spellCheck={false} onChange={event => setConfirmation(event.target.value)} />
          </label>
          <AlertDialogFooter className="border-t-0 bg-transparent">
            <AlertDialogCancel type="button" variant="ghost" disabled={busy}>取消</AlertDialogCancel>
            <Button type="submit" variant="destructive" disabled={!canDelete}>
              {busy && <LoaderCircle className="animate-spin motion-reduce:animate-none" data-icon="inline-start" aria-hidden="true" />}
              永久删除
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
    {problem && <DesignAlert className="settings-surface" kind="error" title={problem.title} onClose={() => setProblem(undefined)}
      objects={problem.path ? <li>{problem.path}</li> : undefined} />}
  </>;
}
