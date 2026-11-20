import { createFileRoute } from '@tanstack/react-router';
import { SettingsPage } from '../features/settings/pages/SettingsPage';

export type SettingsCategory = 'business-day' | 'local-service' | 'data-snapshot' | 'ai';

const categories: SettingsCategory[] = ['business-day', 'local-service', 'data-snapshot', 'ai'];

export const Route = createFileRoute('/settings')({
  validateSearch: (search: Record<string, unknown>): { category?: SettingsCategory } => ({
    category: categories.find((category) => category === search.category),
  }),
  component: SettingsPage,
});
