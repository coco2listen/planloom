import { Minus, Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '../../../components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../../../components/ui/collapsible';
import type { Reference } from '../types/goal';

export function GoalImpactRow({ label, count, children }: { label: string; count?: number; children?: ReactNode }) {
  const summary = <>
    <span className="min-w-0 flex-1">{label}</span>
    {count !== undefined && <span className="shrink-0">{count} 项</span>}
  </>;
  if (!children) return <div className="flex items-center gap-2 bg-[var(--color-ui-muted)] px-3 py-2 text-sm">{summary}</div>;

  return <Collapsible className="flex min-w-0 flex-col gap-2">
    <CollapsibleTrigger asChild>
      <Button type="button" variant="outline"
        className="group flex w-full gap-2 border-transparent bg-[var(--color-ui-muted)] text-left whitespace-normal transition-colors">
        {summary}
        <span className="grid size-5 shrink-0 place-items-center rounded-full bg-card text-primary" aria-hidden="true">
          <Plus className="size-3.5 group-data-[state=open]:hidden" />
          <Minus className="hidden size-3.5 group-data-[state=open]:block" />
        </span>
      </Button>
    </CollapsibleTrigger>
    <CollapsibleContent className="min-w-0 px-3 text-sm text-muted-foreground [overflow-wrap:anywhere]">
      {children}
    </CollapsibleContent>
  </Collapsible>;
}

export function GoalImpactReferences({ items }: { items: readonly Reference[] }) {
  return <ul role="list" className="flex flex-col gap-1">
    {items.map(item => <li key={item.id}>{item.name ?? '已删除'}</li>)}
  </ul>;
}
