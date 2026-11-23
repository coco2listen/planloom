import { ChevronRight, CircleCheck, Clock3, CloudOff, Dot, LoaderCircle, LockKeyhole, TriangleAlert } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { Button } from '../ui/button';

export function EntryPill({ tone, ...props }: Omit<ComponentProps<typeof Button>, 'variant'> & {
  tone: 'tags' | 'prefs';
}) {
  return <Button variant="ghost" type="button" data-entry-pill={tone} {...props} />;
}

const statuses = {
  saved: { label: '已保存', icon: CircleCheck },
  dirty: { label: '未保存', icon: Clock3 },
  saving: { label: '保存中', icon: LoaderCircle },
  uncertain: { label: '待核实', icon: CloudOff },
  conflict: { label: '有冲突', icon: TriangleAlert },
  readonly: { label: '只读', icon: LockKeyhole },
  missing: { label: '未配置', icon: null },
  success: { label: '正常', icon: CircleCheck },
  warning: { label: '警告', icon: TriangleAlert },
  error: { label: '错误', icon: Dot },
};

export function UiStatusPill({ kind, children, onClick }: {
  kind: keyof typeof statuses; children?: ReactNode; onClick?: () => void;
}) {
  const { label, icon: Icon } = statuses[kind];
  const content = <>{Icon && <Icon size={14} aria-hidden="true" />}{children ?? label}</>;
  return onClick
    ? <button type="button" className="ui-status-pill" data-kind={kind} aria-haspopup="dialog" onClick={onClick}>
      {content}<ChevronRight size={12} aria-hidden="true" />
    </button>
    : <span className="ui-status-pill" data-kind={kind}>{content}</span>;
}
