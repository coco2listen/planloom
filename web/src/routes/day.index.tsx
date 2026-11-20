import { createFileRoute } from '@tanstack/react-router';
import { CurrentDayPage } from '../features/dayplan/pages/CurrentDayPage';

export const Route = createFileRoute('/day/')({ component: CurrentDayPage });
