import type { GoalListItem } from '../types/goal';

const dayMs = 86_400_000;
const lookBack = 7;
const lookAhead = 14;

function calendarDay(value: string | null | undefined) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const instant = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(instant) && new Date(instant).toISOString().slice(0, 10) === value ? instant : null;
}

export function buildGoalDeadlineWindow(goals: readonly Pick<GoalListItem, 'deadlineDate'>[], businessDate: string | undefined) {
  const today = calendarDay(businessDate);
  if (today === null) return null;
  let earliest = today;
  let latest = today;
  for (const goal of goals) {
    const due = calendarDay(goal.deadlineDate);
    if (due === null) continue;
    earliest = Math.min(earliest, due);
    latest = Math.max(latest, due);
  }
  return {
    today,
    earliest: Math.max(earliest, today - lookBack * dayMs),
    latest: Math.min(latest, today + lookAhead * dayMs),
  };
}

export type GoalDeadlineWindow = NonNullable<ReturnType<typeof buildGoalDeadlineWindow>>;

export function goalDeadlinePosition(date: string, window: GoalDeadlineWindow) {
  const due = calendarDay(date);
  if (due === null) return null;
  const { today, earliest, latest } = window;
  const duration = Math.max(latest - earliest, dayMs);
  const edge = due < earliest ? 'early' : due > latest ? 'late' : undefined;
  function position(day: number) {
    const offset = Math.max(0, Math.min(day - earliest, duration));
    // PanelUI Timeline 0.19.0 clip-position rule. See LICENSE-panelui.txt.
    return Math.round((5 + offset * (44 / duration)) * 100) / 100;
  }
  return { todayX: position(today), dueX: position(due), edge, days: (due - today) / dayMs };
}
