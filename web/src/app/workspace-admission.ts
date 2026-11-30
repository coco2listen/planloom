import { createContext } from 'react';

interface WorkspaceAdmission {
  generation: number;
  ready: boolean;
  readOnly: boolean;
  workspace?: { pid: number; path: string };
  identityError?: unknown;
}

const unavailable: WorkspaceAdmission = { generation: 0, ready: false, readOnly: false };
let current = unavailable;

export const WorkspaceAdmissionContext = createContext<WorkspaceAdmission>(unavailable);

export function getWorkspaceAdmission() {
  return current;
}

export function publishWorkspaceAdmission(admission: WorkspaceAdmission) {
  current = admission;
  return () => {
    if (current === admission) current = unavailable;
  };
}
