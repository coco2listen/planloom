import { z } from 'zod';
import { request, TransportError } from './http';

import type { dayNoteKind } from '../../../local/src/protocol/notes.js';

export { stripNoteWhitespace } from '../../../local/src/protocol/notes.js';

export type NoteKind = z.infer<typeof dayNoteKind>;
export type NoteTarget = { kind: NoteKind; stageName?: string | null };
export type Note = NoteTarget & { content: string };

export function sameNote(note: NoteTarget, target: NoteTarget) {
  return note.kind === target.kind && (note.stageName ?? null) === (target.stageName ?? null);
}

export async function readNotes<T>(path: string, response: z.ZodType<{ items: T[] }>,
  signal?: AbortSignal) {
  const { data, status } = await request<unknown>(path, { signal });
  const parsed = response.safeParse(data.data);
  if (status !== 200 || data.code !== 'SUCCESS' || !parsed.success) {
    throw new TransportError(false, undefined, true, status);
  }
  return parsed.data.items;
}

export async function writeNote<T extends { content: string | null }>(path: string,
  body: NoteTarget & { content: string }, response: z.ZodType<T>, matches: (note: T) => boolean) {
  const { data, status } = await request<unknown>(path, { method: 'PUT', json: body });
  const parsed = response.safeParse(data.data);
  if (status !== 200 || data.code !== 'SUCCESS' || !parsed.success || !matches(parsed.data)
    || parsed.data.content !== (body.content || null)) {
    throw new TransportError(true, undefined, true, status);
  }
}
