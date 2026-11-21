import { createFileRoute } from '@tanstack/react-router';
import { RulesPage } from '../features/rule/pages/RulesPage';

export const Route = createFileRoute('/rules')({
  component: RulesPage,
});
