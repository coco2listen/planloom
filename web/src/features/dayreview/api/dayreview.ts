import { useQuery } from '@tanstack/react-query';
import { request } from '../../../lib/http';
import type { DayReviewConfirmationVO, DayReviewVO } from '../types/dayreview';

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

export function confirmDayReview(date: string, headers: HeadersInit) {
  return request<DayReviewConfirmationVO>(dayReviewQueryKey(date)[0] + '/confirmation', { method: 'POST', headers });
}
