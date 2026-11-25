import type { DueHint } from '../types/goal';

export function investment(seconds: number | null) {
  if (seconds === null) return '未记录耗时';
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return hours === 0 ? `${minutes} 分` : `${hours} 小时${minutes % 60 ? ` ${minutes % 60} 分` : ''}`;
}

export function deadlineHint(hint: DueHint) {
  if (hint.kind === 'DUE_TODAY') return '今天到期';
  return hint.kind === 'OVERDUE' ? `已逾期 ${hint.days} 天` : `还有 ${hint.days} 天`;
}

export function dateLabel(date: string) {
  const [year, month, day] = date.split('-').map(Number);
  return year + ' 年 ' + month + ' 月 ' + day + ' 日';
}
