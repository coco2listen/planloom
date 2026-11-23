import type { ReactNode } from 'react';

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
  pendingRelocation?: RelocationVO | null;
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
  'business-day': {
    id: 'business-day',
    title: '业务日期',
    destination: { to: '/settings', search: { category: 'business-day' } },
  },
  schedule: {
    id: 'schedule',
    title: '作息',
    destination: { to: '/schedule', search: {} },
  },
  ai: {
    id: 'ai',
    title: 'AI 集成',
    destination: { to: '/settings', search: { category: 'ai' } },
  },
} as const;

export type WelcomeTask = (typeof welcomeDestinations)[keyof typeof welcomeDestinations] & {
  value?: string;
  // 有摘要时，行尾以摘要链接替代默认操作按钮
  summary?: ReactNode;
  state: 'done' | 'todo' | 'optional' | 'error';
};
