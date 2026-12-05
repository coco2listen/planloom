import { z } from "zod/v4";
import { goal, goalDetailCore } from "../protocol/goal.js";
import { id, text } from "./schemas.js";

export const goalDetailResponse = z.looseObject({ goal, ...goalDetailCore });
export const createdGoalResponse = z.looseObject({
  goal: goalDetailResponse,
  idMappings: z.array(z.looseObject({ clientRef: text, type: z.enum(["PHASE", "TASK"]), id })),
});
