import { NotebookPen, Box, ClipboardCheck, FileText } from 'lucide-react';
import type { GoalDetail } from '../types/goal';

type Entry = {
  field: 'description' | 'outcome' | 'criterion' | 'combined' | 'progress';
  label: string;
  value: string;
  icon: typeof FileText;
  locked?: boolean;
};

export function GoalSummary({ goal }: { goal: GoalDetail['goal'] }) {
  const { description, expectedOutcome, completionCriteria, progressNote } = goal;
  const repeatedOutcome = Boolean(expectedOutcome?.trim() && expectedOutcome.trim() === completionCriteria?.trim());
  const entries: Entry[] = [];
  if (description?.trim()) {
    entries.push({ field: 'description', label: '说明', value: description, icon: FileText });
  }
  if (expectedOutcome?.trim() && !repeatedOutcome) {
    entries.push({ field: 'outcome', label: '期望成果', value: expectedOutcome, icon: Box });
  }
  if (completionCriteria?.trim()) {
    entries.push({ field: repeatedOutcome ? 'combined' : 'criterion', label: repeatedOutcome ? '成果与验收' : '完成标准', value: completionCriteria,
      icon: ClipboardCheck, locked: goal.status === 'COMPLETED' });
  }
  if (progressNote?.trim()) {
    entries.push({ field: 'progress', label: '实际进展', value: progressNote, icon: NotebookPen });
  }
  if (entries.length === 0) return null;

  return <section className="goal-summary" aria-label="说明与成果验收">
    <h2 className="sr-only">说明与成果验收</h2>
    <ul className="goal-summary-list" role="list">
      {entries.map(({ field, label, value, icon: Icon, locked }) => <li className="goal-summary-entry" key={field} data-field={field}>
        <div className="goal-summary-icon" title={label}>
          <Icon aria-hidden="true" />
        </div>
        <div className="goal-summary-body">
          <h3 className="goal-summary-label">{label}</h3>
          <SummaryText value={value} />
          {locked && <span className="goal-summary-locked">已锁定</span>}
        </div>
      </li>)}
    </ul>
  </section>;
}

function SummaryText({ value }: Pick<Entry, 'value'>) {
  const items = value.split(/\r\n?|\n/)
    .map(line => line.trimStart())
    .filter(Boolean)
    .map(line => line.replace(/^-[ \t]+(?=\S)/, ''));

  return <ul className="goal-summary-lines" role="list">
    {items.map((item, index) => <li key={index}>{item}</li>)}
  </ul>;
}
