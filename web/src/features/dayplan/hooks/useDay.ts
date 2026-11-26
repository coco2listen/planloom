import { useQueryClient } from '@tanstack/react-query';
import {
  dayPlanQueryKey, draftQueryKey, draftRevisionsQueryKey, planVersionsQueryKey, useGetDayPlan,
} from '../api/dayplan';
import { useListActivityTags } from '../../schedule/api/schedule';
import { dayReviewQueryKey } from '../../dayreview/api/dayreview';
import { statsQueryKey } from '../../stats/api/stats';

export function useDay(date: string) {
  const plan = useGetDayPlan(date, { refetchInterval: 5000 });
  const tags = useDayActivityTags();
  return { plan, tags, refresh: useRefreshDay(date) };
}

export function useDayActivityTags() {
  return useListActivityTags(undefined, { select: response => response.data.data.items });
}

export function useRefreshDay(date: string) {
  const client = useQueryClient();
  async function refresh(throwOnError = false, cancelRefetch = false) {
    const options = { throwOnError, cancelRefetch };
    await Promise.all([
      client.invalidateQueries({ queryKey: ['tasks'] }, options),
      client.invalidateQueries({ queryKey: ['due-review-rounds'] }, options),
      client.invalidateQueries({ queryKey: ['goals'] }, options),
      client.invalidateQueries({ queryKey: statsQueryKey }, options),
      client.invalidateQueries({ queryKey: dayPlanQueryKey(date) }, options),
      client.invalidateQueries({ queryKey: dayReviewQueryKey(date) }, options),
      client.invalidateQueries({ queryKey: draftQueryKey(date) }, options),
      client.invalidateQueries({ queryKey: draftRevisionsQueryKey(date) }, options),
      client.invalidateQueries({ queryKey: planVersionsQueryKey(date) }, options),
    ]);
  }
  return refresh;
}
