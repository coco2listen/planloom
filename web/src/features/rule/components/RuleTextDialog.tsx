import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { useLayoutEffect, useRef, useState } from 'react';
import { RulesDialog } from '../../../components/rules/RulesDialog';
import { Feedback } from '../../../components/common/Feedback';
import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { getWorkspaceAdmission } from '../../../app/workspace-admission';
import { ruleTextFormSchema, type RuleTextForm } from '../api/validation';
import { useRuleWrite } from '../api/rules';
import type { Rule } from '../types/rule';

export function RuleTextDialog({ rule, open, disabled, onClose, onBack }: {
  rule: Rule;
  open: boolean;
  disabled: boolean;
  onClose: (keepDraft?: boolean) => void;
  onBack: (keepDraft: boolean) => void;
}) {
  const original = rule.body;
  const form = useForm<RuleTextForm>({
    resolver: zodResolver(ruleTextFormSchema), defaultValues: { body: rule.body }, mode: 'onChange',
  });
  const body = useWatch({ control: form.control, name: 'body' });
  const { ref: bodyRef, ...bodyField } = form.register('body');
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const writing = useRef(false);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const workspace = useRef(getWorkspaceAdmission().workspace?.path);
  const [observed, setObserved] = useState<string>();
  const api = useRuleWrite(rule.ruleId);
  const recovery = useWriteReadBack(async () => {
    const latest = await api.readLatest(workspace.current);
    setError(undefined);
    setObserved(latest.body);
  }, { autoRead: true });
  const uncertain = isUncertainWrite(error);

  function reset(updated = rule) {
    form.reset({ body: updated.body });
    setError(undefined);
    setObserved(undefined);
    recovery.clear();
  }

  async function save({ body }: RuleTextForm) {
    if (disabled || recovery.required || writing.current) return;
    writing.current = true;
    setBusy(true);
    setError(undefined);
    const input = { body };
    try {
      const updated = await api.edit(input);
      reset(updated);
      onClose();
    } catch (failure) {
      recovery.requireFor(failure);
      setError(failure);
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }

  const { dirtyFields } = form.formState;
  const invalidSave = disabled || recovery.required || (!uncertain && (!form.formState.isValid || body === (observed ?? original)));
  useLayoutEffect(() => {
    form.reset({ body: original }, { keepDirtyValues: true });
  }, [form, original]);

  if (!open) return null;
  const keepDraft = Boolean(dirtyFields.body && body !== original) || uncertain;
  return <RulesDialog title="编辑规则" onClose={() => onClose(keepDraft)} busy={busy} initialFocus={() => textarea.current}>
      <form className="stack rule-form" onSubmit={event => {
        if (busy || invalidSave) {
          event.preventDefault();
          return;
        }
        void form.handleSubmit(values => save(values))(event);
      }}>
        <label className="field">
          <textarea aria-label="新正文" {...bodyField} ref={node => { bodyRef(node); textarea.current = node; }}
            rows={4} maxLength={4000} required aria-invalid={Boolean(form.formState.errors.body)} disabled={busy || uncertain} />
        </label>
        {form.formState.errors.body && <p className="rule-input-error">请输入规则正文。</p>}
        {error instanceof Error && <Feedback error={error} retry={recovery.required ? () => void recovery.read() : undefined}>
          {!uncertain && '保存失败，修改仍保留。'}
        </Feedback>}
        <Feedback error={recovery.error} />
        {observed !== undefined && <div role="status" className="rule-form-value">
          {observed === body ? '当前正文已符合修改，原请求结果仍待核实。'
            : `当前正文为「${observed}」。原请求结果仍待核实，修改仍保留。`}
        </div>}
        <footer className="rule-dialog-footer">
          {body !== original && <span className="muted">有未保存的修改</span>}
          <button type="button" className="quiet" disabled={busy} onClick={() => onBack(keepDraft)}>返回规则详情</button>
          <button type="submit" className="button-primary" disabled={invalidSave} aria-disabled={busy || undefined}>
            {busy ? '正在保存…' : '保存新版本'}
          </button>
        </footer>
      </form>
  </RulesDialog>;
}
