import { useMutation } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useRef } from 'react';

export function useDebouncedSave<Draft, Receipt>({
  scope, draft, enabled, write, confirm,
}: {
  scope: string;
  draft: Draft | undefined;
  enabled: boolean;
  write: (draft: Draft) => Promise<Receipt>;
  confirm: (receipt: Receipt, submitted: Draft) => void | Promise<void>;
}) {
  const save = useMutation({
    scope: { id: scope },
    mutationFn: write,
    onSuccess: confirm,
  });
  const submitted = useRef<Draft>(undefined);
  const send = useEffectEvent((next: Draft) => {
    submitted.current = next;
    save.mutate(next);
  });
  useEffect(() => {
    if (!enabled || draft === undefined || draft === submitted.current) return;
    const timer = window.setTimeout(() => send(draft), 350);
    return () => window.clearTimeout(timer);
  }, [draft, enabled]);

  return {
    isPending: save.isPending,
    isSuccess: save.isSuccess,
    error: save.variables === draft ? save.error : null,
    retry: () => {
      if (enabled && draft !== undefined && !save.isPending) {
        submitted.current = draft;
        save.mutate(draft);
      }
    },
  };
}
