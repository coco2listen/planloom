import { Check, CircleAlert, Copy } from 'lucide-react';
import { useState } from 'react';
import { FieldRow } from '../../../components/common/FieldRow';
import { Button } from '../../../components/ui/button';
import type { LocalPath } from '../../setup/types/setup';

export function shortSettingsPath(path: string) {
  const segments = path.split('/').filter(Boolean);
  return segments.length > 2 ? '…/' + segments.slice(-2).join('/') : path;
}

export function SettingsPathCopy({ label, path }: { label: string; path: string }) {
  const [copyStatus, setCopyStatus] = useState('');
  const CopyIcon = copyStatus === '已复制' ? Check : copyStatus === '复制失败' ? CircleAlert : Copy;
  return <>
    <Button type="button" variant="ghost" size="icon-sm" aria-label={`复制${label}`} onClick={async () => {
      try {
        await navigator.clipboard.writeText(path);
        setCopyStatus('已复制');
      } catch {
        setCopyStatus('复制失败');
      }
    }}><CopyIcon className="size-4" aria-hidden="true" /></Button>
    {copyStatus && <span role="status" className="sr-only">{copyStatus}</span>}
  </>;
}

export function SettingsPathRow({ label, value, short = false }: {
  label: string;
  value: LocalPath;
  short?: boolean;
}) {
  return <FieldRow label={label} action={<SettingsPathCopy key={value.path} label={label} path={value.path} />}>
    {short ? shortSettingsPath(value.displayPath) : value.displayPath}
  </FieldRow>;
}
