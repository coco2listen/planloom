import { Navigate, useLocation } from '@tanstack/react-router';
import { Brand } from '../../../components/common/Brand';
import { Feedback } from '../../../components/common/Feedback';
import { useGetSchedulePage } from '../../schedule/api/schedule';
import { useGetHealth } from '../../settings/api/health';
import { useGetPlanningSpace, useWelcomeProgress } from '../api/setup';
import { FocusSlot } from '../components/FocusSlot';
import { TaskRow } from '../components/TaskRow';
import { useCompleteWelcome } from '../hooks/useCompleteWelcome';
import { useWelcomeSettings } from '../hooks/useWelcomeSettings';
import { welcomeDestinations, type WelcomeTask } from '../types/setup';
import './WelcomePage.css';

export function WelcomePage() {
  const health = useGetHealth();
  const returnFocus = useLocation({ select: location => location.state.welcomeReturn === true });
  const service = health.data?.data.data;
  const progress = useWelcomeProgress(service?.status === 'UP' && !health.isError, service?.pid);

  if (progress.data?.completedAt) return <Navigate to="/goals" search={{}} replace />;
  return <main className="welcome-page">
    <div className="welcome-frame">
      <header className="welcome-header">
        <Brand markOnly />
        <h1>欢迎使用 Planloom</h1>
      </header>
      {progress.data
        ? <WelcomeTasks health={health} returnFocus={returnFocus} />
        : <Feedback error={progress.error} retry={progress.isError ? () => void progress.refetch() : undefined}>
          {progress.isPending ? '正在读取首次引导…' : null}
        </Feedback>}
    </div>
  </main>;
}

function WelcomeTasks({ health, returnFocus }: { health: ReturnType<typeof useGetHealth>; returnFocus: boolean }) {
  const planningSpace = useGetPlanningSpace();
  const settings = useWelcomeSettings(true, health, planningSpace);
  const schedule = useGetSchedulePage({ refetchOnMount: 'always' });
  const template = schedule.isSuccess ? schedule.data.data.data.template : undefined;
  const complete = useCompleteWelcome(health.data?.data.data.pid);

  if (settings.pending || schedule.isLoading) {
    return <Feedback>正在读取首次引导…</Feedback>;
  }

  const firstIssue = Object.entries(settings.issues).find(([, issue]) => issue !== null);
  const settingsTask: WelcomeTask = {
    ...welcomeDestinations.settings,
    title: `设置 ${settings.passed}/4`,
    value: firstIssue && `${settingsTitles[firstIssue[0]]}${firstIssue[1]}`,
    state: settings.passed === 4 ? 'done' : 'todo',
  };
  const scheduleTask: WelcomeTask = {
    ...welcomeDestinations.schedule,
    state: template ? 'done' : 'todo',
    value: template ? `${template.baseSlots.length} 个时段` : schedule.isError ? '无法确认' : '还没有时段',
  };
  const tasks = [settingsTask, scheduleTask];
  const focus = tasks.find(task => task.state === 'todo');
  const failed = settings.failed?.error ?? schedule.error;

  return <>
    <FocusSlot task={focus} pending={complete.isPending} returnFocus={returnFocus} start={() => complete.mutate(false, {
      onError: () => {
        void settings.refresh();
        void schedule.refetch();
      },
    })} />
    <ul className="welcome-task-list" role="list" aria-label="引导任务">
      {tasks.filter(task => task !== focus).map(task => <TaskRow key={task.id} task={task} />)}
    </ul>
    {failed && <Feedback error={failed} retry={() => {
      void settings.refresh();
      void schedule.refetch();
    }} />}
    <Feedback error={complete.error} />
  </>;
}

const settingsTitles: Record<string, string> = {
  'business-day': '业务日期',
  ai: 'AI 集成',
  'local-service': '本地服务',
  data: '',
};
