import { useId, useState, type FormEvent } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { RulesDialog } from '../../../components/rules/RulesDialog';
import { Button } from '../../../components/ui/button';
import { Field, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from '../../../components/ui/field';
import { NativeSelect, NativeSelectOption } from '../../../components/ui/native-select';
import { Textarea } from '../../../components/ui/textarea';
import { decisionCyclePath, useDecisionWrite, type DecisionWrite } from '../api/decisions';
import { decisionStatusLabels, type Decision, type DecisionStatus } from '../types/decision';
import { DecisionLinkPicker } from './DecisionLinkPicker';

const sameMembers = (a: string[], b: string[]) => a.length === b.length && a.every(id => b.includes(id));

export function DecisionEditor({ decision, decisions, readOnly, onClose, onSaved }: {
  decision?: Decision; decisions: Decision[]; readOnly: boolean; onClose: () => void; onSaved: (decision: Decision) => void;
}) {
  const id = useId();
  const [original] = useState(decision);
  const [question, setQuestion] = useState(original?.question ?? '');
  const [conclusion, setConclusion] = useState(original?.conclusion ?? '');
  const [status, setStatus] = useState<DecisionStatus>(original?.status ?? 'PENDING');
  const [links, setLinks] = useState(original?.links ?? []);
  const [dependencies, setDependencies] = useState(original?.dependsOn.map(item => item.decisionId) ?? []);
  const [validate, setValidate] = useState(false);
  const write = useDecisionWrite();
  const options = decisions.filter(item => item.decisionId !== original?.decisionId);

  const body = conclusion.trim() ? conclusion : null;
  const missingQuestion = !question.trim();
  const missingConclusion = status === 'CONFIRMED' && body === null;
  const input: Partial<DecisionWrite> = {};
  if (!original || original.question !== question) input.question = question;
  if (!original || original.conclusion !== body) input.conclusion = body;
  if (!original || original.status !== status) input.status = status;
  if (!original || !sameMembers(original.links.map(l => l.type + ':' + l.id), links.map(l => l.type + ':' + l.id))) {
    input.links = links.map(l => ({ targetType: l.type, targetId: l.id }));
  }
  if (!original || !sameMembers(original.dependsOn.map(item => item.decisionId), dependencies)) {
    input.dependsOnDecisionIds = dependencies;
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidate(true);
    if (readOnly || write.isPending || missingQuestion || missingConclusion || !Object.keys(input).length) return;
    write.mutate({ id: original?.decisionId, input }, { onSuccess: onSaved });
  }

  const cycle = decisionCyclePath(write.error)?.map(decisionId =>
    decisionId === original?.decisionId ? question : decisions.find(item => item.decisionId === decisionId)?.question ?? decisionId);

  return <RulesDialog title={original ? '编辑决策' : '新建决策'} busy={write.isPending} onClose={onClose}
    initialFocus={() => document.getElementById(id + '-question')}>
    <form onSubmit={submit} noValidate>
      <FieldSet disabled={readOnly || write.isPending}>
        <FieldGroup className="gap-4">
          <Field data-invalid={validate && missingQuestion}>
            <FieldLabel htmlFor={id + '-question'}>问题</FieldLabel>
            <Textarea id={id + '-question'} className="min-h-[4.5rem] m-0 resize-y" required maxLength={2000} value={question}
              aria-invalid={validate && missingQuestion} onChange={e => setQuestion(e.target.value)} />
            {validate && missingQuestion && <FieldError>请填写决策问题。</FieldError>}
          </Field>
          <Field>
            <FieldLabel htmlFor={id + '-status'}>状态</FieldLabel>
            <NativeSelect id={id + '-status'} value={status} onChange={e => setStatus(e.target.value as DecisionStatus)}>
              {(Object.keys(decisionStatusLabels) as DecisionStatus[]).map(v =>
                <NativeSelectOption key={v} value={v}>{decisionStatusLabels[v]}</NativeSelectOption>)}
            </NativeSelect>
          </Field>
          <Field data-invalid={validate && missingConclusion}>
            <FieldLabel htmlFor={id + '-conclusion'}>结论</FieldLabel>
            <Textarea id={id + '-conclusion'} className="min-h-[4.5rem] m-0 resize-y" value={conclusion} maxLength={4000} required={status === 'CONFIRMED'}
              aria-invalid={validate && missingConclusion} onChange={e => setConclusion(e.target.value)} />
            {validate && missingConclusion && <FieldError>已确认的决策需要填写结论。</FieldError>}
          </Field>
          <DecisionLinkPicker links={links} onChange={setLinks} />
          <FieldSet>
            <FieldLegend variant="label">依赖决策</FieldLegend>
            {options.length === 0 ? <p className="record-meta">没有其他决策</p>
              : <FieldGroup className="max-h-44 overflow-auto gap-2">
                {options.map(item => <label key={item.decisionId} className="flex items-baseline gap-2">
                  <input type="checkbox" className="shrink-0" checked={dependencies.includes(item.decisionId)} onChange={e => {
                    write.reset();
                    setDependencies(prev => e.target.checked ? [...prev, item.decisionId] : prev.filter(v => v !== item.decisionId));
                  }} />
                  <span>{item.question}</span>
                </label>)}
              </FieldGroup>}
            <Feedback error={write.error}>{cycle && <p>{cycle.join(' → ')}</p>}</Feedback>
          </FieldSet>
        </FieldGroup>
      </FieldSet>
      <div className="record-actions justify-end">
        <Button type="button" variant="outline" disabled={write.isPending} onClick={onClose}>取消</Button>
        <Button type="submit" className="button-primary" disabled={readOnly || write.isPending || !Object.keys(input).length}>
          {write.isPending ? '正在保存…' : '保存决策'}
        </Button>
      </div>
    </form>
  </RulesDialog>;
}
