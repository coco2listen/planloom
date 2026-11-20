import { createFileRoute } from '@tanstack/react-router';
import { DayDraftPage } from '../features/dayplan/pages/DayDraftPage';

export const Route = createFileRoute('/day/$date_/draft')({
  component: function DayDraftRoute() {
    const { date } = Route.useParams();
    return <DayDraftPage key={date} date={date} />;
  },
});
