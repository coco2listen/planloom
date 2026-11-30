import { createRouter } from '@tanstack/react-router';
import { routeTree } from '../routeTree.gen';
import type { TaskListSearch } from '../features/task/types/task';

export const router = createRouter({ routeTree });

declare module '@tanstack/react-router' {
  interface HistoryState {
    fromDayPlan?: string;
    fromDayView?: { date: string; view: 'draft' | 'review' };
    fromTaskList?: TaskListSearch;
    deletedGoal?: { id: string; name: string };
    deletedTask?: string;
  }

  interface Register {
    router: typeof router;
  }
}
