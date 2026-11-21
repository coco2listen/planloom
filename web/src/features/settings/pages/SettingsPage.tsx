import { ArrowRight, ChevronDown, ChevronRight, Copy, Info, TriangleAlert } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link } from '@tanstack/react-router';
import { useMutation } from '@tanstack/react-query';
import {
  businessDaySettingsQueryKey, previewBusinessDayChange, updateBusinessDaySettings, useGetBusinessDaySettings,
} from '../api/settings';
import { useGetHealth } from '../api/health';
import { IntegrationPanel } from '../../integration/components/IntegrationPanel';
import { previewBusinessDayChangeSchema, updateBusinessDaySettingsSchema } from '../api/validation';
import type {
  BusinessDaySettingsVO, BusinessDayChangeBlockReason, PreviewBusinessDayChangeDTO, BusinessDayIntervalVO, UpdateBusinessDaySettingsDTO,
} from '../types/settings';
import { useGetPlanningSpace } from '../../setup/api/setup';
import type { LocalPath } from '../../setup/types/setup';
import { queryClient } from '../../../app/providers';
import { BusinessDateFields } from '../../../components/common/BusinessDateFields';
import { ContractFormFeedback } from '../../../components/common/ContractFormFeedback';
import { Dialog } from '../../../components/common/Dialog';
import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { Feedback } from '../../../components/common/Feedback';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { ProblemError } from '../../../lib/http';
import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { Route, type SettingsCategory } from '../../../routes/settings';
import './SettingsPage.css';

const dateFormatter = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', timeZone: 'UTC' });

const effectiveLabel = (date: string) => dateFormatter.format(new Date(date + 'T00:00:00Z'));
const weekdayFormatter = new Intl.DateTimeFormat('zh-CN', { weekday: 'short', timeZone: 'UTC' });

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
  const health = useGetHealth();
  const degraded = health.data?.data.data.status === 'DEGRADED';
  const canChange = !health.isError && !degraded;
  const content = useRef<HTMLElement>(null);
  return <main className="page-frame settings-frame stack">
    <h1 className="page-title">设置</h1>
    {degraded && <div className="settings-problem" role="status">
      <TriangleAlert size={16} aria-hidden="true" />数据库暂时不可用，依赖数据库的设置无法读取或修改。
    </div>}
    <div className="settings-grid">
      <nav className="sticky-sidebar settings-nav" aria-label="设置分类">
        {Object.entries(categories).map(([key, title]) => <Link key={key} to="/settings"
          search={{ category: key as SettingsCategory }} aria-current={key === category ? 'page' : undefined}
          onClick={(event) => { if (event.detail === 0) requestAnimationFrame(() => content.current?.focus()); }}>
          {title}{key === category && <ChevronRight size={14} aria-hidden="true" />}
        </Link>)}
      </nav>
      <section ref={content} tabIndex={-1} aria-label={categories[category]}
        className={category === 'ai' ? 'stack settings-integration' : 'stack'}>
        {category === 'business-day' && <BusinessDayPanel canChange={canChange} degraded={degraded} />}
        {category === 'data-snapshot' && <PlanningSpacePanel />}
        {category === 'local-service' && <h2 className="section-title">本地服务</h2>}
        {category === 'ai' && <IntegrationPanel />}
      </section>
    </div>
  </main>;
}

function BusinessDayPanel({ canChange, degraded }: { canChange: boolean; degraded: boolean }) {
  const read = useGetBusinessDaySettings();
  const [changing, setChanging] = useState(false);
  const [saved, setSaved] = useState(false);
  const data = read.data?.data.data;
  return <>
    <h2 className="section-title" aria-label="业务日界与业务时区">业务日期</h2>
    <ConnectionReadStatus time={read.dataUpdatedAt} />
    {read.isPending && <SettingsLoading label="正在读取业务日期" rows={4} />}
    {read.isError && <SettingsReadFailure retry={() => void read.refetch()}>
      {degraded ? '数据库暂时不可用，无法读取业务日期设置。' : '无法读取业务日期设置。'}
      {data && <p>保留上次读取的业务日期配置。</p>}
    </SettingsReadFailure>}
    {data && <>
      <section className="panel stack settings-panel">
      <dl className="details-list">
        <div><dt>日界</dt><dd className="row between">{data.current.boundaryTime}
          {(data.allowedActions.includes('CHANGE') || data.blockedActions.some(({ action }) => action === 'CHANGE')) &&
            <button className="button-secondary" onClick={() => { setChanging(true); setSaved(false); }}
              disabled={!canChange || !data.allowedActions.includes('CHANGE')}>修改日界与时区</button>}
        </dd></div>
        <div><dt>业务时区</dt><dd>{data.current.zoneId}（{data.current.zoneDisplayName.split(' · ')[0]}）</dd></div>
        <div><dt>当前业务日</dt><dd>{intervalText(data.currentBusinessDay, data.current.zoneId)}</dd></div>
        {data.scheduled && <div className="settings-scheduled-row">
          <dt className="sr-only">待生效修改</dt>
          <dd className="settings-scheduled">
            <Info size={16} aria-hidden="true" />
            <div><strong>{effectiveLabel(data.scheduled.effectiveFromDate)}起改为 {data.scheduled.boundaryTime} · {data.scheduled.zoneId}</strong>
              <p>生效后可再次修改。已安排的修改无法撤销。</p></div>
          </dd>
        </div>}
        <div className="settings-history-row"><dt>生效日期</dt><dd>
          <details className="settings-effective-row">
            <summary>
              <time dateTime={data.current.effectiveFromDate}>{dateFormatter.format(new Date(data.current.effectiveFromDate + 'T00:00:00Z'))}</time>
              <span className="settings-history-label">
                <span className="settings-summary-closed">查看配置历史</span>
                <span className="settings-summary-open">收起配置历史</span>
                <ChevronDown size={14} aria-hidden="true" />
              </span>
            </summary>
            <div className="settings-history-list">
              <ul>{data.history.toReversed().map(({ effectiveFromDate, zoneId, boundaryTime }, index) => {
                const newer = data.history[data.history.length - index];
                const end = newer && new Date(Date.parse(newer.effectiveFromDate + 'T00:00:00Z') - 86_400_000);
                const scheduled = effectiveFromDate === data.scheduled?.effectiveFromDate;
                return <li key={effectiveFromDate}>
                  <span>{boundaryTime} · {zoneId}</span>
                  <time dateTime={effectiveFromDate}>{effectiveLabel(effectiveFromDate)}{end ? ' – ' + dateFormatter.format(end) : ' 起'}</time>
                  {scheduled && <span className="settings-config-badge">待生效</span>}
                  {effectiveFromDate === data.current.effectiveFromDate && <span className="settings-config-badge">当前</span>}
                </li>;
              })}</ul>
              <p>下一业务日　{intervalText(data.nextBusinessDay,
                data.scheduled?.effectiveFromDate === data.nextBusinessDay.businessDate ? data.scheduled.zoneId : data.current.zoneId)}</p>
            </div>
          </details>
        </dd></div>
      </dl>
      {saved && data.scheduled && <span role="status" className="sr-only">已安排修改。{data.scheduled.effectiveFromDate} 起使用 {data.scheduled.zoneId}，日界 {data.scheduled.boundaryTime}。</span>}
      {changing && <BusinessDayDialog canChange={canChange} current={data.current} readLatest={() => read.refetch({ throwOnError: true, cancelRefetch: false })} close={() => setChanging(false)} saved={() => {
        setChanging(false);
        setSaved(true);
      }} />}
      </section>
    </>}
  </>;
}

function BusinessDayDialog({ current, close, saved, readLatest, canChange }: {
  canChange: boolean; current: BusinessDaySettingsVO['current']; close: () => void; saved: () => void; readLatest: () => Promise<unknown>;
}) {
  const fields = useForm<PreviewBusinessDayChangeDTO>({
    resolver: zodResolver(previewBusinessDayChangeSchema),
    defaultValues: { boundaryTime: current.boundaryTime, zoneId: current.zoneId },
  });
  const { boundaryTime, zoneId } = fields.watch();
  const [mustPreview, setMustPreview] = useState(false);
  const recovery = useWriteReadBack(readLatest);
  const key = useIdempotencyKey();
  const preview = useMutation({ mutationFn: (payload: PreviewBusinessDayChangeDTO) => previewBusinessDayChange(payload) });
  const confirm = useMutation({
    mutationFn: (payload: UpdateBusinessDaySettingsDTO) =>
      updateBusinessDaySettings(updateBusinessDaySettingsSchema.parse(payload), key.headers(payload).headers),
    onSuccess: async (response) => {
      queryClient.setQueryData(businessDaySettingsQueryKey, response);
      await queryClient.invalidateQueries({ queryKey: businessDaySettingsQueryKey });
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
      <h3 className="settings-preview-title">生效预览</h3>
      <section className="settings-change-preview">
        <div className="row">
          <small>当前</small><span>{result.current.boundaryTime} · {result.current.zoneId}</span>
          <ArrowRight size={14} aria-hidden="true" />
          <small>修改后</small><strong>{result.proposed.boundaryTime} · {result.proposed.zoneId}</strong>
        </div>
        <dl className="details-list">
          <div><dt>生效日期</dt><dd>{result.effectiveFromDate
            ? effectiveLabel(result.effectiveFromDate) + '（' + weekdayFormatter.format(new Date(result.effectiveFromDate + 'T00:00:00Z')) + '）'
            : '无法确定（需先修正衔接问题）'}</dd></div>
          <div><dt>过渡日</dt><dd>{result.transitionDay
            ? intervalText(result.transitionDay, result.current.zoneId, result.proposed.zoneId) + ' · ' + durationText(result.transitionDay.durationMinutes)
            : '—'}</dd></div>
        </dl>
      </section>
      {result.delay && result.applicable && result.effectiveFromDate && <div className="feedback settings-preview-note" role="status">
        <TriangleAlert size={16} aria-hidden="true" />
        <div><strong>生效日期延后</strong>
          <p>{result.delay.reason === 'BUSINESS_DAY_FIXED' && result.delay.lastFixedDate
            ? `${effectiveLabel(result.delay.lastFixedDate)}${result.delay.fixedBy?.includes('FORMAL_PLAN') ? '已有正式计划' : '的业务日已固化'}，因此从 ${effectiveLabel(result.effectiveFromDate)} 生效。已有计划与执行记录保持原业务日期。`
            : '当前业务日已开始，修改将在后续业务日生效。'}</p>
        </div>
      </div>}
      {result.blockingReasons.map((reason) => <Feedback key={reason}>{blockLabels[reason]}</Feedback>)}
      {result.affectedExceptions.length > 0 && <div><strong>受影响的作息例外</strong><ul>
        {result.affectedExceptions.map((entry) => <li key={entry.scheduleExceptionId}>
          {entry.businessDate} · {entry.valid ? '可以衔接' : entry.issues.map((issue) => [issue.kind, issue.start, issue.end].filter(Boolean).join(' ')).join('、')}
        </li>)}
      </ul></div>}
      <p className="muted settings-preview-footnote">确认后会写入配置并保留生效历史。修改只影响生效日期及之后的业务日，不能撤销。</p>
    </div>}
    <ContractFormFeedback errors={fields.formState.errors} labels={{ zoneId: '业务时区', boundaryTime: '日界' }} />
    <Feedback error={preview.error ?? confirm.error} />
    <Feedback error={recovery.error} />
    {recovery.required && <button className="button-secondary" disabled={recovery.reading}
      onClick={() => void recovery.read()}>读回当前配置</button>}
    <div className="row justify-end">
      <button className="button-secondary" disabled={busy} onClick={close}>取消</button>
      <button className="button-secondary" disabled={!canChange || busy || !!retry || !zoneId || !boundaryTime.endsWith(':00')}
        onClick={() => void fields.handleSubmit((payload) => {
          confirm.reset();
          setMustPreview(false);
          preview.mutate(payload);
        })()}>
        {result ? '重新预览' : '预览生效'}
      </button>
      <button className="button-primary" disabled={!canChange || busy || recovery.required || mustPreview || (!retry && !result?.applicable)}
        onClick={() => {
          if (retry) confirm.mutate(retry);
          else if (result) confirm.mutate({ boundaryTime, zoneId, previewBasis: result.previewBasis });
        }}>{retry ? '按原请求重试' : '确认安排修改'}</button>
    </div>
  </Dialog>;
}

function PathRow({ label, value }: { label: string; value: LocalPath }) {
  const [status, setStatus] = useState('');
  return <div><dt>{label === '规划空间位置' ? '位置' : label}</dt><dd className="settings-path">
    <span>{value.displayPath}</span>
    <button className="button-secondary" aria-label={`复制${label}`} onClick={async () => {
      try { await navigator.clipboard.writeText(value.path); setStatus('已复制'); }
      catch { setStatus('复制失败'); }
    }}><Copy size={14} aria-hidden="true" />复制</button>
    {status && <span role="status">{status}</span>}
  </dd></div>;
}

function PlanningSpacePanel() {
  const read = useGetPlanningSpace();
  const data = read.data?.data.data;
  return <>
    <h2 className="section-title">数据与快照</h2>
    <ConnectionReadStatus time={read.dataUpdatedAt} />
    {(read.isPending || read.isError) && !data && <section className="panel stack settings-panel settings-space-panel">
      <h3 className="section-title">规划空间</h3>
      {read.isPending && <SettingsLoading label="正在读取规划空间" rows={2} />}
      {read.isError && <SettingsReadFailure retry={() => void read.refetch()}>无法读取规划空间。</SettingsReadFailure>}
    </section>}
    {read.isError && data && <SettingsReadFailure retry={() => void read.refetch()}>保留上次读取的规划空间。</SettingsReadFailure>}
    {data && <section className="panel stack settings-panel settings-space-panel">
      <div className="row between"><h3 className="section-title">规划空间</h3>
        {data.name !== '我的规划空间' && <span className="muted">{data.name}</span>}
      </div>
      <dl className="details-list">
        <PathRow label="规划空间位置" value={data.location} />
      </dl>
      {data.cloudSync.state !== 'NONE' && <div className="feedback" role="status">
        <TriangleAlert size={16} aria-hidden="true" />
        <div><strong>{data.cloudSync.state === 'SYNCED' && data.cloudSync.provider === 'ICLOUD_DRIVE'
          ? '规划空间位于 iCloud Drive' : '规划空间位置可能参与云同步'}</strong>
          <p>同步冲突可能损坏数据库。快照也会随目录同步，删除后仍可能有云端副本。</p></div>
      </div>}
      <details className="settings-space-details">
        <summary>
          <span className="settings-summary-closed">查看本地路径</span>
          <span className="settings-summary-open">收起本地路径</span>
          <ChevronDown size={14} aria-hidden="true" />
        </summary>
        <dl className="details-list">
          <div><dt>云同步检测</dt><dd>{
            data.cloudSync.state === 'NONE' ? '未检测到已知同步目录'
              : data.cloudSync.state === 'SYNCED' && data.cloudSync.provider === 'ICLOUD_DRIVE' ? '位于 iCloud Drive' : '位置可能参与云同步'
          }</dd></div>
          <PathRow label="数据库文件" value={data.database} />
          <PathRow label="应用目录" value={data.appDirectory} />
          <PathRow label="日志目录" value={data.logDirectory} />
        </dl>
      </details>
    </section>}
  </>;
}

function SettingsLoading({ label, rows }: { label: string; rows: number }) {
  return <div className="settings-loading" role="status" aria-label={label}>
    {Array.from({ length: rows }, (_, index) => <div key={index}><span /><span /></div>)}
  </div>;
}

function SettingsReadFailure({ children, retry }: { children: ReactNode; retry: () => void }) {
  return <div className="settings-problem" role="alert">
    <TriangleAlert size={16} aria-hidden="true" />
    <div className="settings-recovery">
      <div>{children}</div>
      <button type="button" className="button-secondary" onClick={retry}>重试</button>
    </div>
  </div>;
}

function durationText(minutes: number) {
  const hours = Math.floor(minutes / 60);
  return (hours ? hours + ' 小时' : '') + (minutes % 60 || !hours ? ' ' + (minutes % 60) + ' 分钟' : '');
}

function intervalText(interval: BusinessDayIntervalVO, zoneId: string, endZone = zoneId) {
  const format = (timeZone: string) => new Intl.DateTimeFormat('zh-CN', {
    timeZone,
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  return format(zoneId).format(new Date(interval.startAt)) + ' – ' + format(endZone).format(new Date(interval.endAt));
}
