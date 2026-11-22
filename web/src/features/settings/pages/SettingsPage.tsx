import { ArrowRight, ChevronDown, ChevronRight, Info, TriangleAlert, FolderInput } from 'lucide-react';
import { useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from '@tanstack/react-router';
import { useMutation } from '@tanstack/react-query';
import {
  businessDaySettingsQueryKey, previewBusinessDayChange, updateBusinessDaySettings, useGetBusinessDaySettings,
} from '../api/settings';
import { useGetHealth } from '../api/health';
import { RuntimePanel } from '../components/RuntimePanel';
import { SettingsPathRow } from '../components/SettingsPathRow';
import { SnapshotPanel } from '../../snapshot/components/SnapshotPanel';
import { SettingsReadState } from '../components/SettingsReadState';
import { IntegrationPanel } from '../../integration/components/IntegrationPanel';
import { previewBusinessDayChangeSchema, updateBusinessDaySettingsSchema } from '../api/validation';
import type {
  BusinessDaySettingsVO, BusinessDayChangeBlockReason, PreviewBusinessDayChangeDTO, BusinessDayIntervalVO, UpdateBusinessDaySettingsDTO,
} from '../types/settings';
import { cancelRelocation, planningSpaceQueryKey, replayWelcome, scheduleRelocation, useGetPlanningSpace } from '../../setup/api/setup';
import { queryClient } from '../../../app/providers';
import { BusinessDateFields } from '../../../components/common/BusinessDateFields';
import { ContractFormFeedback } from '../../../components/common/ContractFormFeedback';
import { Dialog } from '../../../components/common/Dialog';
import { Input } from '../../../components/ui/input';
import { Button } from '../../../components/ui/button';
import type { PlanningSpaceVO, RelocationVO } from '../../setup/types/setup';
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
  const connected = Boolean(health.data) && !health.isError;
  const canChange = connected && !degraded;
  const content = useRef<HTMLElement>(null);
  const navigate = useNavigate();
  const replay = useMutation({ mutationFn: replayWelcome, onSuccess: () => navigate({ to: '/welcome', search: { replay: true } }) });
  return <main className="page-frame settings-frame stack">
    <div className="row between settings-heading"><h1 className="page-title">设置</h1>
      <Button variant="outline" disabled={!canChange || replay.isPending} onClick={() => replay.mutate()}>重新查看首次引导</Button>
    </div>
    <Feedback error={replay.error} />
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
      <section ref={content} tabIndex={-1} aria-label={categories[category]} className="stack">
        {category === 'business-day' && <BusinessDayPanel canChange={canChange} degraded={degraded} />}
        {category === 'data-snapshot' && <>
          <h2 className="section-title">数据与快照</h2>
          <PlanningSpacePanel />
          <SnapshotPanel canChange={canChange} />
        </>}
        <RuntimePanel active={category === 'local-service'} connected={connected} />
        {category === 'ai' && <IntegrationPanel connected={connected} />}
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


function PlanningSpacePanel() {
  const read = useGetPlanningSpace();
  const data = read.data?.data.data;
  const [changing, setChanging] = useState(false);
  const cancel = useMutation({ mutationFn: cancelRelocation,
    onSuccess: (response) => queryClient.setQueryData(planningSpaceQueryKey, response) });
  return <section className={`panel stack settings-panel settings-space-panel${data ? '' : ' settings-space-read-panel'}`}
    aria-labelledby="planning-space-title">
    <div className="row between"><h3 id="planning-space-title" className="section-title">规划空间</h3>
      {data && <Button variant="outline" disabled={read.isError || !!data.pendingRelocation || cancel.isPending}
        onClick={() => setChanging(true)}><FolderInput data-icon="inline-start" aria-hidden="true" />更换位置</Button>}
    </div>
    <SettingsReadState read={read} label="正在读取规划空间" rows={2}
      failure="无法读取规划空间。" stale="保留上次读取的规划空间。" />
    {data && <>
      <dl className="details-list">
        <SettingsPathRow label="规划空间位置" value={data.location} />
        <div><dt>状态</dt><dd>{data.status === 'AVAILABLE' ? '正常使用' : '服务异常'}</dd></div>
      </dl>
      {data.reason && <div className="settings-problem" role="alert">{data.reason}</div>}
      {data.backupPath && <p>升级备份 <code className="settings-full-path">{data.backupPath}</code></p>}
      {data.residualPath && <p role="status">残留路径 <code className="settings-full-path">{data.residualPath}</code></p>}
      {data.relocationFailure && <div className="settings-problem" role="alert">{data.relocationFailure}</div>}
      {data.pendingRelocation && <div className="feedback stack" role="status">
        <strong>重启后生效 · {data.pendingRelocation.mode === 'MOVE' ? '搬迁当前数据' : '在新位置新建空规划空间'}</strong>
        <span className="settings-full-path">{data.directory} → {data.pendingRelocation.directory}</span>
        <span>{data.pendingRelocation.deleteOldDirectory ? '切换成功后删除整个旧目录。' : '旧目录保留。'}</span>
        <span>在终端运行 <code>planloom stop</code>，再运行 <code>planloom start</code>。</span>
        <Button variant="outline" disabled={cancel.isPending} onClick={() => cancel.mutate()}>取消更换</Button>
      </div>}
      <Feedback error={cancel.error} />
      {changing && <RelocationDialog data={data} close={() => setChanging(false)} />}
      {data.cloudSync?.state && data.cloudSync.state !== 'NONE' && <div className="feedback" role="status">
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
          <SettingsPathRow label="数据库文件" value={data.database} />
          <SettingsPathRow label="应用目录" value={data.appDirectory} />
          <SettingsPathRow label="日志目录" value={data.logDirectory} />
        </dl>
      </details>
    </>}
  </section>;
}

function RelocationDialog({ data, close }: { data: PlanningSpaceVO; close: () => void }) {
  const [directory, setDirectory] = useState('');
  const [mode, setMode] = useState<RelocationVO['mode']>(
    data.status === 'AVAILABLE' ? 'MOVE' : 'NEW',
  );
  const [remove, setRemove] = useState(false);
  const [confirmation, setConfirmation] = useState('');
  const action = useMutation({
    mutationFn: scheduleRelocation,
    onSuccess: (response) => {
      queryClient.setQueryData(planningSpaceQueryKey, response);
      close();
    },
  });
  const deleteOldDirectory = mode === 'MOVE' || remove;
  const confirmRemoval = mode === 'NEW' && remove;

  return <Dialog title="更换规划空间位置" close={close} busy={action.isPending}>
    <form className="stack" onSubmit={(event) => {
      event.preventDefault();
      action.mutate({ directory: directory.trim(), mode, deleteOldDirectory,
        confirmation: confirmRemoval ? confirmation : undefined });
    }}>
      <p className="muted">更换位置在下次重启服务后生效。请选择空目录或尚不存在的目录。</p>
      <label className="field"><span>新位置</span>
        <Input value={directory} required maxLength={4096} onChange={event => setDirectory(event.target.value)} />
      </label>
      <fieldset className="stack">
        <legend>更换方式</legend>
        <label className="row"><input type="radio" name="mode" checked={mode === 'MOVE'} disabled={data.status !== 'AVAILABLE'}
          onChange={() => setMode('MOVE')} />搬迁当前数据</label>
        <label className="row"><input type="radio" name="mode" checked={mode === 'NEW'}
          onChange={() => setMode('NEW')} />在新位置新建空规划空间</label>
      </fieldset>
      {mode === 'NEW' && <label className="row"><input type="checkbox" checked={remove} onChange={event => {
        setRemove(event.target.checked);
        setConfirmation('');
      }} />同时删除旧目录</label>}
      {deleteOldDirectory && <div className="settings-problem stack">
        {confirmRemoval && <strong>所有目标、任务、计划与历史将永久删除</strong>}
        <span>切换成功后将删除整个旧目录及其中全部内容。</span>
        <code className="settings-full-path">{data.directory}</code>
        {confirmRemoval && <label className="field"><span>输入旧目录完整路径确认</span>
          <Input value={confirmation} required onChange={event => setConfirmation(event.target.value)} />
        </label>}
      </div>}
      <Feedback error={action.error} />
      <div className="row justify-end">
        <Button type="button" variant="outline" disabled={action.isPending} onClick={close}>取消</Button>
        <Button type="submit" disabled={action.isPending || !directory.trim() || (confirmRemoval && confirmation !== data.directory)}>
          安排更换，重启后生效
        </Button>
      </div>
    </form>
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
