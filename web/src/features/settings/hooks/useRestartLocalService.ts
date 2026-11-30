import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { queryClient } from '../../../app/providers';
import { ProblemError } from '../../../lib/http';
import { planningSpaceQueryKey } from '../../setup/api/setup';
import { getHealth, healthQueryKey } from '../../../app/service-health';
import { restartLocalService } from '../api/settings';

type RestartState = 'idle' | 'requesting' | 'waiting' | 'offline' | 'failed' | 'incomplete' | 'relocation-changed';

type RestartAttempt = {
  previousPid: number;
  controller: AbortController;
  deadline: number;
  checking: boolean;
};

export function useRestartLocalService(pid: number | undefined) {
  const attempt = useRef<RestartAttempt | undefined>(undefined);
  const [state, setState] = useState<RestartState>('idle');
  const [checking, setChecking] = useState(false);
  const watching = state === 'waiting' || state === 'offline';

  async function restart(relocationId: string) {
    if (!pid || attempt.current) return;
    const controller = new AbortController();
    const current = { previousPid: pid, controller, deadline: 0, checking: false };
    attempt.current = current;
    setState('requesting');
    let next: 'waiting' | 'offline' = 'waiting';
    try {
      await restartLocalService(AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]), current.previousPid, relocationId);
    } catch (error) {
      if (attempt.current !== current) return;
      if (error instanceof ProblemError) {
        if (error.problem.code === 'PLANNING_SPACE_RELOCATION_CHANGED') {
          await queryClient.refetchQueries({ queryKey: planningSpaceQueryKey, type: 'active' });
          if (attempt.current !== current) return;
          attempt.current = undefined;
          setState('relocation-changed');
          return;
        }
        attempt.current = undefined;
        setState(error.problem.code === 'SERVICE_PROCESS_CHANGED' ? 'idle' : 'failed');
        return;
      }
      next = 'offline';
    }
    if (attempt.current !== current) return;
    current.deadline = Date.now() + 10_000;
    setState(next);
  }

  async function checkConnection() {
    const current = attempt.current;
    if (!current || current.checking) return;
    current.checking = true;
    setChecking(true);
    try {
      const health = await getHealth(AbortSignal.any([current.controller.signal, AbortSignal.timeout(2000)]));
      if (attempt.current !== current) return;
      const service = health.data.data;
      if (service.service !== 'planloom' || !Number.isSafeInteger(service.pid) || service.pid <= 0 ||
        (service.status !== 'UP' && service.status !== 'DEGRADED')) {
        setState('offline');
        return;
      }
      const replaced = service.pid !== current.previousPid;
      if (!replaced && Date.now() < current.deadline) return;
      // 截止后原进程仍在线时，读回仍可能待处理的更换安排。
      await queryClient.cancelQueries({ queryKey: healthQueryKey, exact: true });
      queryClient.setQueryData(healthQueryKey, health);
      await queryClient.cancelQueries({ queryKey: planningSpaceQueryKey });
      await queryClient.refetchQueries({ queryKey: planningSpaceQueryKey, type: 'active' });
      if (attempt.current === current) {
        attempt.current = undefined;
        setState(replaced ? 'idle' : 'incomplete');
      }
    } catch {
      if (attempt.current === current) setState('offline');
    } finally {
      current.checking = false;
      if (!current.controller.signal.aborted) setChecking(false);
    }
  }

  const check = useEffectEvent(checkConnection);
  useEffect(() => {
    if (!watching) return;
    void check();
    const timer = window.setInterval(() => void check(), 1500);
    return () => window.clearInterval(timer);
  }, [watching]);

  useEffect(() => () => {
    attempt.current?.controller.abort();
    attempt.current = undefined;
  }, []);

  useEffect(() => {
    setState(current => current === 'failed' || current === 'incomplete' || current === 'relocation-changed' ? 'idle' : current);
  }, [pid]);

  return {
    state, restart, checkConnection, checking,
    busy: watching || state === 'requesting',
    dismissNotice: () => setState('idle'),
  };
}
