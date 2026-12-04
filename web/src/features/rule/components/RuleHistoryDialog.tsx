import { RulesDialog } from '../../../components/rules/RulesDialog';
import { useEntityHistoryContent } from '../../audit/components/EntityHistory';

export function RuleHistoryDialog({ id, onClose, onBack }: { id: string; onClose: () => void; onBack?: () => void }) {
  const content = useEntityHistoryContent('RULE', id, true);
  return <RulesDialog title="变更历史" onClose={onClose}>
    {content}
    {onBack && <button type="button" className="quiet" onClick={onBack}>返回规则详情</button>}
  </RulesDialog>;
}
