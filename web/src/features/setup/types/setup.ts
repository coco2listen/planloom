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
  reason: string | null;
  backupPath: string | null;
  residualPath: string | null;
  relocationFailure: string | null;
  pendingRelocation: RelocationVO | null;
  location: LocalPath;
  database: LocalPath;
  appDirectory: LocalPath;
  logDirectory: LocalPath;
  cloudSync: CloudSyncVO;
}

export interface WelcomeProgressVO {
  aiSkipped: boolean | null;
  completedAt: string | null;
}

export type WelcomeTask = {
  id: 'business-day' | 'schedule' | 'ai';
  title: string;
  value?: string;
  state: 'done' | 'todo' | 'optional' | 'error';
  destination: { to: '/schedule'; search: Record<string, never> } | { to: '/settings'; search: { category: 'business-day' | 'ai' } };
};
