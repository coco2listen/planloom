import { taskNote, taskNotesFor } from '../../../../../local/src/protocol/notes.js';
import { readNotes, sameNote, writeNote, type NoteTarget } from '../../../lib/planning-note';

export const taskNotesPath = (taskId: string) => `/api/tasks/${taskId}/notes`;

export function getTaskNotes(taskId: string, signal?: AbortSignal) {
  return readNotes(taskNotesPath(taskId), taskNotesFor(taskId), signal);
}

export function saveTaskNote(taskId: string, target: NoteTarget, content: string) {
  return writeNote(taskNotesPath(taskId),
    { kind: target.kind, ...(target.stageName ? { stageName: target.stageName } : {}), content },
    taskNote, note => BigInt(note.taskId) === BigInt(taskId) && sameNote(note, target));
}
