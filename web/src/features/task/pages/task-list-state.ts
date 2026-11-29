import type { TaskListSearch } from '../types/task';

const key = 'planloom:tasks:view:comparison';

export interface TaskListView {
  search: TaskListSearch;
  selected: string;
  scroll: number;
  tableScroll?: number;
  fullComparison?: boolean;
  neighbors?: string[];
}

export function readTaskListView(): TaskListView | undefined {
  try {
    const stored = sessionStorage.getItem(key);
    return stored ? JSON.parse(stored) as TaskListView : undefined;
  } catch {
    return undefined;
  }
}

export function rememberTaskListView(view: TaskListView) {
  try {
    sessionStorage.setItem(key, JSON.stringify(view));
  } catch {
    // 禁止会话存储时，详情仍可通过路由来源返回筛选后的列表。
  }
}

export function sameTaskSearch(first: TaskListSearch, second: TaskListSearch) {
  return Object.entries(first).every(([name, value]) => second[name as keyof TaskListSearch] === value)
    && Object.entries(second).every(([name, value]) => first[name as keyof TaskListSearch] === value);
}
