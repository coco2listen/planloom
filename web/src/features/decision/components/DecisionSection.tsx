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

const linkIcons = { GOAL: FlagTriangleRight, PHASE: Route, TASK: List, RULE: FileText };
const updateDate = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric' });
const refClass = 'flex items-center gap-1.5 min-w-0 max-w-full min-h-9 px-2.5 py-1 border border-[var(--color-rules-line)] rounded-lg text-[var(--color-accent-foreground)] hover:border-[var(--color-rules-selected)] break-words no-underline';

function focusDecision(anchor: string) {
  const row = document.getElementById(anchor);
  row?.focus({ preventScroll: true });
  row?.scrollIntoView({ block: 'nearest' });
}

function Reference({ link }: { link: DecisionLink }) {
  const Icon = linkIcons[link.type];
  const content = <><Icon size={15} className="shrink-0" aria-hidden="true" /><span>{decisionTargetLabels[link.type]} {link.name}</span></>;
  if (link.type === 'GOAL') return <Link to="/goals/$goalId" params={{ goalId: link.id }} className={refClass}>{content}<ChevronRight size={15} className="shrink-0" aria-hidden="true" /></Link>;
  if (link.type === 'TASK') return <Link to="/tasks/$taskId" params={{ taskId: link.id }} className={refClass}>{content}<ChevronRight size={15} className="shrink-0" aria-hidden="true" /></Link>;
  return <span className="flex items-baseline gap-1.5 min-w-0 break-words" data-link-type={link.type}>{content}</span>;
}

export function DecisionSection() {
  const query = useDecisions();
  const data = query.data;
  const readOnly = useServiceUnavailable() || query.isError || query.isPending;
  const hasData = Boolean(data);
  const hash = useLocation({ select: location => location.hash });
  const [selectedId, setSelectedId] = useState<string>();
  const [editor, setEditor] = useState<'create' | 'edit'>();
  const selected = data?.items.find(d => d.decisionId === selectedId);
  const heading = useRef<HTMLHeadingElement>(null);
  const retryTrigger = useRef<Element | null>(null);

  useLayoutEffect(() => {
    if (hasData && hash.startsWith('decision-')) focusDecision(hash);
  }, [hash, hasData]);

  useLayoutEffect(() => {
    if (query.isError || !retryTrigger.current) return;
    const trigger = retryTrigger.current;
    retryTrigger.current = null;
    if (!trigger.isConnected && document.activeElement === document.body) heading.current?.focus({ preventScroll: true });
  }, [query.isError]);

  return <section className="min-w-0" aria-labelledby="decisions-heading">
    <h2 className="sr-only" id="decisions-heading" tabIndex={-1} ref={heading}>决策</h2>
    {query.isPending && <div className="grid gap-2" role="status" aria-label="正在读取决策">
      {[0, 1, 2].map(i => <span key={i} className="h-10 rounded-lg bg-[var(--color-muted)]" />)}
    </div>}
    <ConnectionReadStatus time={query.dataUpdatedAt} />
    {query.isError && <Feedback error={query.error} retry={() => {
      retryTrigger.current = document.activeElement;
      void query.refetch({ cancelRefetch: false });
    }} />}
    <div className="record-actions mb-3">
      <Button type="button" variant="outline" aria-haspopup="dialog" disabled={readOnly} onClick={() => setEditor('create')}>
        <Plus data-icon="inline-start" aria-hidden="true" />新建决策
      </Button>
    </div>
    {data?.total === 0 && <p className="record-meta" role="status">还没有决策</p>}
    {data && data.items.length > 0 && <ul className="record-list" aria-label="决策列表">
      {data.items.map(d => <li key={d.decisionId}>
        <button type="button" className="record-entry" id={'decision-' + d.decisionId} aria-haspopup="dialog"
          onClick={() => setSelectedId(d.decisionId)}>
          <span className="record-symbol"><MessageSquareText className="record-glyph" size={16} aria-hidden="true" /></span>
          <span className="record-content"><span className="record-text">{d.question}</span></span>
          <ChevronRight size={16} className="record-chevron" aria-hidden="true" />
        </button>
      </li>)}
    </ul>}
    {(selected || editor) && <RulesDialogFrame>
      {editor ? <DecisionEditor decision={editor === 'edit' ? selected : undefined} decisions={data?.items ?? []} readOnly={readOnly}
        onClose={() => setEditor(undefined)} onSaved={saved => { setSelectedId(saved.decisionId); setEditor(undefined); }} />
        : selected && <RulesDialog title={selected.question} onClose={() => setSelectedId(undefined)}>
          <p className="record-text">{selected.conclusion ?? (selected.status === 'PENDING' ? '尚无结论。' : selected.status === 'SKIPPED' ? '已跳过。' : '未记录结论。')}</p>
          <p className="record-meta">
            {decisionStatusLabels[selected.status]} <span aria-hidden="true">·</span> <time dateTime={selected.updatedAt}>{updateDate.format(new Date(selected.updatedAt))}</time>
          </p>
          {(selected.links.length > 0 || selected.dependsOn.length > 0) && <div className="mt-3.5 grid justify-items-start gap-2">
            {selected.links.map(link => <Reference key={link.type + ':' + link.id} link={link} />)}
            {selected.dependsOn.map(dep => {
              const anchor = 'decision-' + dep.decisionId;
              return <Link key={dep.decisionId} to="/rules" hash={anchor} hashScrollIntoView={false} resetScroll={false} className={refClass}
                onClick={e => {
                  if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                    setSelectedId(undefined);
                    requestAnimationFrame(() => focusDecision(anchor));
                  }
                }}>
                <GitFork size={15} className="shrink-0" aria-hidden="true" /><span>依赖 {dep.question}</span><ChevronRight size={15} className="shrink-0" aria-hidden="true" />
              </Link>;
            })}
          </div>}
          <div className="record-actions">
            <Button type="button" variant="outline" disabled={readOnly} onClick={() => setEditor('edit')}>编辑决策</Button>
          </div>
        </RulesDialog>}
    </RulesDialogFrame>}
  </section>;
}
