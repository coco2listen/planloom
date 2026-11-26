import { useEffect, useEffectEvent, useState } from 'react';
import { type DesignBannerState } from '../../../components/common/DesignFeedback';
import { serviceUnavailable } from '../../../lib/http';
import { useGetHealth } from '../../settings/api/health';
import { useGetPlanningSpace } from '../../setup/api/setup';

export function useScheduleConnection({ error, dataUpdatedAt, reload }: {
  error: unknown;
  dataUpdatedAt: number;
  reload: () => Promise<unknown>;
}) {
  const health = useGetHealth(undefined, false);
  const status = health.data?.data.data;
  const offline = health.isError || status?.status === 'DEGRADED' || serviceUnavailable(error);
  const identity = useGetPlanningSpace({ pid: status?.pid, enabled: status?.status === 'UP' && !health.isError });
  const identityData = identity.data?.data.data;
  const path = !identity.isError && identityData?.status === 'AVAILABLE' ? identityData.database.path : undefined;
  const [space, setSpace] = useState<string>();
  const readLatest = useEffectEvent(reload);

  useEffect(() => {
    if (offline || !path || path === space) return;
    if (space === undefined) {
      setSpace(path);
      return;
    }
    let active = true;
    // 切换位置后先读取新空间的模板，再挂载对应草稿。
    void readLatest().then(() => { if (active) setSpace(path); }, () => {});
    return () => { active = false; };
  }, [offline, path, space]);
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
    await Promise.all([identity.refetch({ cancelRefetch: false }), reload()]);
  }

  const disconnected = offline || lastOfflineRead !== undefined;
  const suspended = disconnected || !path || path !== space;
  const connectionBanner: DesignBannerState | undefined = disconnected
    ? { kind: 'offline', dataUpdatedAt, retry: () => void retry().catch(() => {}) }
    : restored && !suspended ? { kind: 'restored' } : undefined;
  return { space, suspended, connectionBanner, identityError: identity.error, retry };
}
