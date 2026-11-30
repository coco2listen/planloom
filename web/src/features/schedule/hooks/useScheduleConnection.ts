import { useContext, useEffect, useState } from 'react';
import { type DesignBannerState } from '../../../components/common/DesignFeedback';
import { queryClient } from '../../../app/providers';
import { planningSpaceProcessQueryKey } from '../../setup/api/setup';
import { serviceUnavailable } from '../../../lib/http';
import { useGetHealth } from '../../../app/service-health';
import { WorkspaceAdmissionContext } from '../../../app/workspace-admission';

export function useScheduleConnection({ error, dataUpdatedAt, reload }: {
  error: unknown;
  dataUpdatedAt: number;
  reload: () => Promise<unknown>;
}) {
  const health = useGetHealth(undefined, false);
  const status = health.data?.data.data;
  const offline = health.isError || status?.status === 'DEGRADED' || serviceUnavailable(error);
  const { workspace, ready, identityError } = useContext(WorkspaceAdmissionContext);
  const space = workspace?.path;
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
    const service = result.data?.data.data;
    if (result.isError || service?.status !== 'UP') return;
    if (ready && service.pid === workspace?.pid) await reload();
    else if (identityError) await queryClient.refetchQueries({ queryKey: planningSpaceProcessQueryKey(service.pid), exact: true });
  }

  const disconnected = offline || lastOfflineRead !== undefined;
  const suspended = disconnected || !ready;
  const connectionBanner: DesignBannerState | undefined = disconnected
    ? { kind: 'offline', dataUpdatedAt, retry: () => void retry().catch(() => {}) }
    : restored && !suspended ? { kind: 'restored' } : undefined;
  return { space, suspended, connectionBanner, identityError, retry };
}
