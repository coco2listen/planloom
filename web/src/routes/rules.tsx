import { createFileRoute, Link, useLocation } from '@tanstack/react-router';
import { DecisionSection } from '../features/decision/components/DecisionSection';
import { RulesPage } from '../features/rule/pages/RulesPage';
import { captureDialogTrigger } from '../components/rules/RulesDialog';
import '../components/rules/workbench.css';

export const Route = createFileRoute('/rules')({ component: RulesWorkbench });

function RulesWorkbench() {
  const hash = useLocation({ select: location => location.hash });
  const decisionsVisible = hash === 'decisions' || hash.startsWith('decision-');

  return <main className="rules-workbench" aria-label="规则与决策" onClickCapture={captureDialogTrigger}>
    <title>{decisionsVisible ? '决策 · Planloom' : '规则 · Planloom'}</title>
    <nav className="rules-views" aria-label="规则与决策视图">
      <Link to="/rules" hash="rules" hashScrollIntoView={false} resetScroll={false}
        activeOptions={{ includeHash: true }} aria-current={decisionsVisible ? undefined : 'page'}>规则</Link>
      <Link to="/rules" hash="decisions" hashScrollIntoView={false} resetScroll={false}
        activeOptions={{ includeHash: true }} aria-current={decisionsVisible ? 'page' : undefined}>决策</Link>
    </nav>
    {decisionsVisible ? <DecisionSection /> : <RulesPage />}
  </main>;
}
