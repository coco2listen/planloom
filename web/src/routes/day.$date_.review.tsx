import { createFileRoute } from '@tanstack/react-router';
import { DayReviewPage } from '../features/dayreview/pages/DayReviewPage';

export const Route = createFileRoute('/day/$date_/review')({
  component: function DayReviewRoute() {
    const { date } = Route.useParams();
    return <DayReviewPage key={date} date={date} />;
  },
});
