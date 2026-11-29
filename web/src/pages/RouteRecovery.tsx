import { Link, notFound, type NotFoundRouteProps } from '@tanstack/react-router';
import { z } from 'zod';

const businessDate = z.iso.date();
const invalidBusinessDate = 'invalid-business-date';

export function requireBusinessDate(date: string) {
  if (!businessDate.safeParse(date).success) throw notFound({ data: invalidBusinessDate });
}

function focusHeading(heading: HTMLHeadingElement | null) {
  heading?.focus();
}

export function RouteRecovery({ data }: NotFoundRouteProps) {
  const reason = data === invalidBusinessDate ? '业务日期无效' : '找不到这个页面';
  return <main className="page-frame">
    <title>{reason + ' · Planloom'}</title>
    <h1 tabIndex={-1} ref={focusHeading}>{reason}</h1>
    <Link to="/day" className="button-secondary">返回日计划</Link>
  </main>;
}
