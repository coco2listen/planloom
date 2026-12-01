import { z } from 'zod';
import { listViewReader, sameListSearch } from '../../../lib/list-view';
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

export const readGoalListView = listViewReader(key, goalSearch, {
  openedScroll: z.number().optional(),
});

export function rememberGoalListView(view: GoalListView) {
  sessionStorage.setItem(key, JSON.stringify(view));
}

export const sameGoalSearch = sameListSearch<GoalSearch>;
