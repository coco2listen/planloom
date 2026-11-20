import { z } from 'zod';

export const snowflakeIdSchema = z.string().regex(/^[0-9]{1,19}$/);
