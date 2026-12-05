import { expect, test, vi } from 'vitest';
import { statsSearch } from './stats';
import { statsDimensions, statsPeriods } from '../types/stats';

// 模拟公开值新增成员，验证运行时入口随同切换。
vi.mock('../types/stats', async load => {
  const original = await load<typeof import('../types/stats')>();
  return {
    ...original,
    statsPeriods: [...original.statsPeriods, 'FIXTURE_PERIOD'],
    statsDimensions: [...original.statsDimensions, 'FIXTURE_DIMENSION'],
  };
});

test('统计路由采用发布枚举并拒绝未发布值', () => {
  const failures = [];
  let tested = 0;
  for (const period of [...statsPeriods, 'NEVER_A_PERIOD']) {
    for (const dimension of [...statsDimensions, 'NEVER_A_DIMENSION']) {
      for (const filter of ['ALL', 'UNASSIGNED', '0', '9'.repeat(19), '9'.repeat(20)]) {
        const filterAllowed = filter.length <= 19 && (dimension !== 'ACTIVITY_TAG' || filter !== 'UNASSIGNED');
        const expected = {
          period: period === 'NEVER_A_PERIOD' ? undefined : period,
          dimension: dimension === 'NEVER_A_DIMENSION' ? undefined : dimension,
          filter: filterAllowed ? filter : undefined,
        };
        const { anchor: _, ...actual } = statsSearch({ period, dimension, filter });
        tested++;
        if (JSON.stringify(actual) !== JSON.stringify(expected)) failures.push({ period, dimension, filter, actual });
      }
    }
  }
  expect({ tested, failures }).toMatchInlineSnapshot(`
    {
      "failures": [],
      "tested": 125,
    }
  `);
});
