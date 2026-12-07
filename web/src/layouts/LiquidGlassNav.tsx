import { Link } from '@tanstack/react-router';
import type { ComponentType } from 'react';

export interface NavItemConfig {
  key: string;
  to: '/day' | '/goals' | '/tasks' | '/schedule' | '/rules' | '/stats';
  label: string;
  shortLabel?: string;
  search?: Record<string, never>;
  Icon: ComponentType<{ size?: number; 'aria-hidden'?: boolean | 'true' | 'false' }>;
}

export function LiquidGlassNav({ items, activeKey, compact }: {
  items: NavItemConfig[];
  activeKey: string;
  compact: boolean;
}) {
  return (
    <div className="relative inline-flex items-center rounded-full border border-[#e5e8e7] bg-[#f1efea] p-[3px] select-none">
      <nav className="relative z-[2] inline-flex items-center gap-[2px]" aria-label="主导航">
        {items.map(item => {
          const displayLabel = compact && item.shortLabel ? item.shortLabel : item.label;
          const isCurrent = item.key === activeKey;
          return (
            <Link
              key={item.key}
              to={item.to}
              search={item.search ?? {}}
              title={item.label}
              aria-label={item.label}
              aria-current={isCurrent ? 'page' : undefined}
              activeOptions={{ exact: false, includeSearch: false }}
              className={`inline-flex h-[34px] items-center justify-center rounded-full px-3.5 max-lg:px-2.5 text-[13.5px] max-lg:text-[13px] whitespace-nowrap no-underline transition-colors ${
                isCurrent
                  ? 'bg-[#ece5fa] font-semibold text-[#4e3b65]'
                  : 'font-medium text-[#3d4046] hover:bg-[#1f2124]/5 hover:text-[#1f2124]'
              }`}
            >
              <span>{displayLabel}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
