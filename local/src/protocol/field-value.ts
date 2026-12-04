import { z } from "zod/v4";
import { noteContent, stageText, taskNoteKind } from "./notes.js";
import { date, id, reference, text, timeRange, timestamp } from "./primitives.js";

const flag = z.boolean();
const round = z.int32().positive();
export const disposition = z.looseObject({
  kind: z.enum(["CONTINUE", "DEFER", "PAUSE", "CANCEL"]), notBeforeDate: date.nullable(),
});

export const fieldValue = z.discriminatedUnion("type", [
  z.looseObject({ type: z.literal("TEXT"), text }),
  z.looseObject({
    type: z.literal("TASK_NOTE"),
    taskNote: z.object({ stageName: stageText.nullable(), kind: taskNoteKind, content: noteContent }),
  }),
  z.looseObject({ type: z.literal("INTEGER"), integer: z.int() }),
  z.looseObject({ type: z.literal("BOOLEAN"), boolean: flag }),
  z.looseObject({ type: z.literal("DATE"), date }),
  z.looseObject({ type: z.literal("INSTANT"), instant: timestamp }),
  z.looseObject({ type: z.literal("ENUM"), enumValue: text }),
  z.looseObject({ type: z.literal("TIME_RANGE"), timeRange }),
  z.looseObject({ type: z.literal("DISPOSITION"), disposition }),
  z.looseObject({ type: z.literal("REFERENCE"), reference }),
  z.looseObject({ type: z.literal("REFERENCE_LIST"), references: z.array(reference) }),
  z.looseObject({
    type: z.literal("DEPENDENCY_LIST"),
    dependencies: z.array(z.looseObject({ task: reference, unmetReason: text.nullable() })),
  }),
  z.looseObject({
    type: z.literal("ROUTE"), route: z.looseObject({
      phases: z.array(reference),
      precedences: z.array(z.looseObject({ predecessor: reference, successor: reference })),
    }),
  }),
  z.looseObject({
    type: z.literal("RULE_SCOPE"), ruleScope: z.looseObject({
      goals: z.array(reference), dateFrom: date.nullable(), dateTo: date.nullable(),
    }),
  }),
  z.looseObject({
    type: z.literal("EVIDENCE"), evidence: z.looseObject({
      evidence: reference, content: text, linkUrl: text.nullable(),
      localPath: text.nullable(), task: reference.nullable(),
    }),
  }),
  z.looseObject({
    type: z.literal("SCHEDULE_SLOTS"), slots: z.array(z.looseObject({
      startLocal: text, endLocal: text, anchoredStart: flag, anchoredEnd: flag, activityTag: reference,
    })),
  }),
  z.looseObject({
    type: z.literal("ATTRIBUTION_CORRECTION"), attributionCorrection: z.looseObject({
      dateFrom: date, dateTo: date, fromGoal: reference, toGoal: reference.nullable(),
    }),
  }),
  z.looseObject({
    type: z.literal("REVIEW_PASS"), reviewPass: z.looseObject({
      roundNo: round, completionBusinessDate: date, carrier: reference, confirmedOperationId: id.optional(),
    }),
  }),
]).nullable();

export type HistoryFieldValue = Exclude<z.infer<typeof fieldValue>, null>;
export type HistoryReference = z.infer<typeof reference>;
