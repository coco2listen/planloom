import { Fragment, useEffect, useRef } from 'react';
import { ChevronDown, X } from 'lucide-react';
import { usePlanVersions } from '../api/dayplan';
import { PlanWorkArrangement } from './PlanWorkArrangement';
import { displayRange, formatLocal } from '../../../lib/business-time';
import './plan-versions.css';

export function PlanVersions({ date, zone, close, select, inDrawer = false }: {
  date: string;
  zone: string;
  close: () => void;
  select: (id: string) => void;
  inDrawer?: boolean;
}) {
  const panel = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const onClose = useRef(close);
  useEffect(() => { onClose.current = close; }, [close]);
  const query = usePlanVersions(date);

  useEffect(() => {
    if (inDrawer) return;
    const trigger = document.activeElement;
    closeButton.current?.focus({ preventScroll: true });
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && !panel.current?.contains(target) && !trigger?.contains(target)) onClose.current();
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [inDrawer]);

  const versions = query.data?.pages.flatMap((page) => page.items) ?? [];
  const total = query.data?.pages[0].total;
  return <section className="panel plan-versions" ref={panel} aria-label="版本历史" onKeyDown={(event) => {
    if (event.key === 'Escape') { event.stopPropagation(); close(); }
  }}>
    <header className="plan-versions-title"><h2>版本历史</h2>
      <button type="button" ref={closeButton} aria-label="关闭版本历史" onClick={close}><X aria-hidden size={16} /></button>
    </header>
    <div className="plan-versions-body">
      {query.isPending && <div className="plan-versions-loading" role="status" aria-label="正在读取版本历史">
        <i /><i /><i /><i />
      </div>}
      {query.isError && <div className="plan-versions-failed" role="alert">未能读取版本历史
        <button className="button-secondary" type="button" onClick={() => void query.refetch()}>重试</button></div>}
      {total !== undefined && <p className="muted plan-versions-intro">共 {total} 版。{total === 1
        ? '首次保存后尚无计划改动。' : '各版与上一版比较。'}</p>}
      {versions.map((version, index) => {
        const changed = formatLocal(version.change.changedAt, zone);
        const newGroup = index === 0 || changed.slice(0, 10) !== formatLocal(versions[index - 1].change.changedAt, zone).slice(0, 10);
        const publication = version.origin === 'PUBLISHED_FROM_DRAFT';
        return <Fragment key={version.versionNo}>
          {newGroup && <h3 className="plan-versions-date">{Number(changed.slice(5, 7))}月{Number(changed.slice(8, 10))}日</h3>}
          <article className="plan-versions-entry">
            <div className="plan-versions-entry-title">
              <strong>第 {version.versionNo} 版</strong>
              {version.isFinal ? <span className="day-badge">最终版本</span>
                : version.isCurrent ? <span className="day-badge">当前版本</span> : null}
              <small className="muted">{changed.slice(11)} · {version.change.clientLabel
                ?? (publication ? 'Web 发布' : version.change.channel === 'WEB' ? 'Web' : version.change.channel)}</small>
            </div>
            {publication && <p><span>由草稿发布 · 共 {version.itemCount} 项</span>
              {version.draftOrigin?.aiGenerated && <small className="day-panel-note">
                草稿由 AI 经 MCP 生成{version.draftOrigin.webEditedBeforePublish && '，发布前有 Web 修改'}
              </small>}</p>}
            {version.origin === 'CREATED_DIRECTLY' && <p><span>首次保存 · 共 {version.itemCount} 项</span></p>}
            {version.changes.map((entry, changeIndex) => <div key={changeIndex} className="plan-versions-change">
              <div><span className="day-badge">{entry.kind === 'ADDED' ? '新增' : entry.kind === 'REMOVED' ? '删除' : '移动'}</span>{' '}
                <span className={entry.kind === 'REMOVED' ? 'day-voided' : undefined}>{entry.title}</span>
                <small className="day-panel-note">
                  {entry.before && displayRange(entry.before, zone)} {entry.before && entry.after && '→'} {entry.after && displayRange(entry.after, zone)}
                </small>
              </div>
              {entry.inCurrentPlan ? <button type="button" className="day-link" onClick={() => select(entry.planItemId)}>定位到计划项</button>
                : <small className="muted">不在{version.isFinal ? '最终版本' : '当前计划'}中</small>}
            </div>)}
            <details>
              <summary><span>查看完整计划{!publication && `（${version.itemCount} 项）`}</span><ChevronDown size={16} aria-hidden /></summary>
              <ul>{version.items.map((item) => <li key={item.planItemId}>
                {displayRange(item.timeRange, zone)} · {item.title}
                <PlanWorkArrangement item={item} zone={zone} />
                {item.aiReason && <small className="day-panel-note">{item.aiReason}</small>}
              </li>)}</ul>
            </details>
          </article>
        </Fragment>;
      })}
      {query.hasNextPage && <button className="day-link" type="button" disabled={query.isFetchingNextPage}
        onClick={() => void query.fetchNextPage()}>查看更多版本</button>}
    </div>
  </section>;
}
