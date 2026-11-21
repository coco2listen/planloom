import { useQueryClient } from '@tanstack/react-query';
import {
  dayPlanQueryKey, draftQueryKey, draftRevisionsQueryKey, planVersionsQueryKey, useGetDayPlan,
} from '../api/dayplan';
import { useListActivityTags } from '../../schedule/api/schedule';

export function useDay(date: string) {
  const client = useQueryClient();
  const plan = useGetDayPlan(date, { refetchInterval: 5000 });
  const tags = useListActivityTags(undefined, {
    select: (response) => response.data.data.items,
  });
  async function refresh(throwOnError = false) {
    const options = { throwOnError };
    await Promise.all([
      client.invalidateQueries({ queryKey: ['tasks'] }, options),
      client.invalidateQueries({ queryKey: ['due-review-rounds'] }, options),
      client.invalidateQueries({ queryKey: ['goals'] }, options),
      client.invalidateQueries({ queryKey: dayPlanQueryKey(date) }, options),
      client.invalidateQueries({ queryKey: draftQueryKey(date) }, options),
      client.invalidateQueries({ queryKey: draftRevisionsQueryKey(date) }, options),
      client.invalidateQueries({ queryKey: planVersionsQueryKey(date) }, options),
    ]);
  }
  return { plan, tags, refresh };
}
