import { useEffect, useState } from 'react';
import { type DesignBannerState } from '../../../components/common/DesignFeedback';
import { serviceUnavailable } from '../../../lib/http';
import { useGetHealth } from '../../settings/api/health';

export function useScheduleConnection({ error, dataUpdatedAt, reload }: {
  error: unknown;
  dataUpdatedAt: number;
  reload: () => Promise<unknown>;
}) {
  const health = useGetHealth(undefined, false);
  const offline = health.isError || health.data?.data.data.status === 'DEGRADED' || serviceUnavailable(error);
  const [lastOfflineRead, setLastOfflineRead] = useState<number>();
  const [restored, setRestored] = useState(false);

  useEffect(() => {
    if (offline) {
      setLastOfflineRead(dataUpdatedAt);
      setRestored(false);
    } else if (lastOfflineRead !== undefined && dataUpdatedAt > lastOfflineRead) {
      // 主导航在服务重新可用时读回活动查询，读回成功前维持只读。
      setLastOfflineRead(undefined);
      setRestored(true);
    }
  }, [offline, dataUpdatedAt, lastOfflineRead]);

  useEffect(() => {
    if (!restored) return;
    const timer = window.setTimeout(() => setRestored(false), 2000);
    return () => window.clearTimeout(timer);
  }, [restored]);

  async function retry() {
    const result = await health.refetch({ cancelRefetch: false });
    if (result.isError || result.data?.data.data.status !== 'UP') return;
    await reload();
  }

  const suspended = offline || lastOfflineRead !== undefined;
  const connectionBanner: DesignBannerState | undefined = suspended
    ? { kind: 'offline', dataUpdatedAt, retry: () => void retry().catch(() => {}) }
    : restored ? { kind: 'restored' } : undefined;
  return { suspended, connectionBanner };
}
