import type { GoalSearch } from '../types/goal';

const key = 'planloom:goals:view';

interface ListView {
  search: GoalSearch;
  selected: string;
  scroll: number;
}

export function readGoalListView(): ListView | undefined {
  const stored = sessionStorage.getItem(key);
  if (!stored) return undefined;
  try {
    return JSON.parse(stored) as ListView;
  } catch {
    return undefined;
  }
}

export function rememberGoalListView(view: ListView) {
  sessionStorage.setItem(key, JSON.stringify(view));
}

export function sameGoalSearch(first: GoalSearch, second: GoalSearch) {
  return Object.entries(first).every(([key, value]) => second[key as keyof GoalSearch] === value)
    && Object.entries(second).every(([key, value]) => first[key as keyof GoalSearch] === value);
}
