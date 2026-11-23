import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { request } from '../../../lib/http';
import type { InstallIntegrationsDTO, IntegrationClientStatusVO, IntegrationInstallResultVO, IntegrationStatusVO } from '../types/integration';

export const integrationQueryKey = ['/api/integrations'] as const;
const installIntegrationsSchema = z.strictObject({
  directory: z.string().min(1).max(4096),
  items: z.array(z.strictObject({ client: z.enum(['CODEX', 'CLAUDE_CODE']), kind: z.enum(['MCP', 'SKILL']) }))
    .min(1).max(4).refine(items => new Set(items.map(item => item.client + ' ' + item.kind)).size === items.length),
});

export const integrationDirectoryQueryKey = (directory?: string, checkId?: string) =>
  directory === undefined ? integrationQueryKey : [...integrationQueryKey, directory, checkId] as const;

export function useGetIntegrationStatus(directory?: string, enabled = true, checkId?: string) {
  const params = directory === undefined ? '' : '?' + new URLSearchParams({ directory });
  return useQuery({
    queryKey: integrationDirectoryQueryKey(directory, checkId),
    queryFn: ({ signal }) => request<IntegrationStatusVO>(integrationQueryKey[0] + params, { signal }),
    staleTime: 0,
    enabled,
    retry: false,
  });
}

export function installIntegrations(input: InstallIntegrationsDTO) {
  return request<IntegrationInstallResultVO>('/api/integrations/install', {
    method: 'POST',
    json: installIntegrationsSchema.parse(input),
  });
}

export function hasInstalledPlanningIntegration(status?: IntegrationStatusVO) {
  return status?.clients.some(client => client.mcp.state === 'INSTALLED' && client.skills.state === 'INSTALLED') ?? false;
}

export function isPlanningIntegrationPartiallyInstalled(client: IntegrationClientStatusVO) {
  const states = [client.mcp.state, client.skills.state];
  return states.includes('PARTIAL') || (states.includes('INSTALLED') && states.includes('NOT_INSTALLED'));
}
