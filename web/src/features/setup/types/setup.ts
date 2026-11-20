export interface LocalPath {
  path: string;
  displayPath: string;
}

export interface CloudSyncVO {
  state: 'NONE' | 'SYNCED' | 'POSSIBLY_SYNCED';
  provider?: 'ICLOUD_DRIVE' | 'DROPBOX' | 'ONEDRIVE' | 'GOOGLE_DRIVE' | 'BOX' | 'OTHER';
}

export interface PlanningSpaceVO {
  name: string;
  location: LocalPath;
  database: LocalPath;
  appDirectory: LocalPath;
  logDirectory: LocalPath;
  cloudSync: CloudSyncVO;
}

type SetupKind = 'CREATE' | 'UPGRADE_EXISTING';

type SetupStep = 'CHECK_LOCATION' | 'CREATE_SPACE' | 'MIGRATE_SCHEMA' | 'WRITE_INITIAL_CONFIG'
  | 'BACKUP_DATABASE' | 'VERIFY_DATABASE' | 'REMOVE_BACKUP';

interface SetupStepVO {
  step: SetupStep;
  state: 'PENDING' | 'RUNNING' | 'DONE' | 'FAILED' | 'INTERRUPTED';
}

export interface SetupStateVO {
  status: 'NOT_STARTED' | 'IN_PROGRESS' | 'FAILED' | 'INTERRUPTED' | 'COMPLETED';
  kind?: SetupKind;
  name?: string;
  location?: LocalPath;
  startedAt?: string;
  lastAttemptAt?: string;
  steps: SetupStepVO[];
  failure?: {
    step: SetupStep;
    code: 'DISK_FULL' | 'PERMISSION_DENIED' | 'LOCATION_CHANGED' | 'MIGRATION_FAILED'
      | 'INTEGRITY_CHECK_FAILED' | 'BACKUP_FAILED' | 'BACKUP_REMOVAL_FAILED' | 'IO_ERROR' | 'TIMEOUT';
    detail?: string;
    recoveryFile?: LocalPath;
  };
  defaults: {
    location: LocalPath;
    localZoneId: string;
    boundaryTime: '04:00';
  };
}

export type SetupLocationInaccessibleReason = 'PERMISSION_DENIED' | 'NOT_A_DIRECTORY' | 'IO_ERROR';

export interface SetupLocationCheckVO {
  location: LocalPath;
  status: 'EMPTY' | 'EXISTING_SPACE' | 'INTERRUPTED_SETUP' | 'NOT_PLANNING_SPACE' | 'INACCESSIBLE';
  existingSpace?: {
    name: string;
    database: LocalPath;
    setupCompletedAt: string;
    lastUsedAt: string | null;
    schemaCompatibility: 'CURRENT' | 'UPGRADE_REQUIRED' | 'NEWER_THAN_APP' | 'UNREADABLE';
    schemaVersion: string | null;
    appSchemaVersion: string;
  };
  interruptedSetup?: {
    name: string;
    kind: SetupKind;
    steps: SetupStepVO[];
    lastAttemptAt: string;
  };
  suggestedSubdirectory?: LocalPath;
  inaccessibleReason?: SetupLocationInaccessibleReason;
  cloudSync: CloudSyncVO;
}

export interface SetupLocationDTO {
  location: string;
}

export interface StartSetupDTO extends SetupLocationDTO {
  name: string;
  zoneId: string;
  boundaryTime: string;
}

export interface UseExistingPlanningSpaceDTO extends SetupLocationDTO {
  confirmedUpgrade?: {
    fromSchemaVersion: string;
    toSchemaVersion: string;
  };
}
