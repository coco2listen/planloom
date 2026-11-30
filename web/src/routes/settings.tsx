import { useCallback } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { SettingsPage } from '../features/settings/pages/SettingsPage';

export type SettingsCategory = 'business-day' | 'ai' | 'local-service' | 'data';

const categories: SettingsCategory[] = ['business-day', 'ai', 'local-service', 'data'];

export function validateSettingsSearch(search: Record<string, unknown>): { category?: SettingsCategory } {
  const value = search.category === 'data-snapshot' ? 'data' : search.category;
  return { category: categories.find(category => category === value) };
}

export const Route = createFileRoute('/settings')({
  validateSearch: validateSettingsSearch,
  component: SettingsRoute,
});

function SettingsRoute() {
  const { category } = Route.useSearch();
  const navigate = Route.useNavigate();
  const onCategoryChange = useCallback((category: SettingsCategory, options?: { replace?: boolean; resetScroll?: boolean }) => {
    void navigate({ search: { category }, ...options });
  }, [navigate]);
  return <><title>设置 · Planloom</title><SettingsPage category={category} onCategoryChange={onCategoryChange} /></>;
}
