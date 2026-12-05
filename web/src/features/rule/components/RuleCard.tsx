import { cn } from 'cn';
import { ChevronRight, FileText, Hourglass, CircleMinus } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { RulesDialog, RulesDialogFrame } from '../../../components/rules/RulesDialog';
import { ruleStatusLabels, type Rule, type RuleScopeAction } from '../types/rule';
import { RuleActionDialog, type RuleActionDraft } from './RuleActionDialog';
import { RuleScope } from './RuleScope';
import { RuleTextDialog } from './RuleTextDialog';

export function RuleCard({ rule, visible, readOnly }: { rule: Rule; visible: boolean; readOnly: boolean }) {
  const [details, setDetails] = useState(false);
  const [editor, setEditor] = useState<'open' | 'draft'>();
  const [action, setAction] = useState<RuleScopeAction>();
  const [draft, setDraft] = useState<{ action: RuleScopeAction; draft: RuleActionDraft }>();
  const trigger = useRef<HTMLButtonElement>(null);
  const row = useRef<HTMLElement>(null);
  const previousDetail = useRef(false);
  const lastAction = useRef<string>(undefined);

  function backToDetails() {
    setAction(undefined);
    setDetails(true);
  }

  const Icon = rule.displayStatus === 'ACTIVE' ? FileText : rule.displayStatus === 'EXPIRED' ? Hourglass : CircleMinus;
  const emptied = rule.disabledReason === 'GOAL_SCOPE_EMPTIED';

  useLayoutEffect(() => {
    if (details || editor === 'open' || action || !previousDetail.current) return;
    previousDetail.current = false;
    if (visible) trigger.current?.focus();
    else row.current?.closest('section')?.querySelector<HTMLElement>('input:checked')?.focus();
  }, [details, editor, action, visible]);

  useLayoutEffect(() => {
    const entry = row.current;
    const section = entry?.closest('section');
    return () => {
      if (!entry || (!previousDetail.current && !entry.contains(document.activeElement))) return;
      queueMicrotask(() => {
        if (!entry.isConnected && document.activeElement === document.body) {
          section?.querySelector<HTMLElement>('input:checked')?.focus();
        }
      });
    };
  }, []);

  function open(next: RuleScopeAction) {
    setDetails(false);
    setAction(next);
  }

  return <article ref={row} className={cn({ 'rule-entry': visible, contents: !visible })} id={'rule-' + rule.ruleId} role={visible ? undefined : 'presentation'} aria-label={visible ? rule.body : undefined}>
    {visible && <button type="button" className="record-entry" ref={trigger} aria-haspopup="dialog"
      onClick={() => { lastAction.current = undefined; previousDetail.current = true; setDetails(true); }}>
      <span className="record-symbol"><Icon size={17} aria-hidden="true" /></span>
      <span className="record-content"><span className="record-text">{rule.body}</span></span>
      <ChevronRight className="record-chevron" size={16} aria-hidden="true" />
    </button>}
    {(details || editor || action) && <RulesDialogFrame open={details || editor === 'open' || !!action}>
      {details && <RulesDialog title="规则详情" hideTitle onClose={() => setDetails(false)}
        initialFocus={() => lastAction.current ? document.querySelector<HTMLElement>(
          `#rule-${CSS.escape(rule.ruleId)} [data-detail-action="${lastAction.current}"]`) : null}>
        <p className="text">{rule.body}</p>
        <RuleScope scope={rule.scope} />
        <p className="record-meta">{ruleStatusLabels[rule.displayStatus]}</p>
        {emptied && <p>最后一个目标被永久删除后自动停用。恢复前须指定至少一个目标。</p>}
        <div className="actions">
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
        </div>
      </RulesDialog>}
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
