import type { LocalPath } from '../../setup/types/setup';

export type IntegrationClient = 'CODEX' | 'CLAUDE_CODE';
export const integrationClientNames: Record<IntegrationClient, string> = { CODEX: 'Codex', CLAUDE_CODE: 'Claude Code' };
export const partialIntegrationLabel = '部分安装';
export type IntegrationKind = 'MCP' | 'SKILL';
export type IntegrationState = 'INSTALLED' | 'WRITTEN_UNTRUSTED' | 'PARTIAL' | 'NOT_INSTALLED' | 'CONFLICT' | 'UNKNOWN';
export type IntegrationCheckFailureReason =
  'INSTALLER_UNAVAILABLE' | 'PROGRAM_UNAVAILABLE' | 'TIMEOUT' | 'EXECUTION_FAILED' | 'UNPARSEABLE_OUTPUT';
export type ProgramState = 'AVAILABLE' | 'NOT_INSTALLED' | 'PATH_INVALID' | 'UNKNOWN';

export type IntegrationConflictVO = {
  name: string;
  existingTarget: string;
};

export type IntegrationClientStatusVO = {
  client: IntegrationClient;
  program: ProgramState;
  programPath?: LocalPath;
  compatibility: 'VERIFIED' | 'UNVERIFIED';
  mcp: { state: IntegrationState; conflict?: IntegrationConflictVO; checkFailure?: IntegrationCheckFailureReason };
  skills: {
    state: IntegrationState;
    installedCount: number | null;
    expectedCount: number;
    directory?: LocalPath;
    conflicts: IntegrationConflictVO[];
    checkFailure?: IntegrationCheckFailureReason;
  };
};

export type IntegrationStatusVO = {
  clients: IntegrationClientStatusVO[];
  checkedAt: string;
  directory: LocalPath | null;
  recordedDirectory: LocalPath | null;
  releaseVersion: string | null;
};

export type IntegrationItemDTO = { client: IntegrationClient; kind: IntegrationKind };
export type InstallIntegrationsDTO = { directory: string; items: IntegrationItemDTO[] };

export type IntegrationInstallOutcome = 'INSTALLED' | 'ALREADY_INSTALLED' | 'CONFLICT' | 'FAILED' | 'UNCONFIRMED';
export type IntegrationFailureCode =
  'PROGRAM_NOT_INSTALLED' | 'PATH_INVALID' | 'EXECUTION_FAILED' | 'TIMEOUT' | 'VERIFICATION_FAILED';
export type IntegrationInstallItemVO = IntegrationItemDTO & {
  outcome: IntegrationInstallOutcome;
  failure?: { code: IntegrationFailureCode; detail?: string };
  conflict?: IntegrationConflictVO;
};

export type IntegrationInstallResultVO = {
  items: IntegrationInstallItemVO[];
  status: IntegrationStatusVO;
};
