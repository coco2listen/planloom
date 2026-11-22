import { useMutation } from '@tanstack/react-query';
import { Navigate } from '@tanstack/react-router';
import { queryClient } from '../../../app/providers';
import { Brand } from '../../../components/common/Brand';
import { Feedback } from '../../../components/common/Feedback';
import { ProblemError } from '../../../lib/http';
import { hasInstalledPlanningIntegration, useGetIntegrationStatus } from '../../integration/api/integration';
import type { IntegrationStatusVO } from '../../integration/types/integration';
import { useGetSchedulePage } from '../../schedule/api/schedule';
import { useGetHealth } from '../../settings/api/health';
import { useGetBusinessDaySettings } from '../../settings/api/settings';
import { completeWelcome, useWelcomeProgress, welcomeQueryKey } from '../api/setup';
import { FocusSlot } from '../components/FocusSlot';
import { TaskRow } from '../components/TaskRow';
import type { WelcomeTask } from '../types/setup';
import './WelcomePage.css';

const clientNames = { CODEX: 'Codex', CLAUDE_CODE: 'Claude Code' };

function integrationIssue(status?: IntegrationStatusVO) {
  const clients = status?.clients ?? [];
  const kinds = clients.flatMap(client => [
    { name: clientNames[client.client] + ' 的 MCP', state: client.mcp.state },
    { name: clientNames[client.client] + ' 的 Skill', state: client.skills.state },
  ]);
  const messages = [
    ['CONFLICT', '名称冲突'],
    ['PARTIAL', '部分安装'],
    ['WRITTEN_UNTRUSTED', '已写入，目录尚未受信任'],
    ['UNKNOWN', '状态无法确认'],
  ] as const;
  const pathInvalid = clients.find(client => client.program === 'PATH_INVALID');
  for (const [state, message] of messages) {
    if (state === 'UNKNOWN' && pathInvalid) return clientNames[pathInvalid.client] + ' 的程序路径已失效';
    const issue = kinds.find(kind => kind.state === state);
    if (issue) return issue.name + ' ' + message;
  }
  const unknownProgram = clients.find(client => client.program === 'UNKNOWN');
  return unknownProgram ? clientNames[unknownProgram.client] + ' 的程序状态无法确认' : undefined;
}

export function WelcomePage() {
  const health = useGetHealth();
  const pid = health.data?.data.data.pid;
  const progress = useWelcomeProgress(health.data?.data.data.status === 'UP', pid);

  if (progress.data?.completedAt) return <Navigate to="/goals" search={{}} replace />;
  return <main className="welcome-page">
    <div className="welcome-frame">
      <header className="welcome-header">
        <Brand markOnly />
        <h1>欢迎使用 Planloom</h1>
      </header>
      {progress.data
        ? <WelcomeTasks pid={pid} />
        : <Feedback error={progress.error} retry={progress.isError ? () => void progress.refetch() : undefined}>
          {progress.isPending ? '正在读取首次引导…' : null}
        </Feedback>}
    </div>
  </main>;
}

function WelcomeTasks({ pid }: { pid?: number }) {
  const businessRead = useGetBusinessDaySettings({ refetchOnMount: 'always' });
  const scheduleRead = useGetSchedulePage(undefined, { refetchOnMount: 'always' });
  const integrationRead = useGetIntegrationStatus();
  const business = businessRead.data?.data.data.current;
  const template = scheduleRead.data?.data.data.template;
  const integration = integrationRead.data?.data.data;
  const installed = hasInstalledPlanningIntegration(integration);
  const issue = installed ? undefined : integrationIssue(integration);
  const complete = useMutation({
    mutationFn: completeWelcome,
    onSuccess: async updated => {
      const queryKey = [...welcomeQueryKey, pid];
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, updated);
    },
    onError: error => {
      if (error instanceof ProblemError && error.problem.code === 'WELCOME_STEP_INVALID') {
        void scheduleRead.refetch();
      }
    },
  });

  const reads = [businessRead, scheduleRead, integrationRead];
  if (reads.some(read => read.isPending || (read.isFetching && !read.isFetchedAfterMount))) return <Feedback>正在读取首次引导…</Feedback>;

  const tasks: WelcomeTask[] = [
    {
      id: 'business-day',
      title: '业务日期',
      state: business ? 'done' : 'todo',
      value: business && `${business.zoneId} · ${business.boundaryTime} 换日`,
      destination: { to: '/settings', search: { category: 'business-day' } },
    },
    {
      id: 'schedule',
      title: '作息',
      state: template ? 'done' : 'todo',
      value: template ? `${template.baseSlots.length} 个时段` : '还没有时段',
      destination: { to: '/schedule', search: {} },
    },
    {
      id: 'ai',
      title: 'AI 集成',
      state: installed ? 'done' : issue ? 'error' : 'optional',
      value: installed ? '已安装' : issue ?? (integration ? '未安装' : undefined),
      destination: { to: '/settings', search: { category: 'ai' } },
    },
  ];
  const focus = tasks.find(task => task.id !== 'ai' && task.state === 'todo');
  const failed = reads.find(read => read.isError);
  return <>
    <FocusSlot key={focus?.id ?? 'start'} task={focus} pending={complete.isPending} start={() => complete.mutate(!installed)} />
    <ul className="welcome-task-list" role="list" aria-label="引导任务">
      {tasks.filter(task => task !== focus).map(task => <TaskRow key={task.id} task={task} />)}
    </ul>
    {failed && <Feedback error={failed.error} retry={() => {
      for (const read of reads) {
        if (read.isError) void read.refetch();
      }
    }} />}
    <Feedback error={complete.error} />
  </>;
}
