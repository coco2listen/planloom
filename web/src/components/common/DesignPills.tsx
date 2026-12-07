import { cn } from 'cn';
import { ChevronRight, CircleCheck, Clock3, Dot, LoaderCircle, LockKeyhole, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';

const statuses = {
  saved: { label: '已保存', icon: CircleCheck, tone: 'bg-[var(--color-ui-accent-soft)] text-[var(--color-ui-accent-strong)]' },
  dirty: { label: '未保存', icon: Clock3, tone: 'bg-[var(--color-ui-warning-soft)] text-[var(--color-ui-warning-strong)]' },
  saving: { label: '保存中', icon: LoaderCircle, tone: 'bg-[var(--color-ui-accent-soft)] text-[var(--color-ui-accent-strong)]' },
  conflict: { label: '有冲突', icon: TriangleAlert, tone: 'bg-[var(--color-ui-danger-soft)] text-[var(--color-ui-danger-strong)]' },
  readonly: { label: '只读', icon: LockKeyhole, tone: 'bg-[var(--color-ui-muted)] text-[var(--color-ui-secondary)]' },
  missing: { label: '未配置', icon: null, tone: 'bg-[var(--color-ui-muted)] text-[var(--color-ui-secondary)]' },
  success: { label: '正常', icon: CircleCheck, tone: 'bg-[var(--color-ui-muted)] text-[var(--color-ui-secondary)] [&_svg]:text-[var(--color-ui-accent-strong)]' },
  warning: { label: '警告', icon: TriangleAlert, tone: 'bg-[var(--color-ui-warning-soft)] text-[var(--color-ui-warning-strong)]' },
  error: { label: '错误', icon: Dot, tone: 'bg-[var(--color-ui-danger-soft)] text-[var(--color-ui-danger-strong)]' },
};

export function UiStatusPill({ kind, children, onClick }: { kind: keyof typeof statuses; children?: ReactNode; onClick?: () => void }) {
  const { label, icon: Icon, tone } = statuses[kind];
  const cls = cn('inline-flex w-fit items-center min-h-7 gap-[var(--spacing-control-gap)] px-[var(--spacing-ui-3)] rounded-full font-medium text-[var(--text-ui-label)] leading-[var(--leading-ui-label)] whitespace-nowrap', tone);
  const content = <>{Icon && <Icon size={14} aria-hidden="true" />}{children ?? label}</>;
  return onClick
    ? <button type="button" className={cn(cls, 'hover:brightness-95')} data-kind={kind} aria-haspopup="dialog" onClick={onClick}>{content}<ChevronRight size={12} aria-hidden="true" /></button>
    : <span className={cls} data-kind={kind}>{content}</span>;
}
