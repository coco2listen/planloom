import { isDeepStrictEqual } from 'node:util';
import { expect, test, vi } from 'vitest';
import { readGoalListView, rememberGoalListView } from './goal-list-state';
import { readTaskListView, rememberTaskListView } from '../../task/pages/task-list-state';

test('目标和任务列表只恢复结构完整且筛选仍有效的快照', () => {
  const values = new Map<string, string>();
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => values.get(key),
    setItem: (key: string, value: string) => values.set(key, value),
  });
  try {
    const readers = [
      { name: 'goal', read: readGoalListView, remember: rememberGoalListView, optional: { openedScroll: 12 } },
      { name: 'task', read: readTaskListView, remember: rememberTaskListView, optional: { tableScroll: 8, fullComparison: true } },
    ];
    const result = readers.map(({ name, read, remember, optional }) => {
      const cases = [];
      for (const selected of ['0', '42', '975318642000000001']) {
        const view = { search: { q: '目标 ' + selected, includeArchived: true as const }, selected,
          scroll: selected.length * 12, neighbors: ['73', '9'], ...optional };
        values.clear();
        remember(view);
        const key = [...values.keys()][0];
        const restored = read();
        const roundTrip = restored !== undefined && isDeepStrictEqual(JSON.parse(JSON.stringify(restored)), view);
        const required = ['search', 'selected', 'scroll'] as const;
        const absent = required.flatMap(field => {
          const { [field]: _removed, ...rest } = view;
          return [{ name: 'missing ' + field, value: rest }];
        });
        const invalid = [
          { name: 'search', value: { ...view, search: 3 } },
          { name: 'selected', value: { ...view, selected: -1 } },
          { name: 'scroll', value: { ...view, scroll: '12' } },
          { name: 'neighbors', value: { ...view, neighbors: ['73', 9] } },
          ...Object.keys(optional).map(field => ({ name: field, value: { ...view, [field]: null } })),
          { name: 'unknown filter', value: { ...view, search: { unknownFilter: 'x' } } },
          { name: 'invalid filter', value: { ...view, search: { includeArchived: 'true' } } },
        ];
        const acceptedInvalid = [...absent, ...invalid].flatMap(({ name, value }) => {
          values.set(key, JSON.stringify(value));
          return read() === undefined ? [] : [name];
        });
        cases.push({ selected, roundTrip, rejectedCandidates: absent.length + invalid.length, acceptedInvalid });
      }
      return { name, cases };
    });
    expect(result).toMatchInlineSnapshot(`
      [
        {
          "cases": [
            {
              "acceptedInvalid": [],
              "rejectedCandidates": 10,
              "roundTrip": true,
              "selected": "0",
            },
            {
              "acceptedInvalid": [],
              "rejectedCandidates": 10,
              "roundTrip": true,
              "selected": "42",
            },
            {
              "acceptedInvalid": [],
              "rejectedCandidates": 10,
              "roundTrip": true,
              "selected": "975318642000000001",
            },
          ],
          "name": "goal",
        },
        {
          "cases": [
            {
              "acceptedInvalid": [],
              "rejectedCandidates": 11,
              "roundTrip": true,
              "selected": "0",
            },
            {
              "acceptedInvalid": [],
              "rejectedCandidates": 11,
              "roundTrip": true,
              "selected": "42",
            },
            {
              "acceptedInvalid": [],
              "rejectedCandidates": 11,
              "roundTrip": true,
              "selected": "975318642000000001",
            },
          ],
          "name": "task",
        },
      ]
    `);
  } finally {
    vi.unstubAllGlobals();
  }
});
