import { useRef, useState, type ReactNode } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { EntityHistory } from '../../audit/components/EntityHistory';
import type { Rule, RuleMajorAction } from '../types/rule';
import { RuleActionDialog, type RuleActionDraft } from './RuleActionDialog';
import { RuleScope } from './RuleScope';
import { RuleTextDialog } from './RuleTextDialog';

const displayStatus = { ACTIVE: '生效中', EXPIRED: '已过期', DISABLED: '已停用' };
const updateTime = new Intl.DateTimeFormat('zh-CN', {
  month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

function source(rule: Rule) {
  if (rule.lastChangeViaProposal) return 'AI 提议，Web 确认';
  const channel = rule.lastChange.channel;
  if (channel === 'MCP') return 'AI 经 MCP' + (rule.lastChange.clientLabel ? ' · ' + rule.lastChange.clientLabel : '');
  return channel === 'WEB' ? 'Web' : '系统';
}

export function RuleCard({ rule, readOnly, proposal }: { rule: Rule; readOnly: boolean; proposal: ReactNode }) {
  const [action, setAction] = useState<RuleMajorAction>();
  const [draft, setDraft] = useState<{ action: RuleMajorAction; draft: RuleActionDraft }>();
  const [menuOpen, setMenuOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const latest = updateTime.format(new Date(rule.lastChange.changedAt)).replace(/\s+(?=\d{2}:)/, ' ');
  const emptied = rule.disabledReason === 'GOAL_SCOPE_EMPTIED';

  function open(next: RuleMajorAction) {
    trigger.current?.focus();
    setMenuOpen(false);
    setAction(next);
  }

  return <article className="rule-entry" id={'rule-' + rule.ruleId} aria-label={rule.body}>
    <div className="panel rule-card">
      <div className="rule-card-meta">
        <span className="rule-badge" data-status={rule.displayStatus}>{displayStatus[rule.displayStatus]}</span>
        <span className="muted">更新于 {latest} · {source(rule)}</span>
      </div>
      <p className="rule-card-body">{rule.body}</p>
      {emptied && <p className="muted">最后一个目标被永久删除后自动停用。恢复前须指定至少一个目标。</p>}
      <div className="rule-card-footer">
        <RuleScope scope={rule.scope} />
        <div className="rule-card-actions">
          {rule.allowedActions.includes('UPDATE_TEXT') && <RuleTextDialog rule={rule} disabled={readOnly} />}
          {rule.allowedActions.includes('CHANGE_SCOPE') && <Popover open={menuOpen} onOpenChange={setMenuOpen}>
            <PopoverTrigger asChild><button ref={trigger} type="button" className="button-secondary" disabled={readOnly}>更多操作</button></PopoverTrigger>
            <PopoverContent align="end" className="rule-menu">
              <button type="button" onClick={() => open('scope')}>调整适用范围</button>
              <button type="button" onClick={() => open('disable')}>停用</button>
            </PopoverContent>
          </Popover>}
          <EntityHistory type="RULE" id={rule.ruleId} />
          {rule.allowedActions.includes('ENABLE') && <button ref={trigger} type="button" className="button-secondary"
            disabled={readOnly} onClick={() => open('enable')}>恢复</button>}
        </div>
      </div>
    </div>
    {proposal}
    {action && <RuleActionDialog rule={rule} action={action} staged={draft?.action === action ? draft.draft : undefined}
      close={values => {
        setDraft(values ? { action, draft: values } : undefined);
        setAction(undefined);
      }} />}
  </article>;
}
