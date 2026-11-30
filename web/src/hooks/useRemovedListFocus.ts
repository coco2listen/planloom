import { useEffect, useEffectEvent, useLayoutEffect, useRef } from 'react';

export function useRemovedListFocus<View>(ready: boolean, restore: (view: View) => void) {
  const focused = useRef<{ element: HTMLElement; view: View }>(undefined);
  const restoreFocus = useEffectEvent(restore);

  useLayoutEffect(() => {
    const previous = focused.current;
    if (!ready || !previous || previous.element.isConnected) return;
    focused.current = undefined;
    if (document.activeElement === document.body) restoreFocus(previous.view);
  });

  useEffect(() => {
    function release(event: Event) {
      const element = focused.current?.element;
      if (element && event.target instanceof Node && !element.contains(event.target)) focused.current = undefined;
    }
    document.addEventListener('focusin', release);
    document.addEventListener('pointerdown', release);
    return () => {
      document.removeEventListener('focusin', release);
      document.removeEventListener('pointerdown', release);
    };
  }, []);

  return focused;
}
