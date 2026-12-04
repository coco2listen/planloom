import { useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { pendingChangeCore } from '../../../../../local/src/protocol/pending-change';
import { request } from '../../../lib/http';
import type { PendingChange, PendingChangeAction } from '../types/pending-change';

const reviewResult = z.object(pendingChangeCore);
const reject = z.strictObject({ reason: z.string().max(2000).nullable() });

export function usePendingChangeReview<T extends PendingChange>(id: string) {
  const query = useQueryClient();
  const path = '/api/pending-changes/' + encodeURIComponent(id);
  const validateData = (value: T) => reviewResult.safeParse(value).success && value.pendingChangeId === id;
  const read = () => request<T>(path, { validateData }).then(response => response.data.data);

  async function review(action: PendingChangeAction, reason: string) {
    const json = action === 'REJECT' ? reject.parse({ reason: reason.trim() || null }) : undefined;
    const response = await request<T>(path + '/' + action.toLowerCase(), { method: 'POST', json, validateData });
    return response.data.data;
  }

  function refresh() {
    void query.invalidateQueries({ queryKey: ['goals'] });
    void query.invalidateQueries({ queryKey: ['tasks'] });
    void query.invalidateQueries({ queryKey: ['pending-changes'] });
    void query.invalidateQueries({ queryKey: ['rules'] });
    void query.invalidateQueries({ queryKey: ['app-shell'] });
  }

  return { read, review, refresh };
}
