import { z } from "zod/v4";
import { pendingChangeResponse } from "./pending-change-response.js";
import { id, text, version } from "./schemas.js";

import { goal, goalDetailCore } from "../protocol/goal.js";
import { goalImpact, milestoneImpact, milestonePostpone, phaseSwitch, routeChange } from "../protocol/goal-proposals.js";
export { goalListResponse, milestoneResponse, phaseResponse, priority } from "../protocol/goal.js";

const count = version;
export const goalDetailResponse = z.looseObject({
  goal,
  pendingChanges: z.array(pendingChangeResponse),
  ...goalDetailCore,
});

export const createdGoalResponse = z.looseObject({
  goal: goalDetailResponse,
  idMappings: z.array(z.looseObject({ clientRef: text, type: z.enum(["PHASE", "MILESTONE", "TASK"]), id })),
});

export const updatedGoalResponse = z.looseObject({
  goal,
  impact: z.looseObject({ openMilestoneCount: count, todoTaskCount: count }).optional(),
});

export const goalPauseResponse = pendingChangeResponse.safeExtend({ changeType: z.literal("GOAL_PAUSE"), goalPause: goalImpact });
export const goalResumeResponse = pendingChangeResponse.safeExtend({ changeType: z.literal("GOAL_RESUME"), goalResume: goalImpact });
export const goalCancelResponse = pendingChangeResponse.safeExtend({ changeType: z.literal("GOAL_CANCEL"), goalCancel: goalImpact });
export const milestonePauseResponse = pendingChangeResponse.safeExtend({
  changeType: z.literal("MILESTONE_PAUSE"), milestonePause: milestoneImpact,
});
export const milestoneResumeResponse = pendingChangeResponse.safeExtend({
  changeType: z.literal("MILESTONE_RESUME"), milestoneResume: milestoneImpact,
});
export const milestoneCancelResponse = pendingChangeResponse.safeExtend({
  changeType: z.literal("MILESTONE_CANCEL"), milestoneCancel: milestoneImpact,
});
export const milestonePostponeResponse = pendingChangeResponse.safeExtend({
  changeType: z.literal("MILESTONE_POSTPONE"),
  milestonePostpone,
});
export const phaseSwitchResponse = pendingChangeResponse.safeExtend({
  changeType: z.literal("PHASE_SWITCH"),
  phaseSwitch,
});
export const routeChangeResponse = pendingChangeResponse.safeExtend({
  changeType: z.literal("ROUTE_CHANGE"),
  routeChange,
});
