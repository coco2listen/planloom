import { useGetHealth } from '../app/service-health';
import { getPlanningSpace, useGetPlanningSpace } from '../features/setup/api/setup';

export function useEditorPlanningSpace() {
  const health = useGetHealth(undefined, false);
  const service = health.data?.data.data;
  const identity = useGetPlanningSpace({ pid: service?.pid, enabled: service?.status === 'UP' && !health.isError });
  const space = identity.data?.data.data;
  return space?.status === 'AVAILABLE' ? space.database.path : undefined;
}

export async function checkEditorPlanningSpace(space: string) {
  const { data: { data: current } } = await getPlanningSpace();
  if (current.status !== 'AVAILABLE') throw new Error('当前规划空间不可用，请恢复连接后再保存。');
  if (space !== current.database.path) throw new Error('规划空间已切换。请回到原规划空间继续编辑。');
}

export type EditorSelection = {
  field: string;
  start: number | null;
  end: number | null;
  direction: 'forward' | 'backward' | 'none' | null;
};

export function readEditorSelection(target: EventTarget): EditorSelection | undefined {
  if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
  const field = target.dataset.editField;
  if (field) return { field, start: target.selectionStart, end: target.selectionEnd, direction: target.selectionDirection };
}

export function restoreEditorSelection(id: string, selection: EditorSelection) {
  const field = document.getElementById(id + selection.field);
  if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) || field.disabled) return false;
  field.focus({ preventScroll: true });
  if (selection.start !== null && selection.end !== null) {
    field.setSelectionRange(selection.start, selection.end, selection.direction ?? undefined);
  }
  return true;
}

export function readEditorDraft<T>(key: string): T | undefined {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? 'null') ?? undefined;
  } catch {
    return undefined;
  }
}

export function storeEditorDraft<T>(key: string, value: T | undefined) {
  try {
    if (value === undefined) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 会话存储不可用时，当前页面仍可继续编辑。
  }
}
