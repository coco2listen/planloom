import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { request } from '../../../lib/http';
import type { InstallIntegrationsDTO, IntegrationInstallResultVO, IntegrationStatusVO } from '../types/integration';

export const integrationQueryKey = ['/api/integrations'] as const;
const installIntegrationsSchema = z.strictObject({
  items: z.array(z.strictObject({ client: z.enum(['CODEX', 'CLAUDE_CODE']), kind: z.enum(['MCP', 'SKILL']) }))
    .min(1).max(4).refine(items => new Set(items.map(item => item.client + ' ' + item.kind)).size === items.length),
});

export function useGetIntegrationStatus() {
  return useQuery({
    queryKey: integrationQueryKey,
    queryFn: ({ signal }) => request<IntegrationStatusVO>(integrationQueryKey[0], { signal }),
    staleTime: 0,
    retry: false,
  });
}

export function installIntegrations(input: InstallIntegrationsDTO) {
  return request<IntegrationInstallResultVO>('/api/integrations/install', {
    method: 'POST',
    json: installIntegrationsSchema.parse(input),
  });
}
