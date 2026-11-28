import { describe, expect, it } from 'vitest';
import { buildGoalDeadlineWindow, goalDeadlinePosition } from './goal-deadline-window';

describe('共用截止日期轴', () => {
  function from(businessDate: string, dates: (string | null)[]) {
    const window = buildGoalDeadlineWindow(dates.map(deadlineDate => ({ deadlineDate })), businessDate);
    if (!window) throw new Error('测试须有有效的业务日期');
    return window;
  }

  it('按原样本使用 9 天范围和共同参照点', () => {
    const window = from('2026-11-28', ['2026-12-07', '2026-12-02', '2026-12-04']);
    expect(goalDeadlinePosition('2026-12-02', window)).toEqual({ todayX: 5, dueX: 24.56, days: 4, edge: undefined });
    expect(goalDeadlinePosition('2026-12-07', window)).toEqual({ todayX: 5, dueX: 49, days: 9, edge: undefined });
  });

  it('将跨度限制为 21 天，并区别越界及边界上的截止日期', () => {
    const window = from('2026-11-28', ['2026-10-01', '2027-01-31', null]);
    expect(goalDeadlinePosition('2026-11-20', window)).toMatchObject({ dueX: 5, edge: 'early', days: -8 });
    expect(goalDeadlinePosition('2026-11-21', window)).toMatchObject({ dueX: 5, edge: undefined, days: -7 });
    expect(goalDeadlinePosition('2026-11-28', window)).toMatchObject({ todayX: 19.67, dueX: 19.67, days: 0 });
    expect(goalDeadlinePosition('2026-12-12', window)).toMatchObject({ dueX: 49, edge: undefined, days: 14 });
    expect(goalDeadlinePosition('2026-12-13', window)).toMatchObject({ dueX: 49, edge: 'late', days: 15 });
    expect(goalDeadlinePosition('2026-11-22', window)?.dueX).toBe(7.1);
  });

  it('按日历日跨年，并在业务日变更时重算', () => {
    const dates = ['2026-12-31', '2027-01-01'];
    expect(goalDeadlinePosition(dates[1], from('2026-12-31', dates))?.days).toBe(1);
    expect(goalDeadlinePosition(dates[1], from('2027-01-01', dates))?.days).toBe(0);
  });

  it('处理今天、空日期和无效日期', () => {
    const window = from('2026-03-08', [null, '2026-02-29', '2026-03-08']);
    expect(goalDeadlinePosition('2026-03-08', window)).toEqual({ todayX: 5, dueX: 5, days: 0, edge: undefined });
    expect(goalDeadlinePosition('2026-02-29', window)).toBeNull();
    expect(buildGoalDeadlineWindow([], undefined)).toBeNull();
  });
});
