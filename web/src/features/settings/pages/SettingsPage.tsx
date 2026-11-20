import { ChevronDown, ChevronRight } from 'lucide-react';
import { useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link } from '@tanstack/react-router';
import { useMutation } from '@tanstack/react-query';
import {
  getGetBusinessDaySettingsQueryKey, previewBusinessDayChange,
  updateBusinessDaySettings, useGetBusinessDaySettings, useGetPlanningSpace,
} from '../../../api/generated/endpoints';
import { PreviewBusinessDayChangeBody, UpdateBusinessDaySettingsBody } from '../../../api/generated/validation';
import type { BusinessDaySettingsVO, BusinessDayChangeBlockReason, LocalPath, PreviewBusinessDayChangeDTO, BusinessDayIntervalVO, UpdateBusinessDaySettingsDTO } from '../../../api/generated/model';
import { queryClient } from '../../../app/providers';
import { BusinessDateFields } from '../../../components/common/BusinessDateFields';
import { ContractFormFeedback } from '../../../components/common/ContractFormFeedback';
import { Dialog } from '../../../components/common/Dialog';
import { Feedback } from '../../../components/common/Feedback';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { ProblemError } from '../../../lib/http';
import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { Route, type SettingsCategory } from '../../../routes/settings';

const dateFormatter = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', timeZone: 'UTC' });

const categories: Record<SettingsCategory, string> = {
  'business-day': '业务日期', 'local-service': '本地服务', 'data-snapshot': '数据与快照', ai: 'AI 集成',
};

const blockLabels: Record<BusinessDayChangeBlockReason, string> = {
  SCHEDULED_CHANGE_EXISTS: '已有待生效的修改。',
  NO_CHANGE: '新设置与届时适用的配置相同。',
  SCHEDULE_EXCEPTION_INVALID: '部分作息例外无法按新设置衔接。',
  INVALID_INTERVAL: '新设置没有连续、有效的业务日区间。',
};

export function SettingsPage() {
  const { category = 'business-day' } = Route.useSearch();
  const content = useRef<HTMLElement>(null);
  return <main className="page-frame settings-frame stack">
    <h1 className="page-title">设置</h1>
    <div className="settings-grid">
      <nav className="sticky-sidebar settings-nav" aria-label="设置分类">
        {Object.entries(categories).map(([key, title]) => <Link key={key} to="/settings"
          search={{ category: key as SettingsCategory }} aria-current={key === category ? 'page' : undefined}
          onClick={(event) => { if (event.detail === 0) requestAnimationFrame(() => content.current?.focus()); }}>
          {title}{key === category && <ChevronRight size={14} aria-hidden="true" />}
        </Link>)}
      </nav>
      <section ref={content} tabIndex={-1} aria-label={categories[category]} className="stack">
        {category === 'business-day' && <BusinessDayPanel />}
        {category === 'data-snapshot' && <PlanningSpacePanel />}
        {category === 'local-service' && <h2 className="section-title">本地服务</h2>}
        {category === 'ai' && <h2 className="section-title">AI 集成</h2>}
      </section>
    </div>
  </main>;
}

function BusinessDayPanel() {
  const read = useGetBusinessDaySettings();
  const [changing, setChanging] = useState(false);
  const [saved, setSaved] = useState(false);
  const data = read.data?.data.data;
  return <>
    {read.isPending && <p role="status">正在读取业务日期…</p>}
    <Feedback error={read.error} retry={read.isError ? () => void read.refetch() : undefined}
      >{read.isError && data ? '保留上次读取的业务日期配置。' : null}</Feedback>
    {data && <>
      <h2 className="section-title" aria-label="业务日界与业务时区">业务日期</h2>
      <section className="panel stack settings-panel">
      <dl className="details-list">
        <div><dt>日界</dt><dd className="row between">{data.current.boundaryTime}
          {(data.allowedActions.includes('CHANGE') || data.blockedActions.some(({ action }) => action === 'CHANGE')) &&
            <button className="button-secondary" onClick={() => { setChanging(true); setSaved(false); }}
              disabled={!data.allowedActions.includes('CHANGE')}>修改日界与时区</button>}
        </dd></div>
        <div><dt>业务时区</dt><dd>{data.current.zoneId}（{data.current.zoneDisplayName.split(' · ')[0]}）</dd></div>
        <div><dt>当前业务日</dt><dd>{intervalText(data.currentBusinessDay, data.current.zoneId)}</dd></div>
        <div><dt>生效日期</dt><dd>
          <details className="settings-effective-row">
            <summary>
              <time dateTime={data.current.effectiveFromDate}>{dateFormatter.format(new Date(data.current.effectiveFromDate + 'T00:00:00Z'))}</time>
              <span className="settings-history-label">查看配置历史 <ChevronDown size={14} aria-hidden="true" /></span>
            </summary>
            <div className="settings-history-list">
              <p>下一业务日　{intervalText(data.nextBusinessDay,
                data.scheduled?.effectiveFromDate === data.nextBusinessDay.businessDate ? data.scheduled.zoneId : data.current.zoneId)}</p>
              <ul>{data.history.map((entry) => <li key={entry.effectiveFromDate}>{entry.effectiveFromDate} 起生效 · {entry.zoneId} · {entry.boundaryTime}</li>)}</ul>
            </div>
          </details>
        </dd></div>
      </dl>
      {data.scheduled && <Feedback>已安排修改。{data.scheduled.effectiveFromDate} 起使用 {data.scheduled.zoneId}，日界 {data.scheduled.boundaryTime}。</Feedback>}
      {saved && <p role="status">已安排修改</p>}
      {changing && <BusinessDayDialog current={data.current} readLatest={() => read.refetch({ throwOnError: true, cancelRefetch: false })} close={() => setChanging(false)} saved={() => {
        setChanging(false);
        setSaved(true);
      }} />}
      </section>
    </>}
  </>;
}

function BusinessDayDialog({ current, close, saved, readLatest }: {
  current: BusinessDaySettingsVO['current']; close: () => void; saved: () => void; readLatest: () => Promise<unknown>;
}) {
  const fields = useForm<PreviewBusinessDayChangeDTO>({
    resolver: zodResolver(PreviewBusinessDayChangeBody),
    defaultValues: { boundaryTime: current.boundaryTime, zoneId: current.zoneId },
  });
  const { boundaryTime, zoneId } = fields.watch();
  const [mustPreview, setMustPreview] = useState(false);
  const recovery = useWriteReadBack(readLatest);
  const key = useIdempotencyKey();
  const preview = useMutation({ mutationFn: (payload: PreviewBusinessDayChangeDTO) => previewBusinessDayChange(payload) });
  const confirm = useMutation({
    mutationFn: (payload: UpdateBusinessDaySettingsDTO) =>
      updateBusinessDaySettings(UpdateBusinessDaySettingsBody.parse(payload), key.headers(payload)),
    onSuccess: async (response) => {
      queryClient.setQueryData(getGetBusinessDaySettingsQueryKey(), response);
      await queryClient.invalidateQueries({ queryKey: getGetBusinessDaySettingsQueryKey() });
      saved();
    },
    onError: (error) => {
      if (error instanceof ProblemError && error.problem.code === 'PREVIEW_OUTDATED') setMustPreview(true);
      recovery.requireFor(error);
    },
  });
  const result = preview.data?.data.data;
  const retry = isUncertainWrite(confirm.error) ? confirm.variables : undefined;
  const busy = preview.isPending || confirm.isPending || recovery.reading;
  function changed(field: keyof PreviewBusinessDayChangeDTO, value: string) {
    fields.setValue(field, value, { shouldDirty: true });
    fields.clearErrors(field);
    preview.reset();
    confirm.reset();
    setMustPreview(false);
  }
  return <Dialog title="修改业务日界与业务时区" close={close} busy={busy}>
    <BusinessDateFields zoneId={zoneId} boundaryTime={boundaryTime} disabled={busy || !!retry}
      onZone={(value) => changed('zoneId', value)}
      onBoundary={(value) => changed('boundaryTime', value)}
      invalidZone={!!fields.formState.errors.zoneId}
      invalidBoundary={!!fields.formState.errors.boundaryTime} />
    {result && <div className="stack">
      <p>{result.current.zoneId} · {result.current.boundaryTime} → {result.proposed.zoneId} · {result.proposed.boundaryTime}</p>
      {result.effectiveFromDate && <p>生效日期　{result.effectiveFromDate}</p>}
      {result.transitionDay && <p>过渡日　{result.transitionDay.startAt} – {result.transitionDay.endAt}（{result.transitionDay.durationMinutes} 分钟）</p>}
      {result.delay && <p>{result.delay.reason === 'BUSINESS_DAY_FIXED'
        ? `${result.delay.lastFixedDate} 的业务日已固化，生效日期延后。` : '当前业务日已开始。'}</p>}
      {result.blockingReasons.map((reason) => <Feedback key={reason}>{blockLabels[reason]}</Feedback>)}
      {result.affectedExceptions.length > 0 && <div><strong>受影响的作息例外</strong><ul>
        {result.affectedExceptions.map((entry) => <li key={entry.scheduleExceptionId}>
          {entry.businessDate} · {entry.valid ? '可以衔接' : entry.issues.map((issue) => [issue.kind, issue.start, issue.end].filter(Boolean).join(' ')).join('、')}
        </li>)}
      </ul></div>}
    </div>}
    <ContractFormFeedback errors={fields.formState.errors} labels={{ zoneId: '业务时区', boundaryTime: '日界' }} />
    <Feedback error={preview.error ?? confirm.error} />
    <Feedback error={recovery.error} />
    {recovery.required && <button className="button-secondary" disabled={recovery.reading}
      onClick={() => void recovery.read()}>读回当前配置</button>}
    <div className="row justify-end">
      <button className="button-secondary" disabled={busy} onClick={close}>取消</button>
      <button className="button-secondary" disabled={busy || !!retry || !zoneId || !boundaryTime.endsWith(':00')}
        onClick={() => void fields.handleSubmit((payload) => {
          confirm.reset();
          setMustPreview(false);
          preview.mutate(payload);
        })()}>
        {result ? '重新预览' : '预览生效'}
      </button>
      <button className="button-primary" disabled={busy || recovery.required || mustPreview || (!retry && !result?.applicable)}
        onClick={() => {
          if (retry) confirm.mutate(retry);
          else if (result) confirm.mutate({ boundaryTime, zoneId, previewBasis: result.previewBasis });
        }}>{retry ? '按原请求重试' : '确认安排修改'}</button>
    </div>
  </Dialog>;
}

function PathRow({ label, value }: { label: string; value: LocalPath }) {
  const [status, setStatus] = useState('');
  return <div><dt>{label}</dt><dd className="row between">
    <span>{value.displayPath}</span>
    <button className="button-secondary" aria-label={`复制${label}`} onClick={async () => {
      try { await navigator.clipboard.writeText(value.path); setStatus('已复制'); }
      catch { setStatus('复制失败'); }
    }}>复制</button>
    {status && <span role="status">{status}</span>}
  </dd></div>;
}

function PlanningSpacePanel() {
  const read = useGetPlanningSpace();
  const data = read.data?.data.data;
  return <>
    {read.isPending && <p role="status">正在读取规划空间…</p>}
    <Feedback error={read.error} retry={read.isError ? () => void read.refetch() : undefined}
      >{read.isError && data ? '保留上次读取的规划空间。' : null}</Feedback>
    {data && <section className="panel stack">
      <div className="row between"><h2 className="section-title">规划空间</h2><span className="muted">仅本机</span></div>
      <dl className="details-list">
        <div><dt>名称</dt><dd>{data.name}</dd></div>
        <PathRow label="规划空间位置" value={data.location} />
      </dl>
      {data.cloudSync.state !== 'NONE' && <Feedback>规划空间位置可能参与云同步，数据库文件可能因同步冲突而损坏。</Feedback>}
      <details>
        <summary>查看数据路径</summary>
        <dl className="details-list">
          <PathRow label="数据库文件" value={data.database} />
          <PathRow label="应用目录" value={data.appDirectory} />
          <PathRow label="日志目录" value={data.logDirectory} />
        </dl>
      </details>
    </section>}
  </>;
}

function intervalText(interval: BusinessDayIntervalVO, zoneId: string) {
  const format = new Intl.DateTimeFormat('zh-CN', {
    timeZone: zoneId,
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  return format.format(new Date(interval.startAt)) + ' – ' + format.format(new Date(interval.endAt));
}
