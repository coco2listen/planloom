import type { CSSProperties } from 'react';
import type { ActivityTagRefVO, ColorKey } from '../types/schedule';

export const colors: Record<ColorKey, string> = {
  study: '学习', review: '复习', practice: '实践', work: '工作', planning: '规划',
  meal: '用餐', exercise: '运动', sleep: '睡眠', rest: '休息', free: '自由',
};

export function tagColor({ colorKey, builtinCode }: Pick<ActivityTagRefVO, 'colorKey' | 'builtinCode'>, accent = false) {
  const key = colorKey ?? builtinCode?.toLowerCase() ?? '';
  return Object.hasOwn(colors, key) ? `var(--color-label-${key}${accent ? '-accent' : ''})` : 'var(--color-muted)';
}

export function scheduleTagTone(tag?: Pick<ActivityTagRefVO, 'colorKey' | 'builtinCode'>): CSSProperties {
  const key = tag?.colorKey ?? tag?.builtinCode?.toLowerCase() ?? '';
  if (!Object.hasOwn(colors, key)) return {};
  return Object.fromEntries(['50', '100', '200', '700', 'accent'].map(tone => [
    '--schedule-tag-' + tone, 'var(--color-ui-tag-' + key + '-' + tone + ')',
  ]));
}
