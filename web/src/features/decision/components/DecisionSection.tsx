import { Link, useLocation } from '@tanstack/react-router';
import { ChevronRight, FileText, FlagTriangleRight, GitFork, List, MessageSquareText, Plus, Route } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { useServiceUnavailable } from '../../../app/service-health';
import { Button } from '../../../components/ui/button';
import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { Feedback } from '../../../components/common/Feedback';
import { RulesDialog, RulesDialogFrame } from '../../../components/rules/RulesDialog';
import { useDecisions } from '../api/decisions';
import { decisionStatusLabels, decisionTargetLabels, type Decision, type DecisionLink } from '../types/decision';
import { DecisionEditor } from './DecisionEditor';
import './decisions.css';

const linkIcons = { GOAL: FlagTriangleRight, PHASE: Route, TASK: List, RULE: FileText };
const updateDate = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric' });

function decisionAnchor(id: string) {
  return 'decision-' + id;
}

function focusDecision(anchor: string) {
  const row = document.getElementById(anchor);
  row?.focus({ preventScroll: true });
  row?.scrollIntoView({ block: 'nearest' });
}

function Reference({ link }: { link: DecisionLink }) {
  const Icon = linkIcons[link.type];
  const label = decisionTargetLabels[link.type];
  const content = <><Icon size={15} aria-hidden="true" /><span>{label} {link.name}</span></>;
  if (link.type === 'GOAL') {
    return <Link to="/goals/$goalId" params={{ goalId: link.id }} className="decision-reference">{content}<ChevronRight size={15} aria-hidden="true" /></Link>;
  }
  if (link.type === 'TASK') {
    return <Link to="/tasks/$taskId" params={{ taskId: link.id }} className="decision-reference">{content}<ChevronRight size={15} aria-hidden="true" /></Link>;
  }
  return <span className="decision-reference" data-link-type={link.type}>{content}</span>;
}

function DecisionDetail({ decision, onClose, onDependency, onEdit, readOnly }: {
  decision: Decision;
  onClose: () => void;
  onDependency: (anchor: string) => void;
  onEdit: () => void;
  readOnly: boolean;
}) {
  const { status, conclusion, question, updatedAt, links, dependsOn } = decision;
  return <RulesDialog title={question} onClose={onClose}>
    <p className="record-text">{conclusion ?? (status === 'PENDING' ? '尚无结论。' : status === 'SKIPPED' ? '已跳过。' : '未记录结论。')}</p>
    <p className="record-meta">
      {decisionStatusLabels[status]} <span aria-hidden="true">·</span> <time dateTime={updatedAt}>{updateDate.format(new Date(updatedAt))}</time>
    </p>
    {(links.length > 0 || dependsOn.length > 0) && <div className="decision-references">
      {links.map(link => <Reference key={link.type + ':' + link.id} link={link} />)}
      {dependsOn.map(dependency => {
        const anchor = decisionAnchor(dependency.decisionId);
        return <Link key={dependency.decisionId} to="/rules" hash={anchor} hashScrollIntoView={false} resetScroll={false} className="decision-reference"
          onClick={event => {
            if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) onDependency(anchor);
          }}>
          <GitFork size={15} aria-hidden="true" /><span>依赖 {dependency.question}</span><ChevronRight size={15} aria-hidden="true" />
        </Link>;
      })}
    </div>}
    <div className="record-actions">
      <Button type="button" variant="outline" disabled={readOnly} onClick={onEdit}>编辑决策</Button>
    </div>
  </RulesDialog>;
}

export function DecisionSection() {
  const query = useDecisions();
  const data = query.data;
  const readOnly = useServiceUnavailable() || query.isError || query.isPending;
  const hasData = Boolean(data);
  const hash = useLocation({ select: location => location.hash });
  const [selectedId, setSelectedId] = useState<string>();
  const [editor, setEditor] = useState<'create' | 'edit'>();
  const selected = data?.items.find(decision => decision.decisionId === selectedId);
  const heading = useRef<HTMLHeadingElement>(null);
  const retryTrigger = useRef<Element | null>(null);

  useLayoutEffect(() => {
    if (!hasData || !hash.startsWith('decision-')) return;
    focusDecision(hash);
  }, [hash, hasData]);

  useLayoutEffect(() => {
    if (query.isError || !retryTrigger.current) return;
    const trigger = retryTrigger.current;
    retryTrigger.current = null;
    if (!trigger.isConnected && document.activeElement === document.body) heading.current?.focus({ preventScroll: true });
  }, [query.isError]);

  return <section className="decisions-section" aria-labelledby="decisions-heading">
    <h2 className="sr-only" id="decisions-heading" tabIndex={-1} ref={heading}>决策</h2>
    {query.isPending && <div className="decision-loading" role="status" aria-label="正在读取决策">
      <span /><span /><span />
    </div>}
    <ConnectionReadStatus time={query.dataUpdatedAt} />
    {query.isError && <Feedback error={query.error} retry={() => {
      retryTrigger.current = document.activeElement;
      void query.refetch({ cancelRefetch: false });
    }} />}
    <div className="record-actions decision-actions">
      <Button type="button" variant="outline" aria-haspopup="dialog" disabled={readOnly} onClick={() => setEditor('create')}>
        <Plus data-icon="inline-start" aria-hidden="true" />新建决策
      </Button>
    </div>
    {data?.total === 0 && <p className="record-meta" role="status">还没有决策</p>}
    {data && data.items.length > 0 && <ul className="record-list" aria-label="决策列表">
      {data.items.map(decision => <li key={decision.decisionId}>
        <button type="button" className="record-entry" id={decisionAnchor(decision.decisionId)} aria-haspopup="dialog"
          onClick={() => setSelectedId(decision.decisionId)}>
          <span className="record-symbol"><MessageSquareText className="record-glyph" size={16} aria-hidden="true" /></span>
          <span className="record-content"><span className="record-text">{decision.question}</span></span>
          <ChevronRight size={16} className="record-chevron" aria-hidden="true" />
        </button>
      </li>)}
    </ul>}
    {(selected || editor) && <RulesDialogFrame>
      {editor ? <DecisionEditor decision={editor === 'edit' ? selected : undefined} decisions={data?.items ?? []} readOnly={readOnly}
        onClose={() => setEditor(undefined)} onSaved={saved => {
          setSelectedId(saved.decisionId);
          setEditor(undefined);
        }} />
        : selected && <DecisionDetail decision={selected} readOnly={readOnly} onEdit={() => setEditor('edit')}
          onClose={() => setSelectedId(undefined)}
          onDependency={anchor => {
            setSelectedId(undefined);
            requestAnimationFrame(() => focusDecision(anchor));
          }} />}
    </RulesDialogFrame>}
  </section>;
}
