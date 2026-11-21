import { createFileRoute } from '@tanstack/react-router';
import { DecisionSection } from '../features/decision/components/DecisionSection';
import { RulesPage } from '../features/rule/pages/RulesPage';

export const Route = createFileRoute('/rules')({
  component: () => <RulesPage><DecisionSection /></RulesPage>,
});
