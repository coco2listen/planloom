import { useMutation } from '@tanstack/react-query';
import { Link, Navigate } from '@tanstack/react-router';
import { useState } from 'react';
import { queryClient } from '../../../app/providers';
import { Brand } from '../../../components/common/Brand';
import { BusinessDateFields } from '../../../components/common/BusinessDateFields';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { Route } from '../../../routes/welcome';
import { hasInstalledPlanningIntegration, useGetIntegrationStatus } from '../../integration/api/integration';
import { IntegrationPanel } from '../../integration/components/IntegrationPanel';
import { useGetSchedulePage } from '../../schedule/api/schedule';
import { TemplateEditor } from '../../schedule/components/TemplateEditor';
import { useGetHealth } from '../../settings/api/health';
import { businessDaySettingsQueryKey, getBusinessDaySettings, previewBusinessDayChange, updateBusinessDaySettings, useGetBusinessDaySettings } from '../../settings/api/settings';
import { previewBusinessDayChangeSchema, updateBusinessDaySettingsSchema } from '../../settings/api/validation';
import type { PreviewBusinessDayChangeDTO, UpdateBusinessDaySettingsDTO } from '../../settings/types/settings';
import { completeWelcomeStep, useWelcomeProgress, welcomeQueryKey } from '../api/setup';
import { welcomeSteps, type WelcomeStep } from '../types/setup';
import '../../schedule/pages/SchedulePage.css';
import './WelcomePage.css';

const stepTitles = {
  OVERVIEW: '总览', BUSINESS_DAY: '业务日期', SCHEDULE: '作息', AI: 'AI 集成', FINISH: '完成',
};

export function WelcomePage() {
  const health = useGetHealth();
  const pid = health.data?.data.data.pid;
  const progress = useWelcomeProgress(health.data?.data.data.status === 'UP', pid);
  const data = progress.data;
  const { replay } = Route.useSearch();
  const reviewing = Boolean(replay && data?.completedAt);
  const [reviewStep, setReviewStep] = useState<WelcomeStep>('OVERVIEW');
  const navigate = Route.useNavigate();
  const savedStep = data?.lastCompletedStep;
  const stepIndex = savedStep ? welcomeSteps.indexOf(savedStep) + 1 : 0;
  const step = reviewing ? reviewStep : welcomeSteps[stepIndex];
  const businessRead = useGetBusinessDaySettings();
  const scheduleRead = useGetSchedulePage(undefined, undefined, step === 'SCHEDULE' || step === 'FINISH');
  const business = businessRead.data?.data.data.current;
  const schedule = scheduleRead.data?.data.data;
  const integration = useGetIntegrationStatus(undefined, step === 'AI');
  const installed = hasInstalledPlanningIntegration(integration.data?.data.data);
  const advance = useMutation({
    mutationFn: ({ step, aiSkipped }: { step: WelcomeStep; aiSkipped?: boolean }) => completeWelcomeStep(step, aiSkipped),
    onSuccess: async updated => {
      const queryKey = [...welcomeQueryKey, pid];
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, updated);
    },
  });
  const pending = advance.isPending;

  async function next(aiSkipped?: boolean) {
    if (pending) return;
    if (reviewing) {
      if (step === 'FINISH') await navigate({ to: '/goals', search: {}, replace: true });
      else setReviewStep(welcomeSteps[welcomeSteps.indexOf(step) + 1]);
      return;
    }
    try {
      await advance.mutateAsync({ step, aiSkipped });
    } catch {
      // 重试当前步骤时沿用已经保存的业务设置。
    }
  }

  if (data?.completedAt && !reviewing) return <Navigate to="/goals" search={{}} replace />;
  if (!data || !step) return <main className="welcome-frame">
    <Feedback error={progress.error} retry={() => void progress.refetch()}>正在读取首次引导…</Feedback>
  </main>;

  return <main className="welcome-frame stack" data-step={step}>
    <header className="welcome-header stack">
      <Brand />
      <ol className="welcome-steps" aria-label="首次引导进度">
        {welcomeSteps.map((name, index) => <li key={name} aria-current={step === name ? 'step' : undefined}>
          <span>{index + 1}</span> {stepTitles[name]}
        </li>)}
      </ol>
      <h1 className="page-title">{step === 'OVERVIEW' ? '欢迎使用 Planloom' : stepTitles[step]}</h1>
    </header>
    {step === 'OVERVIEW' && <section className="stack">
      <p>先确认业务日期和作息，就可以开始规划。也可以在这里安装 AI 集成。</p>
      <dl className="details-list">
        <div><dt>业务日期</dt><dd>约 30 秒 · 已预填本机时区和日界</dd></div>
        <div><dt>作息</dt><dd>约 2 分钟 · 至少保存一个时段</dd></div>
        <div><dt>AI 集成</dt><dd>约 1 分钟 · 可跳过</dd></div>
      </dl>
      <div><Button disabled={pending} onClick={() => void next()}>开始</Button></div>
    </section>}
    {step === 'BUSINESS_DAY' && <>
      <p>日界划分业务日期。日界之前的凌晨时段仍归前一个业务日。</p>
      {business ? <WelcomeBusinessDay key={business.zoneId + business.boundaryTime} initial={business}
        reviewing={reviewing} pending={pending} next={() => next()} />
        : <Feedback error={businessRead.error} retry={() => void businessRead.refetch()}>正在读取业务日期…</Feedback>}
    </>}
    {step === 'SCHEDULE' && <>
      <p>每天默认沿用基础模板。可以给特定星期另设整日作息。</p>
      {reviewing ? <div><Link className="button-secondary" to="/schedule" search={{}}>打开作息</Link>
        <Button onClick={() => void next()}>下一步</Button></div>
        : schedule ? <TemplateEditor page={schedule} guide suspended={pending} onSaved={() => next()} />
          : <Feedback error={scheduleRead.error} retry={() => void scheduleRead.refetch()}>正在读取作息…</Feedback>}
      {!reviewing && advance.isError && <div>
        <Button variant="outline" disabled={pending} onClick={() => void next()}>重试继续</Button>
      </div>}
    </>}
    {step === 'AI' && <>
      <IntegrationPanel connected />
      <div className="row template-actions">
        <Button disabled={pending || (!reviewing && !installed)} onClick={() => void next(false)}>下一步</Button>
        {!reviewing && !installed && <Button variant="outline" disabled={pending} onClick={() => void next(true)}>跳过 AI 集成</Button>}
      </div>
    </>}
    {step === 'FINISH' && <section className="stack">
      <dl className="details-list">
        <div><dt>业务日期</dt><dd>{business?.zoneId} · 日界 {business?.boundaryTime}</dd></div>
        <div><dt>作息</dt><dd>{schedule?.template ? '基础模板已保存' : '未配置'}</dd></div>
        <div><dt>AI 集成</dt><dd>{data.aiSkipped ? '已跳过，可在设置页安装' : '已完成'}</dd></div>
      </dl>
      <p className="muted">专注与休息时长、复习间隔和活动标签可以在作息页修改，启动方式可以在设置页修改。</p>
      <div><Button disabled={pending || businessRead.isPending || scheduleRead.isPending} onClick={() => void next()}>
        去建立第一个目标
      </Button></div>
    </section>}
    <Feedback error={advance.error} />
    {reviewing && <Link to="/settings" search={{}}>返回设置</Link>}
  </main>;
}

function WelcomeBusinessDay({ initial, reviewing, pending, next }: {
  initial: PreviewBusinessDayChangeDTO; reviewing: boolean; pending: boolean; next: () => Promise<void>;
}) {
  const [zoneId, setZoneId] = useState(initial.zoneId);
  const [boundaryTime, setBoundaryTime] = useState(initial.boundaryTime);
  const key = useIdempotencyKey();
  const [sent, setSent] = useState<UpdateBusinessDaySettingsDTO>();
  const recovery = useWriteReadBack(async () => {
    const actual = await getBusinessDaySettings();
    queryClient.setQueryData(businessDaySettingsQueryKey, actual);
  });
  const change = useMutation({
    mutationFn: async (retry?: UpdateBusinessDaySettingsDTO) => {
      if (reviewing || (zoneId === initial.zoneId && boundaryTime === initial.boundaryTime)) return;
      if (retry) {
        await updateBusinessDaySettings(retry, key.headers(retry).headers);
        return;
      }
      const input = previewBusinessDayChangeSchema.parse({ zoneId, boundaryTime });
      const preview = (await previewBusinessDayChange(input)).data.data;
      if (!preview.applicable) throw new Error('无法应用所选时区或日界。');
      const body = updateBusinessDaySettingsSchema.parse({ ...input, previewBasis: preview.previewBasis });
      setSent(body);
      await updateBusinessDaySettings(body, key.headers(body).headers);
    },
    onSuccess: async () => {
      await next();
      await queryClient.invalidateQueries({ queryKey: businessDaySettingsQueryKey });
    },
    onError: recovery.requireFor,
  });
  const busy = pending || change.isPending || recovery.reading;
  return <form className="stack" onSubmit={event => { event.preventDefault(); change.mutate(isUncertainWrite(change.error) ? sent : undefined); }}>
    <BusinessDateFields zoneId={zoneId} boundaryTime={boundaryTime} onZone={setZoneId}
      onBoundary={setBoundaryTime} disabled={busy || reviewing || isUncertainWrite(change.error)} />
    <Feedback error={change.error ?? recovery.error} />
    {recovery.required && <div><Button variant="outline" type="button" disabled={busy}
      onClick={() => void recovery.read()}>读回业务日期</Button></div>}
    <div><Button type="submit" disabled={busy || recovery.required || !zoneId}>{isUncertainWrite(change.error)
      ? '按原请求重试' : '下一步'}</Button></div>
  </form>;
}
