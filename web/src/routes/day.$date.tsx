import { createFileRoute } from '@tanstack/react-router';
import { requireBusinessDate } from '../pages/RouteRecovery';
import { DayPlanPage } from '../features/dayplan/pages/DayPlanPage';

export const Route = createFileRoute('/day/$date')({
  beforeLoad: ({ params }) => requireBusinessDate(params.date),
  component: function DayPlanRoute() {
    const { date } = Route.useParams();
    return <><title>{`日计划 · ${date} · Planloom`}</title><DayPlanPage key={date} date={date} /></>;
  },
});
