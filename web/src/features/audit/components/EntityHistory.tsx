import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronRight, X } from 'lucide-react';
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Skeleton } from '../../../components/ui/skeleton';
import { useEntityHistory } from '../api/history';
import type { HistoryEntityType, HistoryEntry } from '../types/history';
import { historyChangeText, historyDate, historySource, historyTitle, proposalStatuses } from './history-display';
import './entity-history.css';

export function HistoryCard({ type, id, entries }: { type: 'GOAL' | 'TASK'; id: string; entries: HistoryEntry[] }) {
  const compact = type === 'GOAL' && entries.length < 2;
  return <section className="panel entity-history-card" data-entity={type}>
    <h2>{compact ? <EntityHistory type={type} id={id} heading /> : '变更历史'}</h2>
    {entries.length === 0 && <p className="muted">暂无变更历史</p>}
    {entries.length > 0 && <ol className="entity-history-list">
      {entries.map(entry => <HistoryLine key={entry.operationId} entry={entry} />)}
    </ol>}
    {!compact && <EntityHistory type={type} id={id} trigger="查看全部" />}
  </section>;
}

export function EntityHistory({ type, id, trigger = '变更历史', heading = false, showChevron = false, inline = false }: {
  type: HistoryEntityType; id: string; trigger?: string; heading?: boolean; showChevron?: boolean; inline?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const history = useEntityHistory(type, id, open);
  const items = history.data?.pages.flatMap(page => page.items) ?? [];
  const list = useRef<HTMLOListElement>(null);
  const paging = useRef<{ index: number; trigger: HTMLElement | null }>(undefined);
  const rule = type === 'RULE';
  const goal = type === 'GOAL';
  const modal = goal || type === 'TASK';

  useLayoutEffect(() => {
    const previous = paging.current;
    if (!previous || history.isFetchingNextPage) return;
    paging.current = undefined;
    if (!open || history.hasNextPage || items.length <= previous.index || previous.trigger?.isConnected
      || document.activeElement !== document.body) return;
    const firstNew = list.current?.children.item(previous.index);
    if (firstNew instanceof HTMLElement) firstNew.focus({ preventScroll: inline });
  }, [history.hasNextPage, history.isFetchNextPageError, history.isFetchingNextPage, inline, items.length, open]);

  function loadMore() {
    if (paging.current || history.isFetchingNextPage) return;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    paging.current = { index: items.length, trigger };
    void history.fetchNextPage();
  }

  const historyContent = <>
    {rule && <p className="muted entity-history-help">「当前」标记现在生效的正文与适用范围。AI 提议按提议时间列出，并显示处理结果。历史规划按当时的版本解释。</p>}
    {history.isPending && <div role="status">
      <p className={goal ? 'sr-only' : 'muted'}>正在读取变更历史…</p>
      {goal && <Skeleton className="h-12 w-full" />}
    </div>}
    {history.data && items.length === 0 && <p className="muted">暂无变更历史</p>}
    <ol className="entity-history-list" ref={list}>
      {items.map(entry => <HistoryLine key={entry.operationId} entry={entry} expanded rule={rule} />)}
    </ol>
    {history.error && <Feedback error={history.error} retry={() => {
      if (history.isFetchNextPageError) loadMore();
      else void history.refetch();
    }} />}
    {history.hasNextPage && <button type="button" className="entity-history-trigger" aria-disabled={history.isFetchingNextPage || undefined}
      onClick={loadMore}>{history.isFetchingNextPage ? '正在加载…' : '加载更多'}</button>}
  </>;

  if (inline) return <details className="task-detail-collapse task-detail-history-entry" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{trigger}<ChevronRight size={16} aria-hidden="true" /></summary>
    <section className="entity-history-inline" aria-label={trigger}>{historyContent}</section>
  </details>;

  return <Dialog modal={modal} open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild>
      <button className={rule ? 'button-secondary' : heading ? 'entity-history-title-trigger' : 'entity-history-trigger'} type="button">
        {trigger}{showChevron && <ChevronRight size={14} aria-hidden="true" />}
      </button>
    </DialogTrigger>
    <DialogContent className="entity-history-dialog reading-surface" data-entity={type} aria-describedby={undefined} showCloseButton={false}
      overlayClassName={modal ? 'ui-dialog-scrim reading-surface' : undefined}>
      <header>
        <DialogTitle>变更历史</DialogTitle>
        {modal ? <DialogClose asChild>
          <Button type="button" className="goal-detail-text-action" variant="ghost" size="sm">关闭</Button>
        </DialogClose> : <DialogClose type="button" aria-label="关闭" className="entity-history-close"><X size={16} aria-hidden="true" /></DialogClose>}
      </header>
      <div className="entity-history-scroll">{historyContent}</div>
      {rule && <footer className="muted">历史版本只读。要使用旧内容，重新编辑正文或调整适用范围。</footer>}
    </DialogContent>
  </Dialog>;
}

export function HistoryLine({ entry, expanded = false, rule = false }: { entry: HistoryEntry; expanded?: boolean; rule?: boolean }) {
  return <li className="entity-history-line" tabIndex={expanded ? -1 : undefined} data-proposal={entry.proposal ? true : undefined}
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
    {expanded && entry.changes.length > 0 && <ul className="entity-history-changes muted">
      {entry.changes.map((change, index) => <li key={change.subject.id + change.field + index}>{historyChangeText(change, entry.operationType)}</li>)}
    </ul>}
    {expanded && entry.proposal?.resolvedAt && <p className="muted">{historyDate(entry.proposal.resolvedAt)} {proposalStatuses[entry.proposal.status]}</p>}
  </li>;
}
