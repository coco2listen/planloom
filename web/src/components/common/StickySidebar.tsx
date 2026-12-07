import type { ReactNode } from 'react';

export function StickySidebar({ className, label, children }: { className?: string; label?: string; children: ReactNode }) {
  return <aside className={className ? `sticky top-4 self-start ${className}` : 'sticky top-4 self-start'} aria-label={label}>{children}</aside>;
}
