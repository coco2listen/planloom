import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import { date, id, queryPath, text, timestamp, version } from "./schemas.js";
import {
  dayNote, dayNoteKind as dayKind, dayNotes, dayNotesFor, noteContent, queryText, stageText, stripNoteWhitespace,
  taskNote, taskNoteKind as taskKind, taskNotesFor,
} from "../protocol/notes.js";
import { registerReadTool } from "./tools.js";
import { registerWriteTool } from "./write.js";

const stageName = stageText.optional();
const content = noteContent.describe("Complete confirmed note text, including any text you want to retain. Use an empty string to clear it.");
const expectedContent = (value: string) => stripNoteWhitespace(value) ? value : null;
const expectedStage = (stage?: string) => stage === undefined ? null : stripNoteWhitespace(stage);

const notesForTask = (taskId: string) => `/api/tasks/${taskId}/notes`;
const notesForDay = (businessDate: string) => `/api/days/${businessDate}/notes`;

const executionFact = z.object({
  businessDate: date, kind: z.enum(["PLAN_ITEM", "UNPLANNED_ACTIVITY"]), id, title: text,
  executionStatus: z.enum(["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "INCOMPLETE"]).nullable(),
  actualSeconds: version.nullable(), note: text.nullable(), noteVoided: z.boolean(),
  executionPosition: text.nullable(), issue: text.nullable(),
  segments: z.array(z.looseObject({
    segmentId: id, businessDate: date, startedAt: timestamp, endedAt: timestamp.nullable(),
  })),
});
const executionFacts = z.object({ items: z.array(executionFact), total: version, nextCursor: text.nullable() });

export function registerNoteTools(server: McpServer) {
  registerReadTool(server, "list_task_notes", {
    description: "Read current notes for a task or subtask. Supply the exact internal stage name to retrieve only that stage, including notes originally written on earlier days. Facts describe an occurrence. Experiences can inform relevant estimates.",
    inputSchema: z.strictObject({ taskId: id, stageName }),
    request: ({ taskId, ...query }) => ({ path: queryPath(notesForTask(taskId), query), responses: { 200: taskNotesFor(taskId, query.stageName) } }),
  });

  registerReadTool(server, "search_task_execution_facts", {
    description: "Find actual planned and unplanned execution for one candidate task or subtask, including dates outside its seven most recent execution days. Supply a literal keyword or inclusive carrier business-date bounds. Voided note text cannot match and is never returned. Continue with the same filters and the returned cursor.",
    inputSchema: z.strictObject({
      taskId: id, q: queryText.regex(/^[^\x00]*$/).optional(), dateFrom: date.optional(), dateTo: date.optional(),
      before: text.min(1).max(512).optional(), limit: z.int().min(1).max(30).optional(),
    }).refine(({ dateFrom, dateTo, q }) => Boolean(dateFrom || dateTo || q) && !(dateFrom && dateTo && dateFrom > dateTo),
      { error: "Provide q or valid inclusive date bounds." }),
    request: ({ taskId, ...query }) => ({
      path: queryPath(`/api/tasks/${taskId}/execution-facts`, query), responses: { 200: executionFacts },
    }),
  });

  registerWriteTool(server, "update_task_note", {
    legacyIdempotency: false,
    description: "Save only the user's authorized fact or experience for a task, subtask, or named internal stage. Read the existing note before continuing it, and include text the user wants to retain. The note has no effect on task scope, completion, schedules or long-term rules.",
    inputSchema: z.strictObject({ taskId: id, stageName, kind: taskKind, content }),
    request: ({ taskId, ...body }) => ({
      path: notesForTask(taskId), method: "PUT", body, responses: {
        200: taskNote.refine(note => BigInt(note.taskId) === BigInt(taskId) && note.stageName === expectedStage(body.stageName)
          && note.kind === body.kind && note.content === expectedContent(body.content)),
      },
    }),
    readBack: async ({ taskId, stageName, kind, content }, read) => {
      const { data } = await read({ path: queryPath(notesForTask(taskId), { stageName }), responses: { 200: taskNotesFor(taskId, stageName) } });
      const current = data.items.find(note => note.kind === kind && note.stageName === expectedStage(stageName));
      const observed = current?.content ?? null;
      return {
        goalReached: observed === expectedContent(content),
        fields: { taskId, stageName: expectedStage(stageName), kind, content: observed,
          updatedAt: current?.updatedAt ?? null },
      };
    },
  });

  registerReadTool(server, "get_day_notes", {
    description: "Read current notes for an exact business date, even without a formal plan. DATE_REQUIREMENT applies only to the stated business date.",
    inputSchema: z.strictObject({ businessDate: date }),
    request: ({ businessDate }) => ({ path: notesForDay(businessDate), responses: { 200: dayNotesFor(businessDate) } }),
  });

  registerReadTool(server, "search_day_notes", {
    description: "Find day notes by a literal substring or inclusive business-date bounds, optionally narrowed by kind. With q alone, older matches remain in the results. Use dated requirements only on their own dates and draw on experiences only for relevant work.",
    inputSchema: z.strictObject({
      dateFrom: date.optional(), dateTo: date.optional(), q: queryText.optional(),
      kind: dayKind.optional(),
    }).refine(({ dateFrom, dateTo, q }) => Boolean(dateFrom || dateTo || q) && !(dateFrom && dateTo && dateFrom > dateTo),
      { error: "Provide q or valid inclusive date bounds." }),
    request: query => ({ path: queryPath("/api/day-notes", query), responses: { 200: dayNotes } }),
  });

  registerWriteTool(server, "update_day_note", {
    legacyIdempotency: false,
    description: "Save the user's authorized one-time FACT, date-specific DATE_REQUIREMENT, or relevant EXPERIENCE. Use only DATE_REQUIREMENT for a future business date. Confirm inferred ongoing preferences with the user and use existing rule, decision or schedule operations and approvals.",
    inputSchema: z.strictObject({ businessDate: date, kind: dayKind, content }),
    request: ({ businessDate, ...body }) => ({
      path: notesForDay(businessDate), method: "PUT", body, responses: {
        200: dayNote.refine(note => note.businessDate === businessDate && note.kind === body.kind
          && note.content === expectedContent(body.content)),
      },
    }),
    readBack: async ({ businessDate, kind, content }, read) => {
      const { data } = await read({ path: notesForDay(businessDate), responses: { 200: dayNotesFor(businessDate) } });
      const current = data.items.find(note => note.businessDate === businessDate && note.kind === kind);
      const observed = current?.content ?? null;
      return {
        goalReached: observed === expectedContent(content),
        fields: { businessDate, kind, content: observed, updatedAt: current?.updatedAt ?? null },
      };
    },
  });
}
