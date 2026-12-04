import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import { date, id, queryPath, text, timestamp, version } from "./schemas.js";
import { registerReadTool } from "./tools.js";
import { registerWriteTool } from "./write.js";

const taskKind = z.enum(["FACT", "EXPERIENCE"]);
const dayKind = z.enum(["FACT", "DATE_REQUIREMENT", "EXPERIENCE"]);
const stageName = text.min(1).max(200).regex(/\S/).optional();
const content = text.max(4000).describe("Complete confirmed note text, including any text you want to retain. Use an empty string to clear it.");
const noteText = { content: text.nullable(), updatedAt: timestamp.nullable() };
const taskNote = z.object({ taskId: id, stageName: text.nullable(), kind: taskKind, ...noteText });
export const dayNote = z.object({ businessDate: date, kind: dayKind, ...noteText });
const taskNotes = z.object({ items: z.array(taskNote), total: version });
const dayNotes = z.object({ items: z.array(dayNote), total: version });

const notesForTask = (taskId: string) => `/api/tasks/${taskId}/notes`;
const notesForDay = (businessDate: string) => `/api/days/${businessDate}/notes`;

// 与服务端的 Java String.isBlank() 使用相同的空白字符。
const cleared = /^[\t-\r\u001c-\u0020\u1680\u2000-\u2006\u2008-\u200a\u2028\u2029\u205f\u3000]*$/;

export function registerNoteTools(server: McpServer) {
  registerReadTool(server, "list_task_notes", {
    description: "Read current notes for a task or subtask. Supply the exact internal stage name to retrieve only that stage, including notes originally written on earlier days. Facts describe an occurrence. Experiences can inform relevant estimates.",
    inputSchema: z.strictObject({ taskId: id, stageName }),
    request: ({ taskId, ...query }) => ({ path: queryPath(notesForTask(taskId), query), responses: { 200: taskNotes } }),
  });

  registerWriteTool(server, "update_task_note", {
    description: "Save only the user's authorized fact or experience for a task, subtask, or named internal stage. Read the existing note before continuing it, and include text the user wants to retain. The note has no effect on task scope, completion, schedules or long-term rules.",
    inputSchema: z.strictObject({ taskId: id, stageName, kind: taskKind, content }),
    request: ({ taskId, ...body }) => ({
      path: notesForTask(taskId), method: "PUT", body, responses: { 200: taskNote },
    }),
    readBack: async ({ taskId, stageName, kind, content }, read) => {
      const { data } = await read({ path: queryPath(notesForTask(taskId), { stageName }), responses: { 200: taskNotes } });
      const current = data.items.find(note => BigInt(note.taskId) === BigInt(taskId)
        && note.kind === kind && (stageName !== undefined || note.stageName === null));
      const observed = current?.content ?? null;
      return {
        goalReached: observed === (cleared.test(content) ? null : content),
        fields: { taskId, stageName: current?.stageName ?? stageName ?? null, kind, content: observed,
          updatedAt: current?.updatedAt ?? null },
      };
    },
  });

  registerReadTool(server, "get_day_notes", {
    description: "Read current notes for an exact business date, even without a formal plan. DATE_REQUIREMENT applies only to the stated business date.",
    inputSchema: z.strictObject({ businessDate: date }),
    request: ({ businessDate }) => ({ path: notesForDay(businessDate), responses: { 200: dayNotes } }),
  });

  registerReadTool(server, "search_day_notes", {
    description: "Find day notes by a literal substring or inclusive business-date bounds, optionally narrowed by kind. With q alone, older matches remain in the results. Use dated requirements only on their own dates and draw on experiences only for relevant work.",
    inputSchema: z.strictObject({
      dateFrom: date.optional(), dateTo: date.optional(), q: text.min(1).max(200).regex(/\S/).optional(),
      kind: dayKind.optional(),
    }).refine(({ dateFrom, dateTo, q }) => Boolean(dateFrom || dateTo || q) && !(dateFrom && dateTo && dateFrom > dateTo),
      { error: "Provide q or valid inclusive date bounds." }),
    request: query => ({ path: queryPath("/api/day-notes", query), responses: { 200: dayNotes } }),
  });

  registerWriteTool(server, "update_day_note", {
    description: "Save the user's authorized one-time FACT, date-specific DATE_REQUIREMENT, or relevant EXPERIENCE. Use only DATE_REQUIREMENT for a future business date. Confirm inferred ongoing preferences with the user and use existing rule, decision or schedule operations and approvals.",
    inputSchema: z.strictObject({ businessDate: date, kind: dayKind, content }),
    request: ({ businessDate, ...body }) => ({
      path: notesForDay(businessDate), method: "PUT", body, responses: { 200: dayNote },
    }),
    readBack: async ({ businessDate, kind, content }, read) => {
      const { data } = await read({ path: notesForDay(businessDate), responses: { 200: dayNotes } });
      const current = data.items.find(note => note.businessDate === businessDate && note.kind === kind);
      const observed = current?.content ?? null;
      return {
        goalReached: observed === (cleared.test(content) ? null : content),
        fields: { businessDate, kind, content: observed, updatedAt: current?.updatedAt ?? null },
      };
    },
  });
}
