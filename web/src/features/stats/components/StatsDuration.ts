export function statsDuration(seconds: number | null, compact = false) {
  if (seconds == null) return '—';
  const minutes = Math.round(seconds / 60);
  const hours = Math.floor(minutes / 60);
  if (compact) return hours ? `${hours}时${minutes % 60}分` : `${minutes}分`;
  return hours ? `${hours} 小时 ${minutes % 60} 分` : `${minutes} 分钟`;
}

export function shortStatsDate(value: string) {
  const [, month, day] = value.split('-');
  return `${Number(month)}/${Number(day)}`;
}
