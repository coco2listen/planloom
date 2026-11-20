import { CalendarClock, CircleCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import {
  checkSetupLocation, getGetHealthQueryKey, getGetSetupStateQueryKey, useGetSetupState,
  useResumeSetup, useStartSetup, useUseExistingPlanningSpace,
} from '../../../api/generated/endpoints';
import { StartSetupBody as startSetupSchema, startSetupDTOLocationMax, startSetupDTONameMax } from '../../../api/generated/validation';
import type { SetupStateVO, StartSetupDTO } from '../../../api/generated/model';
import { queryClient } from '../../../app/providers';
import { Brand } from '../../../components/common/Brand';
import { BusinessDateFields } from '../../../components/common/BusinessDateFields';
import { ContractFormFeedback } from '../../../components/common/ContractFormFeedback';
import { Feedback } from '../../../components/common/Feedback';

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

function StepList({ steps }: { steps: SetupStateVO['steps'] }) {
  return <ol className="details-list">{steps.map(({ step, state }) => (
    <li className="row between border-t border-divider py-2" key={step}><span>{stepLabels[step]}</span><span className="muted">{stateLabels[state]}</span></li>
  ))}</ol>;
}

export function SetupPage() {
  const navigate = useNavigate();
  const stateQuery = useGetSetupState({ query: {
    refetchInterval: (query) => query.state.data?.data.data.status === 'IN_PROGRESS' ? 700 : false,
  } });
  const state = stateQuery.data?.data.data;
  useEffect(() => {
    if (state?.status === 'COMPLETED') {
      void queryClient.invalidateQueries({ queryKey: getGetHealthQueryKey() }).then(() => navigate({ href: '/day', replace: true }));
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

  const check = useQuery({
    queryKey: ['/api/setup/location-check', checkedPath],
    queryFn: ({ signal }) => checkSetupLocation({ location: checkedPath }, { signal }),
    enabled: checkedPath.trim() !== '' && checkedPath === form.location && !progressing && (!recoverable || editingLocation),
  });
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

  function onProgress(response: { data: { data: SetupStateVO } }) {
    setEditingLocation(false);
    queryClient.setQueryData(getGetSetupStateQueryKey(), response);
  }

  function changeLocation() {
    setEditingLocation(true);
    setReviewExisting(false);
  }

  if (progressing || (recoverable && !editingLocation)) {
    const stopped = state.status === 'FAILED';
    return <>
      <h1 className="page-title">{progressing ? '正在初始化规划空间' : stopped ? '初始化未完成' : '初始化尚未完成'}</h1>
      <p className="muted">{progressing ? '完成后会自动进入今日日计划。' : '已完成的步骤与文件会保留，可以从中断处继续。'}</p>
      <section className="panel stack">
        <h2 className="section-title">初始化进度</h2>
        <p>位置　{state.location?.displayPath}</p>
        <StepList steps={state.steps} />
        {state.failure && <Feedback>{stepLabels[state.failure.step]}失败。{state.failure.detail ?? state.failure.code}</Feedback>}
      </section>
      <Feedback error={actionError} />
      {!progressing && state.location && <div className="row justify-end">
        <button className="button-secondary" onClick={changeLocation} disabled={busy}>更换位置</button>
        <button className="button-primary" onClick={() => resume.mutate({ data: { location: state.location!.path } }, { onSuccess: onProgress })} disabled={busy}>
          {stopped ? '重试' : '继续初始化'}
        </button>
      </div>}
    </>;
  }

  if (reviewExisting && checked && location.status === 'EXISTING_SPACE' && location.existingSpace) {
    const existing = location.existingSpace;
    const usable = existing.schemaCompatibility === 'CURRENT';
    return <>
      <h1 className="page-title">{usable ? '检测到已有规划空间' : '无法继续使用已有规划空间'}</h1>
      <section className="panel stack">
        <h2 className="section-title">已有规划空间</h2>
        <dl className="details-list">
          <div><dt>名称</dt><dd>{existing.name}</dd></div>
          <div><dt>位置</dt><dd>{location.location.displayPath}</dd></div>
          <div><dt>数据库</dt><dd>{existing.database.displayPath}</dd></div>
          <div><dt>数据库版本</dt><dd>{existing.schemaVersion ?? '无法确认'}</dd></div>
        </dl>
        {!usable && <Feedback>{existing.schemaCompatibility === 'UNREADABLE' ? '无法读取已有规划空间。' : '该规划空间的数据库版本与当前程序不兼容。'}</Feedback>}
        {location.cloudSync.state !== 'NONE' && <Feedback>此位置可能由云服务同步，数据库文件可能因同步冲突而损坏。</Feedback>}
      </section>
      <Feedback error={actionError} />
      <div className="row justify-end">
        <button className="button-secondary" onClick={changeLocation} disabled={busy}>更换位置</button>
        <button className="button-primary" disabled={!usable || busy}
          onClick={() => adopt.mutate({ data: { location: location.location.path } }, { onSuccess: onProgress })}>继续使用</button>
      </div>
    </>;
  }

  if (reviewExisting && checked && location.status === 'INTERRUPTED_SETUP' && location.interruptedSetup) {
    return <>
      <h1 className="page-title">初始化尚未完成</h1>
      <p className="muted">已完成的步骤与文件会保留，可以从中断处继续。</p>
      <section className="panel stack">
        <h2 className="section-title">未完成的初始化</h2>
        <p>名称　{location.interruptedSetup.name}</p>
        <p>位置　{location.location.displayPath}</p>
        <StepList steps={location.interruptedSetup.steps} />
      </section>
      <Feedback error={actionError} />
      <div className="row justify-end">
        <button className="button-secondary" onClick={changeLocation} disabled={busy}>更换位置</button>
        <button className="button-primary" onClick={() => resume.mutate({ data: { location: location.location.path } }, { onSuccess: onProgress })} disabled={busy}>继续初始化</button>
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
        start.mutate({ data: { ...values, location: location.location.path } }, { onSuccess: onProgress });
      }
    })}>
      <section className="panel stack">
        <h2 className="section-title">规划空间</h2>
        <div className="setup-location-fields">
        <label className="field"><span>名称</span>
          <input {...fields.register('name', { onChange: resetActions })} maxLength={startSetupDTONameMax}
            aria-invalid={!!fields.formState.errors.name} required disabled={busy} />
        </label>
        <label className="field"><span>位置</span>
          <input {...fields.register('location', { onChange: resetActions })} maxLength={startSetupDTOLocationMax}
            aria-invalid={!!fields.formState.errors.location} required disabled={busy} />
        </label>
        </div>
        {form.location !== state.defaults.location.displayPath && <div><button type="button" className="button-secondary" onClick={() => {
          update('location', state.defaults.location.displayPath);
          setReviewExisting(true);
        }} disabled={busy}>使用默认位置</button></div>}
        {form.location.trim() && !checked && !check.isError && <p role="status">正在检查该位置…</p>}
        <Feedback error={check.error} retry={check.isError ? () => void check.refetch() : undefined} />
        {location?.status === 'EMPTY' && <p role="status" className="setup-location-ok"><CircleCheck size={14} aria-hidden="true" />该位置为空，将新建规划空间</p>}
        {location?.status === 'INACCESSIBLE' && <Feedback>无法访问该位置。请检查路径或改选其他目录。</Feedback>}
        {location?.status === 'NOT_PLANNING_SPACE' && <Feedback>
          <p>此目录已有其他文件，请选择空目录。</p>
          {location.suggestedSubdirectory && <button type="button" className="button-secondary" onClick={() => update('location', location.suggestedSubdirectory!.path)}>新建子目录 Planloom</button>}
        </Feedback>}
        {location && location.cloudSync.state !== 'NONE' && <Feedback>此位置可能由云服务同步，数据库文件可能因同步冲突而损坏。</Feedback>}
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
