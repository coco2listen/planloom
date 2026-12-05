import { createFileRoute } from '@tanstack/react-router';
import { SettingsPage } from '../features/settings/pages/SettingsPage';

export const Route = createFileRoute('/settings')({
  component: () => <><title>设置 · Planloom</title><SettingsPage /></>,
});
