import { NotebookPen, Box, ClipboardCheck, FileText } from 'lucide-react';
import type { GoalDetail } from '../types/goal';

export function GoalSummary({ goal }: { goal: GoalDetail['goal'] }) {
  const { description, expectedOutcome, completionCriteria, progressNote } = goal;
  const repeatedOutcome = Boolean(expectedOutcome?.trim() && expectedOutcome.trim() === completionCriteria?.trim());
  const entries = [
    description?.trim() && { field: 'description', label: '说明', value: description, icon: FileText },
    expectedOutcome?.trim() && !repeatedOutcome && { field: 'outcome', label: '期望成果', value: expectedOutcome, icon: Box },
    completionCriteria?.trim() && { field: repeatedOutcome ? 'combined' : 'criterion', label: repeatedOutcome ? '成果与完成标准' : '完成标准', value: completionCriteria, icon: ClipboardCheck },
    progressNote?.trim() && { field: 'progress', label: '实际进展', value: progressNote, icon: NotebookPen },
  ].filter(Boolean) as { field: string; label: string; value: string; icon: typeof FileText }[];
  if (entries.length === 0) return null;

  return (
    <section className="rounded-[14px] border border-[#e5e8e7] bg-white p-5" aria-label="说明与目标标准">
      <h2 className="sr-only">说明与目标标准</h2>
      <ul className="m-0 grid list-none gap-4 p-0" role="list">
        {entries.map(({ field, label, value, icon: Icon }) => (
          <li className="flex items-start gap-3" key={field}>
            <div className="mt-0.5 grid size-8 flex-none place-items-center rounded-[10px] bg-[#f4f0fa] text-[#4e3b65]" title={label}>
              <Icon size={16} aria-hidden="true" />
            </div>
            <div className="grid min-w-0 flex-1 gap-1">
              <h3 className="m-0 text-xs font-semibold text-[#5e6e6a]">{label}</h3>
              <ul className="m-0 grid list-none gap-1 p-0 text-sm leading-relaxed text-[#1f2124]" role="list">
                {value.split(/\r\n?|\n/).map(l => l.trimStart()).filter(Boolean).map(l => l.replace(/^-[ \t]+(?=\S)/, '')).map((item, i) => (
                  <li key={i} className="break-anywhere">{item}</li>
                ))}
              </ul>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
