import { CalendarClock, CircleAlert, CircleCheck, Clipboard, Folder, Info, LoaderCircle, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useNavigate } from '@tanstack/react-router';
import {
  setupStateQueryKey, useCheckSetupLocation, useGetSetupState,
  useResumeSetup, useStartSetup, useUseExistingPlanningSpace,
} from '../api/setup';
import { healthQueryKey } from '../../settings/api/health';
import { startSetupSchema, setupLocationMax, setupNameMax } from '../api/validation';
import type { SetupLocationInaccessibleReason, SetupStateVO, StartSetupDTO } from '../types/setup';
import { ProblemError } from '../../../lib/http';
import type { ApiResponse } from '../../../types/api';
import { queryClient } from '../../../app/providers';
import { Brand } from '../../../components/common/Brand';
import { BusinessDateFields } from '../../../components/common/BusinessDateFields';
import { ContractFormFeedback } from '../../../components/common/ContractFormFeedback';
import { Feedback } from '../../../components/common/Feedback';

const inaccessibleLabels: Record<SetupLocationInaccessibleReason, string> = {
  PERMISSION_DENIED: '没有读取或写入权限。请检查权限，或改选其他目录。',
  NOT_A_DIRECTORY: '该路径指向文件。请选择一个目录。',
  IO_ERROR: '无法读取目录。请检查路径，或改选其他目录。',
};

const cloudProviders = {
  ICLOUD_DRIVE: 'iCloud Drive', DROPBOX: 'Dropbox', ONEDRIVE: 'OneDrive',
  GOOGLE_DRIVE: 'Google Drive', BOX: 'Box', OTHER: '云',
};

const setupDate = new Intl.DateTimeFormat('zh-CN', {
  month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

const stepLabels = {
  CHECK_LOCATION: '检查位置',
  CREATE_SPACE: '创建规划空间',
  MIGRATE_SCHEMA: '初始化数据结构',
  WRITE_INITIAL_CONFIG: '写入初始配置',
  BACKUP_DATABASE: '备份数据库',
  VERIFY_DATABASE: '校验数据库',
  REMOVE_BACKUP: '移除临时备份',
};

const stateLabels = { PENDING: '待开始', RUNNING: '进行中', DONE: '完成', FAILED: '失败', INTERRUPTED: '已中断' };

function stepLabel(step: keyof typeof stepLabels, upgrade: boolean) {
  return upgrade && step === 'MIGRATE_SCHEMA' ? '迁移数据结构' : stepLabels[step];
}

function StepList({ steps, upgrade = false }: { steps: SetupStateVO['steps']; upgrade?: boolean }) {
  return <ol className="details-list setup-steps">{steps.map(({ step, state }) => (
    <li className="row between" key={step} data-state={state}>
      <span className="row">
        {state === 'DONE' ? <CircleCheck size={16} aria-hidden="true" />
          : state === 'RUNNING' ? <LoaderCircle size={16} aria-hidden="true" />
          : state === 'FAILED' || state === 'INTERRUPTED' ? <CircleAlert size={16} aria-hidden="true" />
          : <span className="setup-step-empty" aria-hidden="true" />}
        {stepLabel(step, upgrade)}
      </span>
      <span className="setup-step-state">{stateLabels[state]}</span>
    </li>
  ))}</ol>;
}

function UpgradeNotice({ tone, title, children }: {
  tone: 'muted' | 'warning' | 'danger';
  title?: string;
  children: string;
}) {
  const Icon = tone === 'danger' ? CircleAlert : tone === 'warning' ? TriangleAlert : Info;
  return <div role={tone === 'danger' ? 'alert' : 'status'}
    className="setup-location-note setup-upgrade-notice" data-tone={tone}>
    <Icon size={16} aria-hidden="true" />
    <div>{title && <strong>{title}</strong>}<p>{children}</p></div>
  </div>;
}

function UpgradeProgress({ state, busy, error, onResume, onChange }: {
  state: SetupStateVO; busy: boolean; error: unknown; onResume: () => void; onChange: () => void;
}) {
  const [copyStatus, setCopyStatus] = useState('');
  const [now, setNow] = useState(Date.now);
  const running = state.status === 'IN_PROGRESS';
  const cleanup = state.failure?.code === 'BACKUP_REMOVAL_FAILED';
  const failed = state.status === 'FAILED';
  const recovery = state.failure?.recoveryFile;
  useEffect(() => {
    if (!running) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(interval);
  }, [running]);
  const duration = state.startedAt ? Math.max(0, Math.floor((now - Date.parse(state.startedAt)) / 1000)) : 0;
  const heading = running ? '正在升级规划空间' : cleanup ? '临时备份尚未清理'
    : failed ? '升级未完成' : '升级尚未完成';
  const badge = running ? '进行中' : cleanup ? '待清理' : failed ? '已停止' : '已中断';

  return <>
    <div className="setup-heading">
      <h1 className="page-title">{heading}</h1>
      {running && <p className="muted">正在升级 {state.location?.displayPath} 的数据库；完成后会自动进入今日日计划。</p>}
      {cleanup && <p className="muted">数据库已升级成功。清理完成前，规划空间暂不可用。</p>}
    </div>
    <section className="panel stack setup-existing">
      <div className="row between">
        <div className="row">
          <h2 className="section-title">升级进度</h2>
          <span className="setup-ready-badge" data-upgrade-state={cleanup ? 'CLEANUP' : state.status}>{badge}</span>
        </div>
        <span className="muted">{running ? `已用时 ${duration} 秒`
          : state.lastAttemptAt && `最近尝试 ${setupDate.format(new Date(state.lastAttemptAt))}`}</span>
      </div>
      <div className="setup-upgrade-progress" aria-hidden="true">
        {state.steps.map(({ step, state }) => <div key={step} data-state={state} />)}
      </div>
      <div className="row setup-upgrade-target muted"><Folder size={14} aria-hidden="true" />
        <span>位置</span><span>{state.location?.displayPath}</span><span>planloom.db</span>
      </div>
      <StepList steps={state.steps} upgrade />
      {running && <UpgradeNotice tone="muted">升级期间不能进行其他操作；可以关闭此页面，重新打开时会显示实际进度。</UpgradeNotice>}
      {!running && state.failure && <UpgradeNotice tone={cleanup ? 'warning' : 'danger'}
        title={cleanup ? '无法移除临时备份' : `第 ${state.steps.findIndex(step => step.step === state.failure?.step) + 1} 步「${stepLabel(state.failure.step, true)}」失败`}>
        {cleanup ? `${state.failure.detail ?? ''}也可以在访达中手动移除本次临时备份，再点「重试」核实。`
          : state.failure.detail ?? state.failure.code}
      </UpgradeNotice>}
      {!running && !failed && <UpgradeNotice tone="warning">升级已中断。继续前会核实已完成的步骤和恢复文件。</UpgradeNotice>}
      {recovery && <div className="row setup-upgrade-recovery">
        <span className="muted">{cleanup ? '临时备份' : '恢复文件'}</span>
        <p>{recovery.displayPath}</p>
        <button className="setup-location-link" type="button" onClick={async () => {
          try {
            await navigator.clipboard.writeText(recovery.path);
            setCopyStatus('已复制');
          } catch {
            setCopyStatus('复制失败，请手动复制路径。');
          }
        }}><Clipboard size={14} aria-hidden="true" />复制路径</button>
        {copyStatus && <span role="status">{copyStatus}</span>}
      </div>}
    </section>
    <Feedback error={error} />
    {!running && state.location && <div className="row setup-upgrade-actions">
      <p className="muted">{cleanup ? '重试只继续清理临时备份。' : '继续前会重新检查位置与数据库版本。'}</p>
      {!cleanup && <button className="button-secondary" onClick={onChange} disabled={busy}>更换位置</button>}
      <button className="button-primary" onClick={onResume} disabled={busy}>{failed ? '重试' : '继续升级'}</button>
    </div>}
  </>;
}

export function SetupPage() {
  const navigate = useNavigate();
  const stateQuery = useGetSetupState();
  const state = stateQuery.data?.data.data;
  useEffect(() => {
    if (state?.status === 'COMPLETED') {
      void queryClient.invalidateQueries({ queryKey: healthQueryKey }).then(() => navigate({ href: '/day', replace: true }));
    }
  }, [state?.status, navigate]);
  return <div className="setup-shell"><main className="setup-frame stack">
    <Brand />
    {state && state.status !== 'COMPLETED' && <SetupForm state={state} />}
    {(!state || state.status === 'COMPLETED') && (stateQuery.isError
      ? <Feedback error={stateQuery.error} retry={() => void stateQuery.refetch()} />
      : <p role="status">正在读取初始化状态…</p>)}
  </main></div>;
}

function SetupForm({ state }: { state: SetupStateVO }) {
  const fields = useForm<StartSetupDTO>({
    resolver: zodResolver(startSetupSchema),
    defaultValues: {
      name: state.name ?? '我的规划空间',
      location: state.location?.displayPath ?? state.defaults.location.displayPath,
      zoneId: state.defaults.localZoneId,
      boundaryTime: state.defaults.boundaryTime,
    },
  });
  const form = fields.watch();
  const [editingLocation, setEditingLocation] = useState(false);
  const [checkedPath, setCheckedPath] = useState(form.location);
  const [reviewExisting, setReviewExisting] = useState(true);
  const progressing = state.status === 'IN_PROGRESS';
  const recoverable = state.status === 'INTERRUPTED' || state.status === 'FAILED';

  useEffect(() => {
    if (form.location === checkedPath) return;
    const timeout = window.setTimeout(() => {
      setCheckedPath(form.location);
      setReviewExisting(true);
    }, 250);
    return () => window.clearTimeout(timeout);
  }, [form.location, checkedPath]);

  const check = useCheckSetupLocation(checkedPath,
    checkedPath.trim() !== '' && checkedPath === form.location && !progressing && (!recoverable || editingLocation));

  const location = checkedPath === form.location ? check.data?.data.data : undefined;
  const checked = location && !check.isFetching;
  const start = useStartSetup();
  const resume = useResumeSetup();
  const adopt = useUseExistingPlanningSpace();
  const busy = start.isPending || resume.isPending || adopt.isPending;
  const actionError = start.error ?? resume.error ?? adopt.error;

  function resetActions() {
    start.reset();
    resume.reset();
    adopt.reset();
  }

  function update(key: keyof StartSetupDTO, value: string) {
    fields.setValue(key, value, { shouldDirty: true });
    fields.clearErrors(key);
    resetActions();
  }

  function onProgress(response: ApiResponse<SetupStateVO>) {
    setEditingLocation(false);
    queryClient.setQueryData(setupStateQueryKey, response);
  }

  function changeLocation() {
    setEditingLocation(true);
    setReviewExisting(false);
  }

  if (progressing || (recoverable && !editingLocation)) {
    if (state.kind === 'UPGRADE_EXISTING') {
      return <UpgradeProgress state={state} busy={busy} error={actionError} onChange={changeLocation}
        onResume={() => {
          if (state.location) resume.mutate({ location: state.location.path }, { onSuccess: onProgress });
        }} />;
    }
    const stopped = state.status === 'FAILED';
    return <>
      <div className="setup-heading">
        <h1 className="page-title">{progressing ? '正在初始化规划空间' : stopped ? '初始化未完成' : '初始化尚未完成'}</h1>
        <p className="muted">{progressing ? `正在 ${state.location?.displayPath ?? ''} 创建规划空间，完成后会自动进入今日日计划。`
          : '已完成的步骤与文件会保留，可以从中断处继续。'}</p>
      </div>
      <section className="panel stack setup-existing">
        <div className="row">
          <h2 className="section-title">初始化进度</h2>
          <span className="setup-ready-badge">{progressing ? '进行中' : '已停止'}</span>
        </div>
        <dl className="details-list"><div><dt>位置</dt><dd>{state.location?.displayPath}</dd></div></dl>
        <StepList steps={state.steps} />
        {state.failure && <Feedback>
          <strong>{stepLabels[state.failure.step]}失败</strong>
          <p>{state.failure.detail ?? state.failure.code}</p>
        </Feedback>}
        <p className="muted">{progressing
          ? '初始化在本地进行，可以关闭此页面，重新打开时会显示实际进度。'
          : '重试不会重复已完成的步骤。'}</p>
      </section>
      <Feedback error={actionError} />
      {!progressing && state.location && <div className="row justify-end">
        <button className="button-secondary" onClick={changeLocation} disabled={busy}>更换位置</button>
        <button className="button-primary" onClick={() => resume.mutate({ location: state.location!.path }, { onSuccess: onProgress })} disabled={busy}>
          {stopped ? '重试' : '继续初始化'}
        </button>
      </div>}
    </>;
  }

  if (reviewExisting && checked && location.status === 'EXISTING_SPACE' && location.existingSpace) {
    const existing = location.existingSpace;
    const usable = existing.schemaCompatibility === 'CURRENT';
    const needsUpgrade = existing.schemaCompatibility === 'UPGRADE_REQUIRED';
    const newer = existing.schemaCompatibility === 'NEWER_THAN_APP';
    const canUse = usable || needsUpgrade;
    const unreadable = existing.schemaCompatibility === 'UNREADABLE';
    const title = usable ? '检测到已有规划空间' : needsUpgrade ? '已有规划空间需要升级'
      : newer ? '规划空间版本过新' : '无法读取已有规划空间';
    return <>
      <div className="setup-heading">
        <h1 className="page-title">{title}</h1>
        {usable && <p className="muted">继续使用会保留已有数据。</p>}
        {newer && <p className="muted">该位置的规划空间由更新版本的 Planloom 创建，当前程序无法使用。</p>}
        {unreadable && <p className="muted">该位置有 Planloom 数据库，但无法确认它的版本。</p>}
      </div>
      <section className="panel stack setup-existing">
        <div className="row between">
          <div className="row">
            <h2 className="section-title">已有规划空间</h2>
            <span className="setup-ready-badge" data-upgrade-state={usable ? undefined : needsUpgrade ? 'CLEANUP' : 'FAILED'}>
              {usable ? '已初始化' : needsUpgrade ? '需要升级' : newer ? '版本过新' : '无法读取'}
            </span>
          </div>
          {!unreadable && <span className="muted">初始化完成于 {setupDate.format(new Date(existing.setupCompletedAt))}</span>}
        </div>
        <dl className="details-list">
          {!unreadable && <div><dt>名称</dt><dd>{existing.name}</dd></div>}
          <div><dt>位置</dt><dd>{location.location.displayPath}</dd></div>
          <div><dt>数据库</dt><dd>{existing.database.displayPath}</dd></div>
          {usable
            ? <div><dt>最近使用</dt><dd>{existing.lastUsedAt ? setupDate.format(new Date(existing.lastUsedAt)) : '暂无记录'}</dd></div>
            : <div><dt>数据库版本</dt><dd>{existing.schemaVersion
              ? `${existing.schemaVersion}（本程序${newer ? '最高支持 ' : ' '}${existing.appSchemaVersion}）` : '无法确认'}</dd></div>}
        </dl>
        {usable && <p className="muted">继续后进入今日日计划。</p>}
        {needsUpgrade && <UpgradeNotice tone="warning"
          title={`将把数据库从版本 ${existing.schemaVersion} 升级到 ${existing.appSchemaVersion}`}>
          升级会修改数据库结构，完成后不能撤销。升级前先生成临时备份并校验，升级后检查完整性，成功后移除备份。迁移失败时保留升级前的临时备份。升级期间不能进行其他操作。
        </UpgradeNotice>}
        {newer && <UpgradeNotice tone="danger" title="请先升级 Planloom">
          更新 Planloom 后重新选择该位置，或改用其他位置。
        </UpgradeNotice>}
        {unreadable && <UpgradeNotice tone="danger" title="数据库无法识别">
          迁移历史与本程序不一致，或文件已损坏。可以改用其他位置，或从你自己的备份恢复后重新选择。
        </UpgradeNotice>}
        {location.cloudSync.state !== 'NONE' && <Feedback>此位置可能由云服务同步，数据库文件可能因同步冲突而损坏。</Feedback>}
      </section>
      <Feedback error={actionError} />
      <div className="row justify-end">
        <button className="button-secondary" onClick={changeLocation} disabled={busy}>更换位置</button>
        <button className="button-primary" disabled={busy || !canUse} onClick={() => {
          const confirmedUpgrade = needsUpgrade && existing.schemaVersion
            ? { fromSchemaVersion: existing.schemaVersion, toSchemaVersion: existing.appSchemaVersion } : undefined;
          adopt.mutate({ location: location.location.path, confirmedUpgrade }, {
            onSuccess: onProgress,
            onError: error => {
              if (error instanceof ProblemError && error.problem.code === 'SETUP_LOCATION_CHANGED') {
                void check.refetch();
              }
            },
          });
        }}>{needsUpgrade ? '确认升级并使用' : '继续使用'}</button>
      </div>
    </>;
  }

  if (reviewExisting && checked && location.status === 'INTERRUPTED_SETUP' && location.interruptedSetup) {
    const upgrade = location.interruptedSetup.kind === 'UPGRADE_EXISTING';
    return <>
      <h1 className="page-title">{upgrade ? '升级尚未完成' : '初始化尚未完成'}</h1>
      <section className="panel stack setup-existing">
        <div className="row between">
          <div className="row">
            <h2 className="section-title">{upgrade ? '未完成的升级' : '未完成的初始化'}</h2>
            <span className="setup-ready-badge">已完成 {location.interruptedSetup.steps.filter(step => step.state === 'DONE').length} / {location.interruptedSetup.steps.length} 步</span>
          </div>
          <span className="muted">最近尝试 {setupDate.format(new Date(location.interruptedSetup.lastAttemptAt))}</span>
        </div>
        <dl className="details-list">
          <div><dt>名称</dt><dd>{location.interruptedSetup.name}</dd></div>
          <div><dt>位置</dt><dd>{location.location.displayPath}</dd></div>
        </dl>
        <StepList steps={location.interruptedSetup.steps} upgrade={upgrade} />
        <p className="muted">{upgrade ? '继续前会核实已完成的步骤和恢复文件。' : '继续初始化会从中断的步骤开始。已完成的数据会保留。'}</p>
      </section>
      <Feedback error={actionError} />
      <div className="row justify-end">
        <button className="button-secondary" onClick={changeLocation} disabled={busy}>更换位置</button>
        <button className="button-primary" onClick={() => resume.mutate({ location: location.location.path }, { onSuccess: onProgress })} disabled={busy}>{upgrade ? '继续升级' : '继续初始化'}</button>
      </div>
    </>;
  }

  return <>
    <div className="setup-heading">
      <h1 className="page-title">初始化规划空间</h1>
      <p className="muted">初始化在本机进行，不会启动 AI 规划，也不会预置目标或任务。</p>
    </div>
    <form className="stack" onSubmit={fields.handleSubmit((values) => {
      if (checked && location.status === 'EMPTY' && !busy && form.location === values.location) {
        start.mutate({ ...values, location: location.location.path }, { onSuccess: onProgress });
      }
    })}>
      <section className="panel stack">
        <h2 className="section-title">规划空间</h2>
        <div className="setup-location-fields">
        <label className="field"><span>名称</span>
          <input {...fields.register('name', { onChange: resetActions })} maxLength={setupNameMax}
            aria-invalid={!!fields.formState.errors.name} required disabled={busy} />
        </label>
        <div className="setup-path-field">
          <label className="field"><span>位置</span>
            <input {...fields.register('location', { onChange: resetActions })} maxLength={setupLocationMax}
              aria-invalid={!!fields.formState.errors.location || !!checked && ['INACCESSIBLE', 'NOT_PLANNING_SPACE'].includes(location.status)} required disabled={busy} />
          </label>
          {form.location !== state.defaults.location.displayPath && <button type="button" className="setup-location-link" onClick={() => {
            update('location', state.defaults.location.displayPath);
            setReviewExisting(true);
          }} disabled={busy}>使用默认位置</button>}
        </div>
        </div>
        {form.location.trim() && !checked && !check.isError && <div role="status" className="setup-location-note setup-checking">
          <div className="row"><LoaderCircle size={14} aria-hidden="true" /><span>正在检查该位置…</span></div>
          <small>检查完成后才能创建</small>
        </div>}
        <Feedback error={check.error} retry={check.isError ? () => void check.refetch() : undefined} />
        {checked && location.status === 'EMPTY' && <p role="status" className="setup-location-ok"><CircleCheck size={14} aria-hidden="true" />该位置为空，将新建规划空间</p>}
        {checked && location.status === 'INACCESSIBLE' && <div role="alert" className="setup-location-note setup-location-error">
          <div className="row"><CircleAlert size={14} aria-hidden="true" /><strong>无法访问该位置</strong></div>
          <p>{location.inaccessibleReason ? inaccessibleLabels[location.inaccessibleReason] : '请检查路径，或改选其他目录。'}</p>
        </div>}
        {checked && location.status === 'NOT_PLANNING_SPACE' && <div role="alert" className="setup-location-note setup-location-error">
          <div className="row"><CircleAlert size={14} aria-hidden="true" /><strong>该位置不能使用</strong></div>
          <p>此目录已有其他文件，不是 Planloom 规划空间。请选择空目录，或在本目录下新建子目录。</p>
          {location.suggestedSubdirectory && <div className="row">
            <button type="button" className="setup-location-link" onClick={() => update('location', location.suggestedSubdirectory!.displayPath)}>新建子目录 Planloom</button>
            <small>将改为 {location.suggestedSubdirectory.displayPath}</small>
          </div>}
        </div>}
        {checked && location.status === 'EMPTY' && location.cloudSync.state !== 'NONE' && <div role="status" className="setup-location-note setup-location-warning">
          <div className="row"><TriangleAlert size={14} aria-hidden="true" /><strong>
            {location.cloudSync.state === 'SYNCED' && location.cloudSync.provider
              ? '该位置位于 ' + cloudProviders[location.cloudSync.provider] + ' 同步目录'
              : '该位置可能由云服务同步'}
          </strong></div>
          <p>数据库文件可能因同步冲突损坏，快照文件也会随之同步。建议改用其他目录。</p>
        </div>}
      </section>
      <section className="panel stack">
        <h2 className="section-title">基本偏好</h2>
        <BusinessDateFields zoneId={form.zoneId} boundaryTime={form.boundaryTime}
          onZone={(value) => update('zoneId', value)} onBoundary={(value) => update('boundaryTime', value)} disabled={busy}
          invalidZone={!!fields.formState.errors.zoneId} invalidBoundary={!!fields.formState.errors.boundaryTime} />
        <div className="row between border-t border-divider pt-3">
          <p className="setup-schedule-state"><CalendarClock size={14} aria-hidden="true" />作息 <span className="muted">未配置</span></p>
          <p className="muted setup-schedule-hint">创建后到「作息」配置周模板与例外</p>
        </div>
        <p className="muted setup-prefs-note">{form.boundaryTime === '00:00'
          ? '日界 00:00，业务日期按当地日历日期划分。'
          : `${form.zoneId === state.defaults.localZoneId ? '业务时区默认取本机时区；' : ''}日界 ${form.boundaryTime} 表示 00:00–${String(Number(form.boundaryTime.slice(0, 2)) - 1).padStart(2, '0')}:59 归前一个业务日。`}</p>
      </section>
      <Feedback error={actionError} />
      <ContractFormFeedback errors={fields.formState.errors} labels={{ name: '名称', location: '位置', zoneId: '业务时区', boundaryTime: '日界' }} />
      <div className="row justify-end">
        <button type="submit" className="button-primary" disabled={busy || !checked || location.status !== 'EMPTY'}>确认创建</button>
      </div>
    </form>
  </>;
}
