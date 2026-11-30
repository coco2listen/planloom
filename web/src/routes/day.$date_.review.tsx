import { createFileRoute } from '@tanstack/react-router';
import { requireBusinessDate } from '../pages/RouteRecovery';
import { DayReviewPage } from '../features/dayreview/pages/DayReviewPage';

export const Route = createFileRoute('/day/$date_/review')({
  beforeLoad: ({ params }) => requireBusinessDate(params.date),
  component: function DayReviewRoute() {
    const { date } = Route.useParams();
    return <><title>{`复盘 · ${date} · Planloom`}</title><DayReviewPage key={date} date={date} /></>;
  },
});
