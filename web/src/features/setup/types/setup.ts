export interface LocalPath {
  path: string;
  displayPath: string;
}

export interface CloudSyncVO {
  state: 'NONE' | 'SYNCED' | 'POSSIBLY_SYNCED';
  provider?: 'ICLOUD_DRIVE' | 'DROPBOX' | 'ONEDRIVE' | 'GOOGLE_DRIVE' | 'BOX' | 'OTHER';
}

export interface RelocationVO {
  mode: 'MOVE' | 'NEW';
  directory: string;
  deleteOldDirectory: boolean;
}

export interface PlanningSpaceVO {
  directory: string;
  status: 'AVAILABLE' | 'UNAVAILABLE';
  reason?: string | null;
  backupPath?: string | null;
  residualPath?: string | null;
  relocationFailure?: string | null;
  relocationFailureTargetPath?: string | null;
  pendingRelocation?: (RelocationVO & { id: string }) | null;
  location: LocalPath;
  database: LocalPath;
  appDirectory: LocalPath;
  logDirectory: LocalPath;
  cloudSync: CloudSyncVO;
}
