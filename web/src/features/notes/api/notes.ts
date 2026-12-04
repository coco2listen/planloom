import { z } from 'zod';
import { request, TransportError } from '../../../lib/http';

const noteKind = z.enum(['FACT', 'DATE_REQUIREMENT', 'EXPERIENCE']);
const note = z.object({
  kind: noteKind,
  stageName: z.string().nullable().optional(),
  content: z.string().nullable(),
});
const noteList = z.object({ items: z.array(note.extend({ content: z.string() })), total: z.number() });

export type Note = z.infer<typeof note>;
export type NoteKind = z.infer<typeof noteKind>;
export type NoteTarget = Pick<Note, 'kind' | 'stageName'>;
export type NoteResource = { taskId: string } | { businessDate: string; future?: boolean };

export function notePath(resource: NoteResource) {
  return 'taskId' in resource ? `/api/tasks/${resource.taskId}/notes` : `/api/days/${resource.businessDate}/notes`;
}

export function sameNote(note: NoteTarget, target: NoteTarget) {
  return note.kind === target.kind && (note.stageName ?? null) === (target.stageName ?? null);
}

export async function getNotes(path: string, signal?: AbortSignal) {
  const { data } = await request<unknown>(path, { signal });
  return noteList.parse(data.data).items;
}

export async function saveNote(path: string, target: NoteTarget, content: string) {
  const { data, status } = await request<unknown>(path, {
    method: 'PUT',
    json: { kind: target.kind, ...(target.stageName ? { stageName: target.stageName } : {}), content },
  });
  const parsed = note.safeParse(data.data);
  if (!parsed.success || !sameNote(parsed.data, target) || parsed.data.content !== (content || null)) {
    throw new TransportError(true, undefined, true, status);
  }
}
