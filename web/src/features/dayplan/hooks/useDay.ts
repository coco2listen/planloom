import { useQueryClient } from '@tanstack/react-query';
import {
  getGetDayPlanQueryKey, getGetDraftQueryKey, getListDraftRevisionsQueryKey, getListPlanVersionsQueryKey,
  useGetDayPlan, useListActivityTags,
} from '../../../api/generated/endpoints';

export function useDay(date: string) {
  const client = useQueryClient();
  const plan = useGetDayPlan(date, {
    query: { select: (response) => response.data.data, refetchInterval: 5000 },
  });
  const tags = useListActivityTags(undefined, {
    query: { select: (response) => response.data.data.items },
  });
  async function refresh(throwOnError = false) {
    const options = { throwOnError };
    await Promise.all([
      client.invalidateQueries({ queryKey: getGetDayPlanQueryKey(date) }, options),
      client.invalidateQueries({ queryKey: getGetDraftQueryKey(date) }, options),
      client.invalidateQueries({ queryKey: getListDraftRevisionsQueryKey(date) }, options),
      client.invalidateQueries({ queryKey: getListPlanVersionsQueryKey(date) }, options),
    ]);
  }
  return { plan, tags, refresh };
}
