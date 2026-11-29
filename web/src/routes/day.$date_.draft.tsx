import { createFileRoute } from '@tanstack/react-router';
import { requireBusinessDate } from '../pages/RouteRecovery';
import { DayDraftPage } from '../features/dayplan/pages/DayDraftPage';

export const Route = createFileRoute('/day/$date_/draft')({
  beforeLoad: ({ params }) => requireBusinessDate(params.date),
  component: function DayDraftRoute() {
    const { date } = Route.useParams();
    return <><title>{`草稿 · ${date} · Planloom`}</title><DayDraftPage key={date} date={date} /></>;
  },
});
