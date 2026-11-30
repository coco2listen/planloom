import { useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Phase } from '../types/goal';

function routeColumns(phases: Phase[]) {
  const byId = new Map(phases.map(phase => [phase.phaseId, phase]));
  const incoming = new Map(phases.map(phase => [phase.phaseId,
    phase.predecessorPhaseIds.filter(id => byId.has(id)).length]));
  const successors = new Map<string, string[]>();
  for (const phase of phases) {
    for (const predecessor of phase.predecessorPhaseIds) {
      if (!byId.has(predecessor)) continue;
      const targets = successors.get(predecessor) ?? [];
      targets.push(phase.phaseId);
      successors.set(predecessor, targets);
    }
  }
  const columns = [];
  let ready = phases.filter(phase => incoming.get(phase.phaseId) === 0);
  while (ready.length > 0) {
    columns.push(ready);
    const next = new Set<string>();
    for (const phase of ready) {
      incoming.delete(phase.phaseId);
      for (const id of successors.get(phase.phaseId) ?? []) {
        const count = incoming.get(id)! - 1;
        incoming.set(id, count);
        if (count === 0) next.add(id);
      }
    }
    ready = phases.filter(phase => next.has(phase.phaseId));
  }
  if (incoming.size > 0) columns.push(phases.filter(phase => incoming.has(phase.phaseId)));
  return columns;
}

type Edge = { id: string; path: string };

export function PhaseRoute({ phases, renderPhase }: { phases: Phase[]; renderPhase: (phase: Phase) => ReactNode }) {
  const columns = useMemo(() => routeColumns(phases), [phases]);
  const ranks = useMemo(() => new Map(columns.flatMap((column, rank) => column.map(phase => [phase.phaseId, rank]))), [columns]);
  const hasLongEdge = phases.some(phase => phase.predecessorPhaseIds.some(id =>
    (ranks.get(phase.phaseId) ?? 0) - (ranks.get(id) ?? 0) > 1));
  const graph = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const markerId = useId();
  const hintId = useId();
  const [overflow, setOverflow] = useState(false);
  const [edges, setEdges] = useState<Edge[]>([]);

  useLayoutEffect(() => {
    const container = graph.current;
    const viewport = scroller.current;
    if (!container || !viewport) return;
    const nodes = Array.from(container.querySelectorAll<HTMLElement>('[data-phase-id]'));
    const nodeById = new Map(nodes.map(node => [node.dataset.phaseId, node]));
    const locateEdges = () => {
      setOverflow(viewport.scrollWidth > viewport.clientWidth);
      const origin = container.getBoundingClientRect();
      setEdges(phases.flatMap(phase => {
        const destination = nodeById.get(phase.phaseId)?.getBoundingClientRect();
        if (!destination) return [];
        return phase.predecessorPhaseIds.flatMap(id => {
          const source = nodeById.get(id)?.getBoundingClientRect();
          if (!source || source.right >= destination.left) return [];
          const x1 = source.right - origin.left;
          const x2 = destination.left - origin.left;
          const y1 = source.top + source.height / 2 - origin.top;
          const y2 = destination.top + destination.height / 2 - origin.top;
          const skipsColumn = (ranks.get(phase.phaseId) ?? 0) - (ranks.get(id) ?? 0) > 1;
          const path = skipsColumn
            ? `M ${x1} ${y1} H ${x1 + 14} V 8 H ${x2 - 14} V ${y2} H ${x2}`
            : `M ${x1} ${y1} L ${x2} ${y2}`;
          return [{ id: id + '-' + phase.phaseId, path }];
        });
      }));
    };
    locateEdges();
    const resize = new ResizeObserver(locateEdges);
    for (const node of [viewport, container, ...nodes]) resize.observe(node);
    return () => resize.disconnect();
  }, [phases, ranks]);

  const tracks = columns.map(column => column.length > 1 ? 'minmax(144px, 1.18fr)' : 'minmax(144px, 1fr)').join(' ');
  const style = { '--goal-route-columns': columns.length, '--goal-route-tracks': tracks } as CSSProperties;

  return <>
    {overflow && <p className="goal-phase-scroll-hint" id={hintId}>横向滚动查看完整阶段路线 <span aria-hidden="true">↔</span></p>}
    <div className="goal-phase-scroll" ref={scroller} tabIndex={overflow ? 0 : undefined}
      role={overflow ? 'group' : undefined} aria-describedby={overflow ? hintId : undefined}>
      <div className="goal-phase-route" ref={graph} style={style} data-long-edge={hasLongEdge || undefined}>
        <svg className="goal-phase-edges" width="100%" height="100%" aria-hidden="true">
          <defs><marker id={markerId} viewBox="0 0 6 8" refX="6" refY="4" markerWidth="4" markerHeight="5" orient="auto">
            <path d="M0 0 L6 4 L0 8 Z" fill="currentColor" />
          </marker></defs>
          {edges.map(edge => <path key={edge.id} d={edge.path} fill="none" stroke="currentColor" markerEnd={`url(#${markerId})`} />)}
        </svg>
        {columns.map((column, index) => <div className="goal-phase-column" key={index}>
          {column.map(phase => <div key={phase.phaseId} data-phase-id={phase.phaseId} data-phase-status={phase.status}>
            {renderPhase(phase)}
          </div>)}
        </div>)}
      </div>
    </div>
  </>;
}
