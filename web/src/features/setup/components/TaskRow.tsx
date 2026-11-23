import { Link } from '@tanstack/react-router';
import { Check } from 'lucide-react';
import { useId } from 'react';
import { Button } from '../../../components/ui/button';
import type { WelcomeTask } from '../types/setup';

const descriptions = { done: '已完成', todo: '未完成' };
const actions = { done: '修改', todo: '去设置' };

export function TaskRow({ task }: { task: WelcomeTask }) {
  const titleId = useId();
  const description = descriptions[task.state];
  return <li>
    <div className="welcome-task" data-state={task.state} role="group" aria-labelledby={titleId}
      aria-description={description}>
      <span key={task.state} className="welcome-task-mark" aria-hidden="true">
        {task.state === 'done' && <Check size={20} strokeWidth={2.4} />}
      </span>
      <div className="welcome-task-copy">
        <h2 id={titleId}>{task.title}</h2>
        {task.value && <p key={task.value}>{task.value}</p>}
      </div>
      <Button asChild variant={task.state === 'done' ? 'ghost' : 'outline'}>
        <Link {...task.destination} className={task.state === 'done' ? 'welcome-quiet-action' : 'welcome-secondary-action'}>{actions[task.state]}</Link>
      </Button>
    </div>
  </li>;
}
