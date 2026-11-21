import { Copy } from 'lucide-react';
import { useState } from 'react';
import type { LocalPath } from '../../setup/types/setup';

export function SettingsPathRow({ label, value }: { label: string; value: LocalPath }) {
  const [status, setStatus] = useState('');
  return <div><dt>{label === '规划空间位置' ? '位置' : label}</dt><dd className="settings-path">
    <span>{value.displayPath}</span>
    <button className="button-secondary" aria-label={`复制${label}`} onClick={async () => {
      try { await navigator.clipboard.writeText(value.path); setStatus('已复制'); }
      catch { setStatus('复制失败'); }
    }}><Copy size={14} aria-hidden="true" />复制</button>
    {status && <span role="status">{status}</span>}
  </dd></div>;
}
