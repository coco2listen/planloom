import { useState, type ReactNode } from 'react';
import { FieldRow } from '../../../components/common/FieldRow';
import type { LocalPath } from '../../setup/types/setup';

export function shortSettingsPath(path: string) {
  const segments = path.split('/').filter(Boolean);
  return segments.length > 2 ? '…/' + segments.slice(-2).join('/') : path;
}

export function SettingsPathRow({ label, value, displayLabel = label, short = false, status }: {
  label: string;
  value: LocalPath;
  displayLabel?: ReactNode;
  short?: boolean;
  status?: ReactNode;
}) {
  const [copyStatus, setCopyStatus] = useState('');
  const path = short ? shortSettingsPath(value.displayPath) : value.displayPath;
  return <FieldRow label={displayLabel} action={<>
    <button type="button" className="ui-field-copy" aria-label={`复制${label}`} onClick={async () => {
      try {
        await navigator.clipboard.writeText(value.path);
        setCopyStatus('已复制');
      } catch {
        setCopyStatus('复制失败');
      }
    }}>复制</button>
    {copyStatus && <span role="status" className="ui-field-copy-status">{copyStatus}</span>}
  </>}>
    {status ? <span className="settings-path-with-status">
      <span className="settings-path-value">{path}</span>
      {status}
    </span> : path}
  </FieldRow>;
}
