import { z } from "zod/v4";

export const goalStatus = z.enum(["ACTIVE", "PAUSED", "COMPLETED", "CANCELLED"]);
