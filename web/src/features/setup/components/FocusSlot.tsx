import { Link } from '@tanstack/react-router';
import { useCallback, useRef } from 'react';
import { Button } from '../../../components/ui/button';
import type { WelcomeTask } from '../types/setup';

const times = ['00:00', '06:00', '12:00', '18:00', '24:00'];

export function FocusSlot({ task, pending, start, returnFocus }: {
  task?: WelcomeTask; pending: boolean; start: () => void; returnFocus: boolean;
}) {
  const action = useRef<HTMLElement | null>(null);
  const needsFocus = useRef(returnFocus);
  const connectAction = useCallback((node: HTMLAnchorElement | HTMLButtonElement | null) => {
    // 链接换成按钮时，只接续原操作的焦点或显式返程的焦点。
    if (!node && action.current && action.current === document.activeElement) needsFocus.current = true;
    if (node && needsFocus.current) {
      if (document.activeElement === document.body) node.focus();
      needsFocus.current = false;
    }
    action.current = node;
  }, []);
  if (!task) return <section className="welcome-start" aria-label="开始规划">
    <Button className="welcome-primary-action welcome-start-action" type="button" ref={connectAction}
      aria-disabled={pending || undefined} onClick={() => { if (!pending) start(); }}>开始规划</Button>
  </section>;

  return <section className="welcome-focus" aria-labelledby="welcome-focus-title" aria-description="未完成">
    <div className="welcome-focus-header">
      <h2 id="welcome-focus-title">{task.title}</h2>
      <Button asChild>
        <Link {...task.destination} ref={connectAction} className="welcome-primary-action">去设置</Link>
      </Button>
    </div>
    {task.id === 'settings' && task.value && <p className="welcome-focus-description">{task.value}</p>}
    {task.id === 'schedule' && <div role="img" aria-label="空白的 24 小时时间轴">
      <div className="welcome-day-band" aria-hidden="true" />
      <div className="welcome-day-ticks" aria-hidden="true">
        {times.map(time => <span key={time}>{time}</span>)}
      </div>
    </div>}
  </section>;
}
