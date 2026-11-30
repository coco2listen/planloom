import { z } from 'zod';
import { goalSearch } from '../api/goals';
import type { GoalSearch } from '../types/goal';

const key = 'planloom:goals:view';

export interface GoalListView {
  search: GoalSearch;
  selected: string;
  scroll: number;
  openedScroll?: number;
  neighbors?: string[];
}

const viewSchema = z.object({
  search: z.record(z.string(), z.unknown()),
  selected: z.string(),
  scroll: z.number(),
  openedScroll: z.number().optional(),
  neighbors: z.array(z.string()).optional(),
});

export function readGoalListView(): GoalListView | undefined {
  try {
    const stored = sessionStorage.getItem(key);
    if (!stored) return undefined;
    const view = viewSchema.safeParse(JSON.parse(stored));
    if (!view.success) return undefined;
    const search = goalSearch(view.data.search);
    if (!Object.entries(view.data.search).every(([name, value]) => Object.hasOwn(search, name)
      && search[name as keyof GoalSearch] === value)) return undefined;
    return { ...view.data, search };
  } catch {
    return undefined;
  }
}

export function rememberGoalListView(view: GoalListView) {
  sessionStorage.setItem(key, JSON.stringify(view));
}

export function sameGoalSearch(first: GoalSearch, second: GoalSearch) {
  return Object.entries(first).every(([key, value]) => second[key as keyof GoalSearch] === value)
    && Object.entries(second).every(([key, value]) => first[key as keyof GoalSearch] === value);
}
