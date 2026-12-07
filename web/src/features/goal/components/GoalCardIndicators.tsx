import type { Priority } from '../types/goal';

const priorityChevronPositions = { HIGH: [3, 9, 15], MEDIUM: [6, 12], LOW: [9] };

export function PriorityGlyph({ priority }: { priority: Priority }) {
  return <svg className="goal-priority-glyph" data-priority={priority} width="20" height="20" viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" focusable="false" aria-hidden="true">
    {priorityChevronPositions[priority].map(y => <path key={y} d={`M7 ${y + 5}l5-5 5 5`} />)}
  </svg>;
}
