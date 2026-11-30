import { statsDimensions, statsPeriods } from '../types/stats';
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { request } from '../../../lib/http';
import type { StatsSearch, StatsVO } from '../types/stats';

const filters = /^(ALL|UNASSIGNED|[0-9]{1,19})$/;
const periodSchema = z.enum(statsPeriods);
const dimensionSchema = z.enum(statsDimensions);
const dateSchema = z.iso.date();

export function statsSearch(search: Record<string, unknown>): StatsSearch {
  const dimension = dimensionSchema.safeParse(search.dimension).data;
  const filter = typeof search.filter === 'string' && filters.test(search.filter) ? search.filter : undefined;
  return {
    period: periodSchema.safeParse(search.period).data,
    anchor: dateSchema.safeParse(search.anchor).data,
    dimension,
    filter: dimension === 'ACTIVITY_TAG' && filter === 'UNASSIGNED' ? undefined : filter,
  };
}

export const statsQueryKey = ['/api/stats'] as const;

export function useStats(search: StatsSearch) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    if (value !== undefined) params.set(key, value);
  }
  const query = params.size ? '?' + params : '';
  return useQuery<StatsVO>({
    queryKey: [...statsQueryKey, search],
    queryFn: ({ signal }) => request<StatsVO>(statsQueryKey[0] + query, { signal }).then(response => response.data.data),
    refetchInterval: 5000,
  });
}
