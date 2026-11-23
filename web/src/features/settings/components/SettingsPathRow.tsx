import { useState } from 'react';
import { FieldRow } from '../../../components/common/FieldRow';
import type { LocalPath } from '../../setup/types/setup';

export function SettingsPathRow({ label, value, displayLabel = label }: {
  label: string; value: LocalPath; displayLabel?: string;
}) {
  const [status, setStatus] = useState('');
  return <FieldRow label={displayLabel} action={<>
    <button type="button" className="ui-field-copy" aria-label={`复制${label}`} onClick={async () => {
      try {
        await navigator.clipboard.writeText(value.path);
        setStatus('已复制');
      } catch {
        setStatus('复制失败');
      }
    }}>复制</button>
    {status && <span role="status" className="ui-field-copy-status">{status}</span>}
  </>}>
    {value.displayPath}
  </FieldRow>;
}
