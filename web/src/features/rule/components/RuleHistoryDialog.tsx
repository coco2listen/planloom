import { useLayoutEffect, useRef } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { RulesDialog } from '../../../components/rules/RulesDialog';
import { useEntityHistory } from '../../audit/api/history';
import { HistoryLine } from '../../audit/components/EntityHistory';

export function RuleHistoryDialog({ id, onClose, onBack }: { id: string; onClose: () => void; onBack: () => void }) {
  const history = useEntityHistory('RULE', id, true);
  const items = history.data?.pages.flatMap(page => page.items) ?? [];
  const list = useRef<HTMLOListElement>(null);
  const nextIndex = useRef<number>(undefined);

  useLayoutEffect(() => {
    if (history.isFetchingNextPage || nextIndex.current === undefined) return;
    const first = list.current?.children.item(nextIndex.current);
    nextIndex.current = undefined;
    if (first instanceof HTMLElement) first.focus();
  }, [history.isFetchingNextPage, items.length]);

  function loadMore() {
    if (history.isFetchingNextPage) return;
    nextIndex.current = items.length;
    void history.fetchNextPage();
  }

  return <RulesDialog title="变更历史" onClose={onClose}>
    {history.isPending && <p role="status">正在读取变更历史…</p>}
    {history.data && items.length === 0 && <p>暂无变更历史</p>}
    <ol className="entity-history-list" ref={list}>
      {items.map(entry => <HistoryLine key={entry.operationId} entry={entry} expanded rule />)}
    </ol>
    {history.error && <Feedback error={history.error} retry={() => {
      if (history.isFetchNextPageError) loadMore();
      else void history.refetch();
    }} />}
    {history.hasNextPage && <button type="button" className="quiet" aria-disabled={history.isFetchingNextPage || undefined}
      onClick={loadMore}>{history.isFetchingNextPage ? '正在加载…' : '加载更多'}</button>}
    <button type="button" className="quiet" onClick={onBack}>返回规则详情</button>
  </RulesDialog>;
}
