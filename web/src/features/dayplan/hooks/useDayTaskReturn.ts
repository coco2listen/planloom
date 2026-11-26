import { useLocation } from '@tanstack/react-router';
import { useLayoutEffect, useRef, useState, type MouseEvent, type RefObject } from 'react';

type DayTaskReturn = { anchorId: string; scroll: number; selectedId?: string };

export function useDayTaskReturn(ready: boolean, heading: RefObject<HTMLHeadingElement | null>) {
  const path = useLocation({ select: location => location.pathname });
  const key = `planloom:day:task-return:${path}`;
  const [returned] = useState<DayTaskReturn | undefined>(() => {
    const saved = sessionStorage.getItem(key);
    if (!saved) return undefined;
    try {
      return JSON.parse(saved) as DayTaskReturn;
    } catch {
      return undefined;
    }
  });
  const restored = useRef(false);

  useLayoutEffect(() => {
    if (!ready || !returned || restored.current) return;
    const frame = requestAnimationFrame(() => {
      restored.current = true;
      sessionStorage.removeItem(key);
      if (document.activeElement !== document.body) return;
      const anchor = document.getElementById(returned.anchorId) ?? heading.current;
      window.scrollTo(0, returned.scroll);
      anchor?.focus({ preventScroll: true });
      const rect = anchor?.getBoundingClientRect();
      if (anchor && rect && (rect.top < 0 || rect.bottom > window.innerHeight)) anchor.scrollIntoView({ block: 'nearest' });
    });
    return () => cancelAnimationFrame(frame);
  }, [ready, returned, key, heading]);

  function remember(event: MouseEvent<HTMLAnchorElement>, selectedId?: string) {
    if (event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
    const view: DayTaskReturn = { anchorId: event.currentTarget.id, scroll: window.scrollY, selectedId };
    sessionStorage.setItem(key, JSON.stringify(view));
  }

  return { returned, remember };
}
