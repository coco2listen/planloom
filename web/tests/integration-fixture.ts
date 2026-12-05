import type { Page } from '@playwright/test';
import type { IntegrationClientStatusVO, IntegrationStatusVO } from '../src/features/integration/types/integration';

type IntegrationFixture = { userHome: string };

export async function mockCodexStatus(page: Page, service: IntegrationFixture, installed = false) {
  const project = service.userHome + '/项目 & 对话';
  await page.route(url => url.pathname === '/api/integrations', route => {
    const client = (name: IntegrationClientStatusVO['client']): IntegrationClientStatusVO => {
      const isCodex = name === 'CODEX';
      const ready = isCodex && installed;
      const state = ready ? 'INSTALLED' : 'NOT_INSTALLED';
      return {
        client: name, program: 'AVAILABLE', programPath: { displayPath: '/usr/bin/true', path: '/usr/bin/true' },
        compatibility: isCodex ? 'VERIFIED' : 'UNVERIFIED',
        mcp: { state }, skills: { state, installedCount: ready ? 2 : 0, expectedCount: 2, conflicts: [] },
      };
    };
    const directory = { displayPath: '~/项目 & 对话', path: project };
    const data: IntegrationStatusVO = {
      clients: [client('CODEX'), client('CLAUDE_CODE')],
      checkedAt: '2026-11-23T04:00:00Z',
      directory: installed || new URL(route.request().url()).searchParams.has('directory') ? directory : null,
      recordedDirectory: installed ? directory : null,
      releaseVersion: null,
    };
    return route.fulfill({ json: { code: 'SUCCESS', message: '成功', data } });
  });
  return { project };
}
