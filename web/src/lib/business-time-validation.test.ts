import { expect, test } from 'vitest';
import { goalSearch } from '../features/goal/api/goals';
import { taskSearch } from '../features/task/api/tasks';

test('目标与任务 URL 对日历边界和范围顺序使用同一契约', () => {
  const failures = [];
  let count = 0;
  for (const year of [1900, 1999, 2000, 2026, 2028, 2100]) {
    for (let month = 1; month <= 12; month++) {
      const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
      const prefix = `${year}-${String(month).padStart(2, '0')}-`;
      const first = prefix + '01';
      const final = prefix + last;
      const overflow = prefix + (last + 1);
      const cases = [
        { from: final, to: final, kept: true },
        { from: first, to: final, kept: true },
        { from: final, to: first, kept: false },
        { from: first, to: overflow, kept: false },
        { from: overflow, to: overflow, kept: false },
        { from: first, to: undefined, kept: false },
      ];
      for (const { from, to, kept } of cases) {
        const search = { q: '测试', deadline: 'RANGE', deadlineFrom: from, deadlineTo: to };
        const expected = kept ? ['测试', 'RANGE', from, to] : ['测试', undefined, undefined, undefined];
        const observe = ({ q, deadline, deadlineFrom, deadlineTo }: Pick<ReturnType<typeof goalSearch>, 'q' | 'deadline' | 'deadlineFrom' | 'deadlineTo'>) =>
          [q, deadline, deadlineFrom, deadlineTo];
        const goal = observe(goalSearch(search));
        const task = observe(taskSearch(search) as Pick<ReturnType<typeof goalSearch>, 'q' | 'deadline' | 'deadlineFrom' | 'deadlineTo'>);
        count++;
        if (JSON.stringify(goal) !== JSON.stringify(expected) || JSON.stringify(task) !== JSON.stringify(expected)) {
          failures.push({ year, month, from, to, expected, goal, task });
        }
      }
    }
  }
  expect({ count, failures }).toMatchInlineSnapshot(`
    {
      "count": 432,
      "failures": [],
    }
  `);
});
