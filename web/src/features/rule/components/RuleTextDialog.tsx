import { useEffect, useRef, useState } from 'react';
import { RulesDialog } from '../../../components/rules/RulesDialog';
import { Feedback } from '../../../components/common/Feedback';
import { useRuleWrite } from '../api/rules';
import type { Rule } from '../types/rule';

export function RuleTextDialog({ rule, open, disabled, onClose, onBack }: {
  rule: Rule; open: boolean; disabled: boolean; onClose: (keepDraft?: boolean) => void; onBack: (keepDraft: boolean) => void;
}) {
  const [body, setBody] = useState(rule.body);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const writing = useRef(false);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const api = useRuleWrite(rule.ruleId);

  useEffect(() => { if (!dirty) setBody(rule.body); }, [rule.body, dirty]);

  const invalid = body.trim().length === 0 || body.length > 4000;
  const invalidSave = disabled || invalid || body === rule.body;

  async function save() {
    if (busy || invalidSave || writing.current) return;
    writing.current = true;
    setBusy(true);
    setError(undefined);
    try {
      const updated = await api.edit({ body });
      setBody(updated.body);
      setDirty(false);
      onClose();
    } catch (failure) {
      setError(failure);
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }

  if (!open) return null;
  const keepDraft = dirty && body !== rule.body;
  return <RulesDialog title="编辑规则" onClose={() => onClose(keepDraft)} busy={busy} initialFocus={() => textarea.current}>
    <form className="stack" onSubmit={e => { e.preventDefault(); void save(); }}>
      <label className="field">
        <textarea aria-label="新正文" ref={textarea} className="w-full resize-y" value={body}
          onChange={e => { setBody(e.target.value); setDirty(true); }}
          rows={4} maxLength={4000} required aria-invalid={dirty && invalid} disabled={busy} />
      </label>
      {dirty && invalid && <p className="text-[var(--color-destructive)] text-[var(--text-sm)]">请输入规则正文。</p>}
      <Feedback error={error} />
      <footer className="flex flex-wrap justify-end items-center gap-2">
        {body !== rule.body && <span className="muted mr-auto">有未保存的修改</span>}
        <button type="button" className="quiet" disabled={busy} onClick={() => onBack(keepDraft)}>返回规则详情</button>
        <button type="submit" className="button-primary aria-disabled:opacity-60 aria-disabled:cursor-default" disabled={invalidSave} aria-disabled={busy || undefined}>
          {busy ? '正在保存…' : '保存修改'}
        </button>
      </footer>
    </form>
  </RulesDialog>;
}
