import type { CloudSyncVO, LocalPath } from '../../setup/types/setup';

type SnapshotFileState = 'NONE' | 'CURRENT' | 'STALE' | 'REMOVED' | 'RESIDUE';
type SnapshotFailureCode = 'DISK_FULL' | 'PERMISSION_DENIED' | 'ATOMIC_REPLACE_UNSUPPORTED'
  | 'TIMEOUT' | 'IO_ERROR' | 'DATA_READ_FAILED';
type SnapshotStaleCause = 'PERMANENT_DELETION' | 'NOTES_EXCLUDED';

export interface SnapshotStatusVO {
  file: LocalPath;
  includeNotes: boolean;
  version: number;
  fileState: SnapshotFileState;
  lastSuccessAt?: string;
  lastFailure?: { at: string; code: SnapshotFailureCode; detail?: string };
  staleSinceAt?: string;
  staleCauses: SnapshotStaleCause[];
  residue?: { detectedAt: string; causes: SnapshotStaleCause[]; file: LocalPath };
  generationInProgress: boolean;
  cloudSync: CloudSyncVO;
}

export interface UpdateSnapshotSettingsDTO {
  baseVersion: number;
  includeNotes: boolean;
}
