import { z } from 'zod';
import { listViewReader, sameListSearch } from '../../../lib/list-view';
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

export const readTaskListView = listViewReader(key, taskSearch, {
  tableScroll: z.number().optional(), fullComparison: z.boolean().optional(),
});

export function rememberTaskListView(view: TaskListView) {
  try {
    sessionStorage.setItem(key, JSON.stringify(view));
  } catch {
    // 禁止会话存储时，详情仍可通过路由来源返回筛选后的列表。
  }
}

export const sameTaskSearch = sameListSearch<TaskListSearch>;
