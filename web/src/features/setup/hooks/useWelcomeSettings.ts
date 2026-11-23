import { hasInstalledPlanningIntegration, isPlanningIntegrationPartiallyInstalled, useGetIntegrationStatus } from '../../integration/api/integration';
import type { IntegrationStatusVO } from '../../integration/types/integration';
import { useGetHealth } from '../../settings/api/health';
import { useGetBusinessDaySettings } from '../../settings/api/settings';
import { useGetPlanningSpace } from '../api/setup';

function integrationIssue(status: IntegrationStatusVO) {
  const states = status.clients.flatMap(client => [client.mcp.state, client.skills.state]);
  if (states.includes('WRITTEN_UNTRUSTED')) return '待信任';
  if (states.includes('CONFLICT')) return '有冲突';
  if (status.clients.some(isPlanningIntegrationPartiallyInstalled)) return '部分安装';
  if (states.includes('UNKNOWN')) return '无法确认';
  return '未安装';
}

export function useWelcomeSettings(
  enabled: boolean,
  health: ReturnType<typeof useGetHealth>,
  planningSpace: ReturnType<typeof useGetPlanningSpace>,
) {
  const service = health.isSuccess ? health.data.data.data : undefined;
  const reachable = service?.service === 'planloom';
  const databaseUp = reachable && service.status === 'UP';
  const business = useGetBusinessDaySettings({ enabled: enabled && databaseUp });
  const integration = useGetIntegrationStatus(undefined, enabled && reachable);
  const integrationStatus = integration.isSuccess ? integration.data.data.data : undefined;
  const issues = {
    'business-day': !databaseUp ? '无法确认' : business.isPending ? '正在检查'
      : business.isSuccess && business.data.data.data.current ? null : '无法确认',
    ai: !reachable ? '无法确认' : integration.isPending ? '正在检查' : integrationStatus
      ? hasInstalledPlanningIntegration(integrationStatus) ? null : integrationIssue(integrationStatus)
      : '无法确认',
    'local-service': reachable ? null : health.isPending ? '正在检查' : '无法确认',
    data: service?.status === 'DEGRADED' ? '数据库不可用' : !databaseUp ? '无法确认' : planningSpace.isPending ? '正在检查'
      : planningSpace.isSuccess && planningSpace.data.data.data.status === 'AVAILABLE' ? null : '无法确认',
  };
  const passed = Object.values(issues).filter(issue => issue === null).length;
  return {
    issues,
    passed,
    pending: enabled && [business, integration, planningSpace].some(read => read.isLoading),
    failed: [business, integration, planningSpace].find(read => read.isError),
    refresh: () => Promise.all([business.refetch(), integration.refetch(), planningSpace.refetch()]),
  };
}
