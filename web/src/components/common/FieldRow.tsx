import type { ReactNode } from 'react';

export function FieldRow({ label, children, action }: { label: ReactNode; children: ReactNode; action?: ReactNode }) {
  return <div className="ui-field-row">
    <dt>{label}</dt>
    <dd>
      <div className="ui-field-value">{children}</div>
      {action && <div className="ui-field-action">{action}</div>}
    </dd>
  </div>;
}
