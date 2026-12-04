import { dayNote, dayNotesFor } from '../../../../../local/src/protocol/notes.js';
import { readNotes, writeNote, type NoteTarget } from '../../../lib/planning-note';

export const dayNotesPath = (businessDate: string) => `/api/days/${businessDate}/notes`;

export function getDayNotes(businessDate: string, signal?: AbortSignal) {
  return readNotes(dayNotesPath(businessDate), dayNotesFor(businessDate), signal);
}

export function saveDayNote(businessDate: string, target: NoteTarget, content: string) {
  return writeNote(dayNotesPath(businessDate), { kind: target.kind, content }, dayNote,
    note => note.businessDate === businessDate && note.kind === target.kind);
}
