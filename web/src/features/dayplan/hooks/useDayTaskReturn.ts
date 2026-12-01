import { useLocation } from '@tanstack/react-router';
import { useEffectEvent, useLayoutEffect, useRef, useState, type MouseEvent, type RefObject } from 'react';

type DayTaskReturn = { anchorId: string; scroll: number; selectedId?: string };

export function useDayReturn<View extends { scroll: number }>(key: string, ready: boolean,
  target: (view: View) => HTMLElement | null | undefined, keepVisible = false,
) {
  const [returned] = useState<View | undefined>(() => {
    const saved = sessionStorage.getItem(key);
    if (!saved) return undefined;
    try {
      return JSON.parse(saved) as View;
    } catch {
      return undefined;
    }
  });
  const pending = useRef(Boolean(returned));
  const findTarget = useEffectEvent(target);
  useLayoutEffect(() => {
    if (!ready || !returned || !pending.current) return;
    const frame = requestAnimationFrame(() => {
      pending.current = false;
      sessionStorage.removeItem(key);
      const anchor = findTarget(returned);
      if (anchor === undefined) return;
      window.scrollTo(0, returned.scroll);
      anchor?.focus({ preventScroll: true });
      const rect = keepVisible ? anchor?.getBoundingClientRect() : undefined;
      if (anchor && rect && (rect.top < 0 || rect.bottom > window.innerHeight)) anchor.scrollIntoView({ block: 'nearest' });
    });
    return () => cancelAnimationFrame(frame);
  }, [ready, returned, key, keepVisible]);

  function remember(event: MouseEvent<HTMLAnchorElement>, view: Omit<View, 'scroll'>) {
    if (event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
    sessionStorage.setItem(key, JSON.stringify({ ...view, scroll: window.scrollY }));
  }

  return { returned, remember, pending };
}

export function useDayTaskReturn(ready: boolean, heading: RefObject<HTMLHeadingElement | null>) {
  const path = useLocation({ select: location => location.pathname });
  const { returned, remember } = useDayReturn<DayTaskReturn>(
    'planloom:day:task-return:' + path, ready, ({ anchorId }) => document.activeElement === document.body
      ? document.getElementById(anchorId) ?? heading.current : undefined, true,
  );
  return { returned, remember: (event: MouseEvent<HTMLAnchorElement>, selectedId?: string) =>
    remember(event, { anchorId: event.currentTarget.id, selectedId }) };
}
