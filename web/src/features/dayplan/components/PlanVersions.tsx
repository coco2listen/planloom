import { useEffect, useRef } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { getListPlanVersionsQueryKey, listPlanVersions } from '../../../api/generated/endpoints';
import { errorMessage } from './DayDialog';
import { displayRange, formatLocal } from './DayFrame';

export function PlanVersions({ date, zone, close, select }: {
  date: string;
  zone: string;
  close: () => void;
  select: (id: string) => void;
}) {
  const closeButton = useRef<HTMLButtonElement>(null);
  const query = useInfiniteQuery({
    queryKey: [...getListPlanVersionsQueryKey(date), 'pages'],
    queryFn: ({ signal, pageParam }) => listPlanVersions(date, pageParam ? { before: pageParam } : undefined, { signal })
      .then((response) => response.data.data),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });

  useEffect(() => {
    const trigger = document.activeElement;
    closeButton.current?.focus();
    return () => { if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus(); };
  }, []);
  return <section className="panel stack" aria-label="版本历史" onKeyDown={(event) => {
    if (event.key === 'Escape') close();
  }}>
    <div className="day-panel-title"><h2>版本历史</h2>
      <button type="button" ref={closeButton} aria-label="关闭版本历史" onClick={close}>×</button>
    </div>
    {query.isPending && <p role="status">正在读取版本历史…</p>}
    {query.isError && <p role="alert">{errorMessage(query.error)} <button type="button" onClick={() => void query.refetch()}>重新读取</button></p>}
    {query.data && <p className="muted">共 {query.data.pages[0].total} 版。每版与上一版比较。</p>}
    {query.data?.pages.flatMap((page) => page.items).map((version) => <article key={version.versionNo} className="day-history-entry">
      <div className="day-panel-title">
        <strong>第 {version.versionNo} 版 {version.isFinal ? <span className="day-badge">最终版本</span>
          : version.isCurrent ? <span className="day-badge">当前版本</span> : null}</strong>
        <small className="muted">{formatLocal(version.change.changedAt, zone).replace('T', ' ')} · {version.change.clientLabel ?? version.change.channel}</small>
      </div>
      {version.origin === 'PUBLISHED_FROM_DRAFT' && <p>由草稿发布 · 共 {version.itemCount} 项</p>}
      {version.changes.map((entry, index) => <div key={index} className="day-panel-title">
        <div>{entry.title} <span className="day-badge">{entry.kind === 'ADDED' ? '新增' : entry.kind === 'REMOVED' ? '删除' : '时段调整'}</span>
          <small className="day-panel-note">
            {entry.before && displayRange(entry.before, zone)} {entry.before && entry.after && '→'} {entry.after && displayRange(entry.after, zone)}
          </small>
        </div>
        {entry.inCurrentPlan ? <button type="button" className="day-link" onClick={() => select(entry.planItemId)}>定位到计划项</button>
          : <small className="muted">当前计划中已移除</small>}
      </div>)}
      <details>
        <summary>查看完整计划（{version.itemCount} 项）</summary>
        <ul>{version.items.map((item) => <li key={item.planItemId}>{displayRange(item.timeRange, zone)} · {item.title}</li>)}</ul>
      </details>
    </article>)}
    {query.hasNextPage && <button type="button" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>查看更多版本</button>}
  </section>;
}
