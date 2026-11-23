import { ArrowRight, ChevronDown, Info, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useMutation } from '@tanstack/react-query';
import {
  businessDaySettingsQueryKey, previewBusinessDayChange, updateBusinessDaySettings, useGetBusinessDaySettings,
} from '../api/settings';
import { SettingsReadState } from './SettingsReadState';
import { previewBusinessDayChangeSchema, updateBusinessDaySettingsSchema } from '../api/validation';
import type {
  BusinessDaySettingsVO, BusinessDayChangeBlockReason, PreviewBusinessDayChangeDTO, BusinessDayIntervalVO, UpdateBusinessDaySettingsDTO,
} from '../types/settings';
import { queryClient } from '../../../app/providers';
import { BusinessDateFields } from '../../../components/common/BusinessDateFields';
import { ContractFormFeedback } from '../../../components/common/ContractFormFeedback';
import { Dialog } from '../../../components/common/Dialog';
import { Feedback } from '../../../components/common/Feedback';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { ProblemError } from '../../../lib/http';
import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { useMarkWelcomeDestinationSaved } from '../../setup/components/WelcomeDestinationLayout';

const dateFormatter = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', timeZone: 'UTC' });

const effectiveLabel = (date: string) => dateFormatter.format(new Date(date + 'T00:00:00Z'));
const weekdayFormatter = new Intl.DateTimeFormat('zh-CN', { weekday: 'short', timeZone: 'UTC' });

const blockLabels: Record<BusinessDayChangeBlockReason, string> = {
  SCHEDULED_CHANGE_EXISTS: '已有待生效的修改。',
  NO_CHANGE: '新设置与届时适用的配置相同。',
  SCHEDULE_EXCEPTION_INVALID: '部分作息例外无法按新设置衔接。',
  INVALID_INTERVAL: '新设置没有连续、有效的业务日区间。',
};

export function BusinessDayPanel({ canChange, degraded }: { canChange: boolean; degraded: boolean }) {
  const read = useGetBusinessDaySettings();
  const [changing, setChanging] = useState(false);
  const [saved, setSaved] = useState(false);
  const data = read.data?.data.data;
  return <>
    <h2 className="section-title" aria-label="业务日界与业务时区">业务日期</h2>
    <section className="panel stack settings-panel">
      <SettingsReadState read={read} label="正在读取业务日期" rows={4}
        failure={degraded ? '数据库暂时不可用，无法读取业务日期设置。' : '无法读取业务日期设置。'}
        stale="保留上次读取的业务日期配置。" />
      {data && <>
        <dl className="details-list">
          <div><dt>日界</dt><dd className="row between">{data.current.boundaryTime}
            {(data.allowedActions.includes('CHANGE') || data.blockedActions.some(({ action }) => action === 'CHANGE')) &&
              <button className="button-secondary" onClick={() => { setChanging(true); setSaved(false); }}
                disabled={!canChange || read.isError || !data.allowedActions.includes('CHANGE')}>修改日界与时区</button>}
          </dd></div>
          <div><dt>业务时区</dt><dd>{data.current.zoneId}（{data.current.zoneDisplayName.split(' · ')[0]}）</dd></div>
          <div><dt>当前业务日</dt><dd>{intervalText(data.currentBusinessDay, data.current.zoneId)}</dd></div>
          {data.scheduled && <div className="settings-scheduled-row">
            <dt className="sr-only">待生效修改</dt>
            <dd className="settings-scheduled">
              <Info size={16} aria-hidden="true" />
              <strong>{effectiveLabel(data.scheduled.effectiveFromDate)}起改为 {data.scheduled.boundaryTime} · {data.scheduled.zoneId}</strong>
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
        {changing && <BusinessDayDialog canChange={canChange && !read.isError} current={data.current} readLatest={() => read.refetch({ throwOnError: true, cancelRefetch: false })} close={() => setChanging(false)} saved={() => {
          setChanging(false);
          setSaved(true);
        }} />}
      </>}
    </section>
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
  const markWelcomeDestinationSaved = useMarkWelcomeDestinationSaved();
  const preview = useMutation({ mutationFn: (payload: PreviewBusinessDayChangeDTO) => previewBusinessDayChange(payload) });
  const confirm = useMutation({
    mutationFn: (payload: UpdateBusinessDaySettingsDTO) =>
      updateBusinessDaySettings(updateBusinessDaySettingsSchema.parse(payload), key.headers(payload).headers),
    onSuccess: async (response) => {
      queryClient.setQueryData(businessDaySettingsQueryKey, response);
      await queryClient.invalidateQueries({ queryKey: businessDaySettingsQueryKey });
      markWelcomeDestinationSaved();
      saved();
    },
    onError: (error) => {
      if (error instanceof ProblemError && error.problem.code === 'PREVIEW_OUTDATED') setMustPreview(true);
      recovery.requireFor(error);
    },
  });
  const result = preview.data?.data.data;
  const replacesInitial = result?.delay?.reason === 'INITIAL_REPLACEMENT';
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
          <div><dt>{replacesInitial ? '新业务日' : '过渡日'}</dt><dd>{result.transitionDay
            ? intervalText(result.transitionDay, replacesInitial ? result.proposed.zoneId : result.current.zoneId, result.proposed.zoneId) + ' · ' + durationText(result.transitionDay.durationMinutes)
            : '—'}</dd></div>
        </dl>
      </section>
      {result.delay && !replacesInitial && result.applicable && result.effectiveFromDate && <div className="feedback settings-preview-note" role="status">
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
      <p className="muted settings-preview-footnote">{replacesInitial
        ? '尚无业务日固化。确认后会替换初始设置，立即生效。'
        : '确认后会写入配置并保留生效历史。修改影响生效日期及之后的业务日。'}</p>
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
