import type { TaskSearch } from '../types/task';

const key = 'planloom:tasks:view';

export interface TaskListView {
  search: TaskSearch;
  selected: string;
  scroll: number;
  neighbors?: string[];
}

export function readTaskListView(): TaskListView | undefined {
  const stored = sessionStorage.getItem(key);
  if (!stored) return undefined;
  try {
    return JSON.parse(stored) as TaskListView;
  } catch {
    return undefined;
  }
}

export function rememberTaskListView(view: TaskListView) {
  sessionStorage.setItem(key, JSON.stringify(view));
}

export function sameTaskSearch(first: TaskSearch, second: TaskSearch) {
  return Object.entries(first).every(([name, value]) => second[name as keyof TaskSearch] === value)
    && Object.entries(second).every(([name, value]) => first[name as keyof TaskSearch] === value);
}
