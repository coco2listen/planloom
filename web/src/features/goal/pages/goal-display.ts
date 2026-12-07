import type { DueHint, Phase, Priority } from '../types/goal';

export const priorityShort: Record<Priority, string> = {
  HIGH: '高优',
  MEDIUM: '中优',
  LOW: '低优',
};

export const priorityTone: Record<Priority, string> = {
  HIGH: 'bg-[#fdecec] text-[#a62b22]',
  MEDIUM: 'bg-[#f6efe0] text-[#825814]',
  LOW: 'bg-[#eff1f0] text-[#55625f]',
};

export const phaseStatusTone: Record<Phase['status'], string> = {
  NOT_STARTED: 'bg-[#f8f7f4] text-[#5e6e6a]',
  IN_PROGRESS: 'bg-[#ece5fa] text-[#4e3b65]',
  COMPLETED: 'bg-[#edf7ee] text-[#25642d]',
  CANCELLED: 'bg-[#f8f7f4] text-[#5e6e6a]',
};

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
  return `${year} 年 ${month} 月 ${day} 日`;
}
