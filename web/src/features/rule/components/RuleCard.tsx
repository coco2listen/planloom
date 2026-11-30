import { ChevronRight, FileText, Hourglass, CircleMinus } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { RuleHistoryDialog } from './RuleHistoryDialog';
import { RulesDialog, RulesDialogFrame } from '../../../components/rules/RulesDialog';
import type { Rule, RuleMajorAction, RuleProposal } from '../types/rule';
import { RuleActionDialog, type RuleActionDraft } from './RuleActionDialog';
import { RuleScope } from './RuleScope';
import { RuleTextDialog } from './RuleTextDialog';

export function RuleCard({ rule, readOnly, proposal }: { rule: Rule; readOnly: boolean; proposal?: RuleProposal }) {
  const [details, setDetails] = useState(false);
  const [history, setHistory] = useState(false);
  const [editor, setEditor] = useState<'open' | 'draft'>();
  const [action, setAction] = useState<RuleMajorAction>();
  const [draft, setDraft] = useState<{ action: RuleMajorAction; draft: RuleActionDraft }>();
  const trigger = useRef<HTMLButtonElement>(null);
  const previousDetail = useRef(false);
  const lastAction = useRef<string>(undefined);

  function backToDetails() {
    setHistory(false);
    setAction(undefined);
    setDetails(true);
  }

  const Icon = rule.displayStatus === 'ACTIVE' ? FileText : rule.displayStatus === 'EXPIRED' ? Hourglass : CircleMinus;
  const emptied = rule.disabledReason === 'GOAL_SCOPE_EMPTIED';

  useLayoutEffect(() => {
    if (details || history || editor === 'open' || action || !previousDetail.current) return;
    previousDetail.current = false;
    trigger.current?.focus();
  }, [details, history, editor, action]);

  // 启停、范围变更或跨日刷新都可能把当前规则移出筛选。
  useLayoutEffect(() => {
    const row = trigger.current?.closest('article');
    const filter = row?.closest('section')?.querySelector<HTMLInputElement>('input:checked');
    return () => {
      if (!row || (!previousDetail.current && !row.contains(document.activeElement))) return;
      queueMicrotask(() => {
        if (!row.isConnected && filter?.isConnected && document.activeElement === document.body) filter.focus();
      });
    };
  }, []);

  function open(next: RuleMajorAction) {
    setDetails(false);
    setAction(next);
  }

  return <article className="rule-entry" id={'rule-' + rule.ruleId} aria-label={rule.body}>
    <button type="button" className="record-entry" ref={trigger} aria-haspopup="dialog"
      onClick={() => { lastAction.current = undefined; previousDetail.current = true; setDetails(true); }}>
      <span className="record-symbol"><Icon size={17} aria-hidden="true" /></span>
      <span className="record-content"><span className="record-text">{rule.body}</span></span>
      <ChevronRight className="record-chevron" size={16} aria-hidden="true" />
    </button>
    {(details || history || editor || action) && <RulesDialogFrame open={details || history || editor === 'open' || !!action}>
      {details && <RulesDialog title="规则详情" hideTitle onClose={() => setDetails(false)}
        initialFocus={() => lastAction.current ? document.querySelector<HTMLElement>(
          `#rule-${CSS.escape(rule.ruleId)} [data-detail-action="${lastAction.current}"]`) : null}>
        <p className="text">{rule.body}</p>
        <RuleScope scope={rule.scope} />
        {emptied && <p>最后一个目标被永久删除后自动停用。恢复前须指定至少一个目标。</p>}
        <div className="actions">
          {proposal && <button type="button" className="quiet" onClick={() => {
            previousDetail.current = false;
            setDetails(false);
            requestAnimationFrame(() => document.getElementById('proposal-' + proposal.pendingChangeId)?.focus());
          }}>待确认提议</button>}
          {rule.allowedActions.includes('UPDATE_TEXT') && <button type="button" className="quiet" disabled={readOnly}
            data-detail-action="edit" onClick={() => {
              lastAction.current = 'edit'; setDetails(false); setEditor('open');
            }}>编辑正文</button>}
          {rule.allowedActions.includes('CHANGE_SCOPE') && <button type="button" className="quiet" disabled={readOnly}
            data-detail-action="scope" onClick={() => {
              lastAction.current = 'scope'; open('scope');
            }}>调整适用范围</button>}
          {rule.allowedActions.includes('DISABLE') && <button type="button" className="quiet" disabled={readOnly}
            data-detail-action="disable" onClick={() => {
              lastAction.current = 'disable'; open('disable');
            }}>停用</button>}
          {rule.allowedActions.includes('ENABLE') && <button type="button" className="quiet" disabled={readOnly}
            data-detail-action="enable" onClick={() => {
              lastAction.current = 'enable'; open('enable');
            }}>恢复</button>}
          <button type="button" className="quiet" data-detail-action="history" onClick={() => {
            lastAction.current = 'history'; setDetails(false); setHistory(true);
          }}>变更历史</button>
        </div>
      </RulesDialog>}
      {history && <RuleHistoryDialog id={rule.ruleId} onBack={backToDetails} onClose={() => setHistory(false)} />}
      {editor && <RuleTextDialog rule={rule} open={editor === 'open'} disabled={readOnly || !rule.allowedActions.includes('UPDATE_TEXT')}
        onClose={keepDraft => setEditor(keepDraft ? 'draft' : undefined)}
        onBack={keepDraft => { setEditor(keepDraft ? 'draft' : undefined); backToDetails(); }} />}
      {action && <RuleActionDialog rule={rule} action={action} readOnly={readOnly} staged={draft?.action === action ? draft.draft : undefined} onBack={backToDetails}
        close={values => {
          setDraft(values ? { action, draft: values } : undefined);
          setAction(undefined);
        }} />}
    </RulesDialogFrame>}
  </article>;
}
