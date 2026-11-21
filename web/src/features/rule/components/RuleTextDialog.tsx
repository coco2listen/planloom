import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { useRef, useState } from 'react';
import { Dialog } from '../../../components/common/Dialog';
import { Feedback } from '../../../components/common/Feedback';
import { ProblemError } from '../../../lib/http';
import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import type { Problem } from '../../../types/api';
import { ruleTextFormSchema, type RuleTextForm } from '../api/validation';
import { useRuleWrite } from '../api/rules';
import type { Rule } from '../types/rule';

type Conflict = NonNullable<Problem['versionConflict']>;

function text(value: unknown) {
  if (value && typeof value === 'object' && 'text' in value && typeof value.text === 'string') return value.text;
  return '—';
}

export function RuleTextDialog({ rule, disabled }: { rule: Rule; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  const [original, setOriginal] = useState(rule.body);
  const form = useForm<RuleTextForm>({
    resolver: zodResolver(ruleTextFormSchema), defaultValues: { body: rule.body }, mode: 'onChange',
  });
  const body = useWatch({ control: form.control, name: 'body' });
  const { ref: bodyRef, ...bodyField } = form.register('body');
  const [version, setVersion] = useState(rule.version);
  const [conflict, setConflict] = useState<Conflict>();
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const writing = useRef(false);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const keys = useIdempotencyKey();
  const api = useRuleWrite(rule.ruleId);
  const recovery = useWriteReadBack(api.readLatest);
  const uncertain = isUncertainWrite(error);
  const originalRequest = useRef<{ baseVersion: number; body: string }>(undefined);

  function reset(updated = rule) {
    setOriginal(updated.body);
    form.reset({ body: updated.body });
    setVersion(updated.version);
    setConflict(undefined);
    setError(undefined);
    keys.clear();
    recovery.clear();
    originalRequest.current = undefined;
  }

  async function save({ body }: RuleTextForm, baseVersion = version) {
    if (disabled || recovery.required || writing.current) return;
    writing.current = true;
    setBusy(true);
    setError(undefined);
    const input = originalRequest.current ?? { baseVersion, body };
    try {
      const updated = await api.edit(input, keys.headers(input).headers);
      reset(updated);
      setOpen(false);
    } catch (failure) {
      const versionConflict = failure instanceof ProblemError ? failure.problem.versionConflict : undefined;
      setConflict(versionConflict);
      originalRequest.current = isUncertainWrite(failure) ? input : undefined;
      recovery.requireFor(failure);
      if (versionConflict) keys.clear();
      else setError(failure);
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }

  const other = conflict?.fields.find(field => field.field === 'body');
  return <>
    <button type="button" className="rule-edit" disabled={disabled} onClick={() => {
      if (body === original && !conflict) reset();
      setOpen(true);
    }}>编辑正文</button>
    {open && <Dialog className="rule-edit-dialog" title="编辑规则正文" close={() => setOpen(false)} busy={busy} initialFocus={() => textarea.current}>
      <form className="stack rule-form" onSubmit={event => {
        if (originalRequest.current) {
          event.preventDefault();
          void save(originalRequest.current);
        } else {
          void form.handleSubmit(values => save(values))(event);
        }
      }}>
        <div><strong>当前正文</strong><p className="rule-form-value">{original}</p></div>
        <label className="field">新正文
          <textarea {...bodyField} ref={node => { bodyRef(node); textarea.current = node; }}
            rows={4} maxLength={4000} required aria-invalid={Boolean(form.formState.errors.body)} disabled={busy || uncertain} />
        </label>
        {form.formState.errors.body && <p className="rule-input-error">请输入规则正文。</p>}
        {error instanceof Error && <Feedback error={error} retry={recovery.required ? () => void recovery.read() : undefined}>
          {!uncertain && '保存失败，修改仍保留。'}
        </Feedback>}
        <Feedback error={recovery.error} />
        {other && conflict && <div className="feedback rule-text-conflict" role="alert">
          <div className="stack">
            <strong>其他渠道已修改正文</strong>
            <div><p>{text(other.currentValue)}</p><button type="button" className="button-secondary" disabled={busy}
              onClick={() => { void api.refresh(); reset(); setOpen(false); }}>保留其他修改</button></div>
            <div><p>{body}</p><button type="button" className="button-primary" disabled={disabled || busy || !form.formState.isValid}
              onClick={form.handleSubmit(values => save(values, conflict.currentVersion))}>使用本页修改</button></div>
          </div>
        </div>}
        <footer className="rule-dialog-footer">
          {body !== original && <span className="muted">有未保存的修改</span>}
          <button type="button" className="button-secondary" disabled={busy} onClick={() => { reset(); setOpen(false); }}>取消</button>
          <button type="submit" className="button-primary" disabled={disabled || recovery.required || busy || Boolean(conflict) || (!uncertain && (!form.formState.isValid || body === original))}>
            {busy ? '正在保存…' : uncertain ? '按原请求重试' : '保存新版本'}
          </button>
        </footer>
      </form>
    </Dialog>}
  </>;
}
