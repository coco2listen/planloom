import { z } from 'zod';
import { taskSearch } from '../api/tasks';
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

const viewSchema = z.object({
  search: z.record(z.string(), z.unknown()),
  selected: z.string(),
  scroll: z.number(),
  tableScroll: z.number().optional(),
  fullComparison: z.boolean().optional(),
  neighbors: z.array(z.string()).optional(),
});

export function readTaskListView(): TaskListView | undefined {
  try {
    const stored = sessionStorage.getItem(key);
    if (!stored) return undefined;
    const view = viewSchema.safeParse(JSON.parse(stored));
    if (!view.success) return undefined;
    const search = taskSearch(view.data.search);
    if (!Object.entries(view.data.search).every(([name, value]) => Object.hasOwn(search, name)
      && search[name as keyof TaskListSearch] === value)) return undefined;
    return { ...view.data, search };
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
