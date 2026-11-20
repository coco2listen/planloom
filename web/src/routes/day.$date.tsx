import { createFileRoute } from '@tanstack/react-router';
import { DayPlanPage } from '../features/dayplan/pages/DayPlanPage';

export const Route = createFileRoute('/day/$date')({
  component: function DayPlanRoute() {
    const { date } = Route.useParams();
    return <DayPlanPage key={date} date={date} />;
  },
});
