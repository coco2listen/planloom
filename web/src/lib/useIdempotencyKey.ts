import { useRef } from 'react';

export function useIdempotencyKey() {
  const last = useRef<{ request: string; key: string }>(undefined);
  return {
    headers(payload: unknown) {
      const request = JSON.stringify(payload);
      if (!last.current || last.current.request !== request) {
        last.current = { request, key: crypto.randomUUID() };
      }
      return { headers: { 'Idempotency-Key': last.current.key } };
    },
    clear() { last.current = undefined; },
  };
}
