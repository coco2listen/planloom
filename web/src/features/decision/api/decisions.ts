import { useQuery } from '@tanstack/react-query';
import { request } from '../../../lib/http';
import type { DecisionList } from '../types/decision';

export function useDecisions() {
  return useQuery({
    queryKey: ['decisions'],
    queryFn: ({ signal }) => request<DecisionList>('/api/decisions', { signal }).then(response => response.data.data),
  });
}
