import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Skeleton } from '../../../components/ui/skeleton';
import { useEntityHistory } from '../api/history';
import type { HistoryEntityType, HistoryEntry } from '../types/history';
import { historyChangeText, historyDate, historySource, historyTitle, proposalStatuses } from './history-display';
import './entity-history.css';

export function useEntityHistoryContent(type: HistoryEntityType, id: string, open: boolean) {
  const history = useEntityHistory(type, id, open);
  const items = history.data?.pages.flatMap(page => page.items) ?? [];
  const list = useRef<HTMLOListElement>(null);
  const paging = useRef<{ index: number; trigger: HTMLElement | null }>(undefined);
  const rule = type === 'RULE';
  const goal = type === 'GOAL';
  const inline = type === 'TASK' || type === 'REVIEW_SEQUENCE';

  useLayoutEffect(() => {
    const previous = paging.current;
    if (!previous || history.isFetchingNextPage) return;
    paging.current = undefined;
    if (!open || (!rule && (history.hasNextPage || items.length <= previous.index || previous.trigger?.isConnected
      || document.activeElement !== document.body))) return;
    const firstNew = list.current?.children.item(previous.index);
    if (firstNew instanceof HTMLElement) firstNew.focus({ preventScroll: inline });
  }, [history.hasNextPage, history.isFetchNextPageError, history.isFetchingNextPage, inline, items.length, open, rule]);

  function loadMore() {
    if (paging.current || history.isFetchingNextPage) return;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    paging.current = { index: items.length, trigger };
    void history.fetchNextPage();
  }

  return <>
    {history.isPending && (rule ? <p role="status">正在读取变更历史…</p> : <div role="status">
      <p className={goal ? 'sr-only' : 'muted'}>正在读取变更历史…</p>
      {goal && <Skeleton className="h-12 w-full" />}
    </div>)}
    {history.data && items.length === 0 && <p className={rule ? undefined : 'muted'}>暂无变更历史</p>}
    <ol className="entity-history-list" ref={list}>
      {items.map(entry => <HistoryLine key={entry.operationId} entry={entry} rule={rule} />)}
    </ol>
    {history.error && <Feedback error={history.error} retry={() => {
      if (history.isFetchNextPageError) loadMore();
      else void history.refetch();
    }} />}
    {history.hasNextPage && <button type="button" className={rule ? 'quiet' : 'entity-history-trigger'} aria-disabled={history.isFetchingNextPage || undefined}
      onClick={loadMore}>{history.isFetchingNextPage ? '正在加载…' : '加载更多'}</button>}
  </>;

}

export function EntityHistory({ type, id, showChevron = false, inline = false }: {
  type: Exclude<HistoryEntityType, 'RULE'>; id: string; showChevron?: boolean; inline?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const content = useEntityHistoryContent(type, id, open);
  const label = type === 'REVIEW_SEQUENCE' ? '复习变更历史' : '变更历史';
  if (inline) return <details className="task-detail-collapse task-detail-history-entry" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{label}<ChevronRight size={16} aria-hidden="true" /></summary>
    <section className="entity-history-inline" aria-label={label}>{content}</section>
  </details>;

  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild>
      <button className="entity-history-trigger" type="button">
        变更历史{showChevron && <ChevronRight size={14} aria-hidden="true" />}
      </button>
    </DialogTrigger>
    <DialogContent className="entity-history-dialog reading-surface" data-entity={type} aria-describedby={undefined} showCloseButton={false}
      overlayClassName="ui-dialog-scrim reading-surface">
      <header>
        <DialogTitle>变更历史</DialogTitle>
        <DialogClose asChild><Button type="button" className="goal-detail-text-action" variant="ghost" size="sm">关闭</Button></DialogClose>
      </header>
      <div className="entity-history-scroll">{content}</div>
    </DialogContent>
  </Dialog>;
}

function HistoryLine({ entry, rule }: { entry: HistoryEntry; rule: boolean }) {
  return <li className="entity-history-line" tabIndex={-1} data-proposal={entry.proposal ? true : undefined}
    data-executed={entry.viaPendingChange ? true : undefined} data-current={entry.contentVersion === 'CURRENT' || undefined}
    data-pending-change-id={entry.proposal?.pendingChangeId ?? entry.viaPendingChange?.pendingChangeId}>
    <div className="entity-history-meta muted">
      <time dateTime={entry.occurredAt}>{historyDate(entry.occurredAt)}</time>
      {!rule && <span aria-hidden="true">·</span>}
      <span className="entity-history-source">{historySource(entry)}</span>
      {entry.contentVersion === 'CURRENT' && <span className="entity-history-current">当前</span>}
      {rule && entry.proposal && <span className="entity-history-proposal" data-proposal-status={entry.proposal.status}>
        {proposalStatuses[entry.proposal.status]}
      </span>}
    </div>
    <p>{historyTitle(entry)}{!rule && entry.proposal && ' · ' + proposalStatuses[entry.proposal.status]}</p>
    {entry.changes.length > 0 && <ul className="entity-history-changes muted">
      {entry.changes.map((change, index) => <li key={change.subject.id + change.field + index}>{historyChangeText(change, entry.operationType)}</li>)}
    </ul>}
    {entry.proposal?.resolvedAt && <p className="muted">{historyDate(entry.proposal.resolvedAt)} {proposalStatuses[entry.proposal.status]}</p>}
  </li>;
}
