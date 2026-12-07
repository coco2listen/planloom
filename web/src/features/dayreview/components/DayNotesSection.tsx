import type { ReactNode } from 'react';
import { NotesSection } from '../../../components/common/NotesSection';
import { dayNotesPath, getDayNotes, saveDayNote } from '../api/day-notes';
import { dayReviewQueryKey } from '../api/dayreview';

export function DayNotesSection({ businessDate, future, renderHeader, displayMode }: {
  businessDate: string;
  future?: boolean;
  renderHeader?: (addButton: ReactNode, action: { disabled: boolean; onClick: () => void; browse: () => void }) => ReactNode;
  displayMode?: 'default' | 'compact-strip' | 'flat-review' | 'toolbar' | 'inspector';
}) {
  return <NotesSection path={dayNotesPath(businessDate)} label="每日备注" scopeLabel="当日" contentFirst
    kinds={future ? ['DATE_REQUIREMENT'] : ['FACT', 'DATE_REQUIREMENT', 'EXPERIENCE']}
    read={signal => getDayNotes(businessDate, signal)}
    save={(target, content) => saveDayNote(businessDate, target, content)}
    relatedQuery={dayReviewQueryKey(businessDate)} renderHeader={renderHeader} displayMode={displayMode} />;
}
