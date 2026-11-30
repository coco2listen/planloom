import { createFileRoute } from '@tanstack/react-router';
import { CurrentDayPage } from '../features/dayplan/pages/CurrentDayPage';

export const Route = createFileRoute('/day/')({ component: () => <><title>日计划 · Planloom</title><CurrentDayPage /></> });
