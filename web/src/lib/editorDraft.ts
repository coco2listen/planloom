import { useQuery } from '@tanstack/react-query';
import { useGetHealth } from '../features/settings/api/health';
import { planningSpaceQueryKey } from '../features/setup/api/setup';
import type { PlanningSpaceVO } from '../features/setup/types/setup';
import { request } from './http';

export function useEditorPlanningSpace() {
  const health = useGetHealth(undefined, false);
  const service = health.data?.data.data;
  return useQuery({
    queryKey: [...planningSpaceQueryKey, service?.pid, 'editor'],
    queryFn: ({ signal }) => readEditorPlanningSpace(signal),
    enabled: service?.status === 'UP' && !health.isError,
    staleTime: Infinity,
  }).data;
}

async function readEditorPlanningSpace(signal?: AbortSignal) {
  const { data: { data: space } } = await request<PlanningSpaceVO>(planningSpaceQueryKey[0], { signal });
  if (space.status !== 'AVAILABLE') throw new Error('当前规划空间不可用，请恢复连接后再保存。');
  return space.database.path;
}

export async function checkEditorPlanningSpace(space: string) {
  if (space !== await readEditorPlanningSpace()) throw new Error('规划空间已切换。请回到原规划空间继续编辑。');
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
