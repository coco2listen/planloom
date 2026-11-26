import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { getSchedulePage } from '../../schedule/api/schedule';
import { getHealth } from '../../settings/api/health';
import { completeWelcome, welcomeQueryKey } from '../api/setup';

export function useCompleteWelcome(pid: number | undefined) {
  const query = useQueryClient();
  const router = useRouter();
  return useMutation({
    mutationFn: async (fromSettings: boolean) => {
      const health = (await getHealth()).data.data;
      if (health.pid !== pid || health.status !== 'UP') {
        throw new Error('规划空间已变更或无法读取，请重新检查设置。');
      }
      if (fromSettings && !(await getSchedulePage()).data.data.template) return '/welcome';
      const updated = await completeWelcome();
      const queryKey = [...welcomeQueryKey, pid];
      await query.cancelQueries({ queryKey });
      query.setQueryData(queryKey, updated.data.data);
      return '/goals';
    },
    onSuccess: async to => {
      await router.navigate({ to, search: {}, replace: to === '/goals',
        state: { welcomeReturn: to === '/welcome' } });
    },
  });
}
