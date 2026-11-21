import { useLayoutEffect, useRef, type ReactNode } from 'react';

export function StickySidebar({ className, label, children }: { className?: string; label?: string; children: ReactNode }) {
  const element = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const sidebar = element.current;
    const region = sidebar?.parentElement;
    if (!sidebar || !region) return;
    const margin = 16;
    let shift = 0;
    let previousScroll = window.scrollY;
    let frame = 0;
    const update = () => {
      const currentScroll = window.scrollY;
      const downward = currentScroll >= previousScroll;
      previousScroll = currentScroll;
      const regionBox = region.getBoundingClientRect();
      const height = sidebar.offsetHeight;
      const limit = Math.max(0, regionBox.height - height);
      const viewportHeight = window.innerHeight;
      if (height <= viewportHeight - 2 * margin) {
        shift = margin - regionBox.top;
      } else if (downward) {
        shift = Math.max(shift, viewportHeight - margin - height - regionBox.top);
      } else {
        shift = Math.min(shift, margin - regionBox.top);
      }
      shift = Math.min(limit, Math.max(0, shift));
      sidebar.style.setProperty('--sidebar-shift', `${shift}px`);
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    const resize = new ResizeObserver(schedule);
    resize.observe(sidebar);
    resize.observe(region);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    update();
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, []);
  return <aside ref={element} className={className} aria-label={label}>{children}</aside>;
}
