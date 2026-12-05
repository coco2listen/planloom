import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { snowflakeIdSchema } from '../../../lib/snowflake-id-validation';
import { ProblemError, request } from '../../../lib/http';
import { type Decision, type DecisionList } from '../types/decision';

export function useDecisions() {
  return useQuery({
    queryKey: ['decisions'],
    queryFn: ({ signal }) => request<DecisionList>('/api/decisions', { signal }).then(response => response.data.data),
  });
}

const decisionWriteSchema = z.strictObject({
  question: z.string().min(1).max(2000).refine(value => value.trim().length > 0),
  conclusion: z.string().max(4000).nullable(),
  status: z.enum(['PENDING', 'CONFIRMED', 'SKIPPED']),
  links: z.array(z.strictObject({
    targetType: z.enum(['GOAL', 'PHASE', 'TASK', 'RULE']),
    targetId: snowflakeIdSchema,
  })),
  dependsOnDecisionIds: z.array(snowflakeIdSchema),
});

export type DecisionWrite = z.input<typeof decisionWriteSchema>;

export function useDecisionWrite() {
  const query = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id?: string; input: Partial<DecisionWrite> }) => {
      const path = id ? '/api/decisions/' + encodeURIComponent(id) : '/api/decisions';
      const schema = id ? decisionWriteSchema.partial() : decisionWriteSchema;
      const response = await request<Decision>(path, {
        method: id ? 'PATCH' : 'POST',
        expectedStatus: id ? 200 : 201,
        json: schema.parse(input),
        validateData: value => snowflakeIdSchema.safeParse(value?.decisionId).success
          && (!id || value.decisionId === id),
      });
      return response.data.data;
    },
    onSuccess: () => query.invalidateQueries({ queryKey: ['decisions'] }),
  });
}

const graphCycleSchema = z.object({
  code: z.literal('GRAPH_INVALID'),
  graphViolation: z.object({
    relation: z.literal('DECISION_DEPENDENCY'),
    kind: z.literal('CYCLE'),
    path: z.array(snowflakeIdSchema),
  }),
});

export function decisionCyclePath(error: unknown) {
  const problem = graphCycleSchema.safeParse(error instanceof ProblemError ? error.problem : undefined);
  return problem.data?.graphViolation.path;
}
