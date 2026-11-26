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

export interface WelcomeProgressVO {
  aiSkipped: boolean | null;
  completedAt: string | null;
}

export const welcomeDestinations = {
  settings: {
    id: 'settings',
    title: '设置',
    destination: { to: '/settings', search: {} },
  },
  schedule: {
    id: 'schedule',
    title: '作息',
    destination: { to: '/schedule', search: {} },
  },
} as const;

export type WelcomeTask = Omit<(typeof welcomeDestinations)[keyof typeof welcomeDestinations], 'title'> & {
  title: string;
  value?: string;
  state: 'done' | 'todo';
};
