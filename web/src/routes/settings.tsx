import { createFileRoute } from '@tanstack/react-router';
import { SettingsPage } from '../features/settings/pages/SettingsPage';

export type SettingsCategory = 'business-day' | 'local-service' | 'data-snapshot' | 'ai';

const categories: SettingsCategory[] = ['business-day', 'local-service', 'data-snapshot', 'ai'];

export function validateSettingsSearch(search: Record<string, unknown>): { category?: SettingsCategory } {
  return { category: categories.find(category => category === search.category) };
}

export const Route = createFileRoute('/settings')({
  validateSearch: validateSettingsSearch,
  component: SettingsPage,
});
