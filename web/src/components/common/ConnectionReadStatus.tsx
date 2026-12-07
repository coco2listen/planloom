import { useRouter } from '@tanstack/react-router';
import { CloudAlert, CloudCheck, CloudOff } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { serviceUnavailable } from '../../lib/http';
import { useGetHealth, useServiceUnavailable } from '../../app/service-health';
import { Feedback } from './Feedback';

export function ConnectionReadStatus({ time }: { time: number }) {
  const disconnected = useServiceUnavailable();
  if (!disconnected) return null;
  if (!time) return <Feedback>暂无可用数据。</Feedback>;
  const readAt = new Date(time);
  return <Feedback>
    <span>缓存数据可能已过期。</span>{' '}
    <span>上次读取：<time dateTime={readAt.toISOString()}>{readAt.toLocaleString('zh-CN')}</time></span>
  </Feedback>;
}

const connectionLabels = { connected: '已连接', degraded: '服务异常', unavailable: '服务不可用' } as const;

export function ConnectionButton() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const health = useGetHealth(undefined, false);
  const unavailable = serviceUnavailable(health.error);
  const abnormal = health.isError || health.data?.data.data.status === 'DEGRADED';
  const connectionState = unavailable ? 'unavailable' : abnormal ? 'degraded' : 'connected';
  const connLabel = connectionLabels[connectionState];

  return <button type="button"
    className={`connection inline-flex min-h-8 items-center justify-center gap-1.5 rounded-[10px] border border-transparent bg-transparent text-[13px] font-medium whitespace-nowrap transition-colors ${connectionState === 'connected' ? 'w-8 p-0 max-md:min-h-9 max-md:w-9 hover:border-[#dce2df] hover:bg-[#f8f7f4]' : ''}`}
    data-status={connectionState} onClick={() => { void queryClient.refetchQueries({ type: 'active' }); void router.invalidate(); }}
    title={connectionState === 'connected' ? '已连接 · 点击刷新' : `${connLabel} · 点击重试`} aria-label={`${connLabel}，刷新状态`}>
    {connectionState === 'connected' ? <CloudCheck size={17} aria-hidden="true" />
      : connectionState === 'degraded' ? <><CloudAlert size={15} aria-hidden="true" /><span>{connLabel}</span></>
      : <><CloudOff size={15} aria-hidden="true" /><span>{connLabel}</span></>}
  </button>;
}
