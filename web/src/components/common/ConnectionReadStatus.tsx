import { useServiceUnavailable } from '../../features/settings/api/health';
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
