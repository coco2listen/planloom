import { useEffectEvent, useLayoutEffect, useRef } from 'react';

export function useListReturn(id: string | undefined, ready: boolean, restore: (id: string) => void, consumed: (id: string) => void) {
  const restored = useRef<string | undefined>(undefined);
  const returnToList = useEffectEvent((id: string) => {
    if (document.activeElement === document.body) restore(id);
    consumed(id);
  });
  useLayoutEffect(() => {
    if (!id) {
      restored.current = undefined;
    } else if (ready && restored.current !== id) {
      restored.current = id;
      returnToList(id);
    }
  }, [id, ready]);
  return restored;
}
