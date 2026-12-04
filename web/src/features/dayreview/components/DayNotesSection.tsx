import type { ReactNode } from 'react';
import { NotesSection } from '../../../components/common/NotesSection';
import { dayNotesPath, getDayNotes, saveDayNote } from '../api/day-notes';
import { dayReviewQueryKey } from '../api/dayreview';

export function DayNotesSection({ businessDate, future, renderHeader }: {
  businessDate: string;
  future?: boolean;
  renderHeader?: (addButton: ReactNode) => ReactNode;
}) {
  return <NotesSection keepUnverified path={dayNotesPath(businessDate)} label="每日备注" scopeLabel="当日"
    kinds={future ? ['DATE_REQUIREMENT'] : ['FACT', 'DATE_REQUIREMENT', 'EXPERIENCE']}
    read={signal => getDayNotes(businessDate, signal)}
    save={(target, content) => saveDayNote(businessDate, target, content)}
    relatedQuery={dayReviewQueryKey(businessDate)} renderHeader={renderHeader} />;
}
