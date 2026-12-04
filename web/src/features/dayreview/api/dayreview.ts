import { useQuery } from '@tanstack/react-query';
import { request } from '../../../lib/http';
import type { DayReviewVO } from '../types/dayreview';

export const dayReviewQueryKey = (date: string) => [`/api/days/${date}/review`] as const;

export function useGetDayReview(date: string, enabled = true) {
  const queryKey = dayReviewQueryKey(date);
  return useQuery({
    queryKey,
    queryFn: ({ signal }) => request<DayReviewVO>(queryKey[0], { signal }).then(response => response.data.data),
    enabled,
    refetchInterval: 5000,
  });
}
