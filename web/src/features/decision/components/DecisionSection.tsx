import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { FileText, FlagTriangleRight, GitFork, List, Lock, Milestone, Route } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { useLayoutEffect, useRef } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { useDecisions } from '../api/decisions';
import type { Decision, DecisionLink, DecisionStatus } from '../types/decision';
import './decisions.css';

const groups = [
  { status: 'PENDING', key: 'pending' },
  { status: 'CONFIRMED', key: 'confirmed' },
  { status: 'SKIPPED', key: 'skipped' },
] as const;
const statusLabel = { PENDING: '待处理', CONFIRMED: '已确认', SKIPPED: '跳过' };
const linkedObjects = {
  GOAL: { label: '目标', Icon: FlagTriangleRight },
  PHASE: { label: '阶段', Icon: Route },
  MILESTONE: { label: '里程碑', Icon: Milestone },
  TASK: { label: '任务', Icon: List },
  RULE: { label: '规则', Icon: FileText },
};
const updateDate = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric' });

function Reference({ link }: { link: DecisionLink }) {
  const { label, Icon } = linkedObjects[link.type];
  const content = <><Icon aria-hidden="true" /><span title={link.name}>{label} {link.name}</span></>;
  if (link.type === 'GOAL') {
    return <Link to="/goals/$goalId" params={{ goalId: link.id }} className="decision-reference">{content}</Link>;
  }
  if (link.type === 'TASK') {
    return <Link to="/tasks/$taskId" params={{ taskId: link.id }} className="decision-reference">{content}</Link>;
  }
  return <span className="decision-reference" data-link-type={link.type}>{content}</span>;
}

function DecisionEntry({ decision }: { decision: Decision }) {
  const { status, conclusion, question, updatedAt } = decision;
  return <article className="decision-entry" id={'decision-' + decision.decisionId}>
    <header>
      <h4>{question}</h4>
      <time dateTime={updatedAt}>{updateDate.format(new Date(updatedAt))}</time>
    </header>
    {status === 'CONFIRMED' ? <p className="decision-conclusion"><span>结论</span>{conclusion}</p>
      : <p className="decision-note">{status === 'PENDING'
        ? conclusion || '等待下次 Goal Planning 对话处理；本次未形成结论。'
        : conclusion ? '跳过：' + conclusion : '已跳过。'}</p>}
    {(decision.links.length > 0 || decision.dependsOn.length > 0) &&
      <div className="decision-references">
        {decision.links.map(link => <Reference key={link.type + ':' + link.id} link={link} />)}
        {decision.dependsOn.map(dependency => <a key={dependency.decisionId} className="decision-reference decision-dependency"
          href={'#decision-' + dependency.decisionId} title={statusLabel[dependency.status]}>
          <GitFork aria-hidden="true" /><span>依赖 决策「{dependency.question.replace(/[。？]$/, '')}」</span>
        </a>)}
      </div>}
  </article>;
}

function DecisionGroup({ status, count, items }: { status: DecisionStatus; count: number; items: Decision[] }) {
  const id = 'decision-group-' + status.toLowerCase();
  return <section className="panel decision-group" aria-labelledby={id}>
    <header>
      <h3 id={id} className="decision-status" data-status={status}>{statusLabel[status]}</h3>
      <span>{count} 项</span>
      {status === 'PENDING' && <span className="decision-next">下次规划对话继续</span>}
    </header>
    {items.map(item => <DecisionEntry key={item.decisionId} decision={item} />)}
  </section>;
}

export function DecisionSection() {
  const query = useDecisions();
  const data = query.data;
  const heading = useRef<HTMLHeadingElement>(null);
  const retryTrigger = useRef<Element | null>(null);
  useLayoutEffect(() => {
    if (query.isError || !retryTrigger.current) return;
    const trigger = retryTrigger.current;
    retryTrigger.current = null;
    if (!trigger.isConnected && document.activeElement === document.body) heading.current?.focus({ preventScroll: true });
  }, [query.isError]);

  return <section className="decisions-section" aria-labelledby="decisions-heading">
    <header>
      <h2 id="decisions-heading" tabIndex={-1} ref={heading}>决策</h2>
      {data && <span>共 {data.total} 项</span>}
      <span className="decision-readonly"><Lock aria-hidden="true" />只读</span>
    </header>
    <p className="decision-description">由规划对话记录，页面不提供修改。已确认只表示规划结论已定，不是重大操作的真实确认；待处理决策不计入导航的待确认数量。</p>
    {query.isPending && <div className="decision-loading" role="status" aria-label="正在读取决策">
      <span /><span /><span />
    </div>}
    <ConnectionReadStatus time={query.dataUpdatedAt} />
    {query.isError && <Feedback error={query.error} retry={() => {
      retryTrigger.current = document.activeElement;
      void query.refetch({ cancelRefetch: false });
    }} />}
    {data?.total === 0 && <div className="panel decision-empty"><List aria-hidden="true" />
      <strong>还没有决策</strong><p>在规划对话中记录决策后，可在这里查看。</p>
    </div>}
    {data && data.total > 0 && groups.map(({ status, key }) => <DecisionGroup key={status} status={status}
      count={data.statusCounts[key]}
      items={data.items.filter(item => item.status === status)} />)}
  </section>;
}
