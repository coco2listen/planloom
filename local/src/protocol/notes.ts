import { z } from "zod/v4";
import { date, id, text, timestamp, version } from "./primitives.js";

// 与 Java String.strip() / isBlank() 相同，保留不换行空格。
const blank = "[\\t-\\r\\u001c-\\u0020\\u1680\\u2000-\\u2006\\u2008-\\u200a\\u2028\\u2029\\u205f\\u3000]";
const leadingBlank = new RegExp("^" + blank + "+");
const trailingBlank = new RegExp(blank + "+(?![\\s\\S])");
export const stripNoteWhitespace = (value: string) => value.replace(leadingBlank, "").replace(trailingBlank, "");
export const noteContent = text.max(4000).regex(/^[^\x00]*$/);
export const stageText = text.min(1).max(200).regex(/^[^\x00]*$/).refine(value => stripNoteWhitespace(value) !== "");
export const queryText = text.min(1).max(200).refine(value => stripNoteWhitespace(value) !== "");

const taskTarget = z.object({
  taskId: id, stageName: stageText.nullable(), kind: z.enum(["FACT", "EXPERIENCE"]),
});
const dayTarget = z.object({
  businessDate: date, kind: z.enum(["FACT", "DATE_REQUIREMENT", "EXPERIENCE"]),
});
const noteBody = { content: noteContent.nullable(), updatedAt: timestamp.nullable() };
const storedBody = { content: noteContent.min(1), updatedAt: timestamp };
const complete = ({ content, updatedAt }: { content: string | null; updatedAt: string | null }) =>
  (content === null) === (updatedAt === null);

export const taskNoteKind = taskTarget.shape.kind;
export const dayNoteKind = dayTarget.shape.kind;
export const taskNote = taskTarget.extend(noteBody).refine(complete);
export const dayNote = dayTarget.extend(noteBody).refine(complete);

function noteList<T>(item: z.ZodType<T>, key: (entry: T) => string) {
  return z.object({ items: z.array(item), total: version }).refine(({ items, total }) =>
    items.length === total && new Set(items.map(key)).size === total);
}

export const taskNotes = noteList(taskTarget.extend(storedBody),
  note => JSON.stringify([note.taskId, note.stageName, note.kind]));
export const dayNotes = noteList(dayTarget.extend(storedBody), note => note.businessDate + ":" + note.kind);

export const taskNotesFor = (taskId: string, stageName?: string) => taskNotes.refine(({ items }) =>
  items.every(note => BigInt(note.taskId) === BigInt(taskId)
    && (stageName === undefined || note.stageName === stripNoteWhitespace(stageName))));
export const dayNotesFor = (businessDate: string) => dayNotes.refine(({ items }) =>
  items.every(note => note.businessDate === businessDate));
