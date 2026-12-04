import { Circle, CircleCheck, Minus, Plus, X } from 'lucide-react';
import { useId, useLayoutEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle,
} from '../../../components/ui/alert-dialog';
import { Button } from '../../../components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../../../components/ui/collapsible';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { Field, FieldGroup, FieldLabel } from '../../../components/ui/field';
import { Input } from '../../../components/ui/input';
import { NativeSelect, NativeSelectOption } from '../../../components/ui/native-select';
import { Skeleton } from '../../../components/ui/skeleton';
import { Textarea } from '../../../components/ui/textarea';
import { useListTasks } from '../../task/api/tasks';
import { useOutcomeEvidenceWrite } from '../api/outcome-evidence';
import { phaseStatuses, type Milestone, type OutcomeCondition, type Phase } from '../types/goal';

type Evidence = NonNullable<OutcomeCondition['evidence']>;
type Mode = 'view' | 'record' | 'withdraw';
type Draft = { base: OutcomeCondition; content: string; linkUrl: string; localPath: string; taskId: string };
type LeaveRef = RefObject<(() => void) | null>;
type ShowEvidence = (conditionId: string) => void;
type Applied = (message: string) => void;

export const evidenceTriggerId = (conditionId: string) => 'outcome-evidence-' + conditionId;

export function EvidenceConditions({ conditions, milestones, milestone, readOnly = false, onViewMilestone, onViewEvidence, onApplied }: {
  conditions: OutcomeCondition[];
  milestones: Milestone[];
  milestone?: Milestone;
  readOnly?: boolean;
  onViewMilestone?: (id: string) => void;
  onViewEvidence?: ShowEvidence;
  onApplied?: Applied;
}) {
  if (conditions.length === 0) return null;
  return <ul className="goal-conditions">
    {conditions.map(condition => <EvidenceCondition key={condition.conditionId} condition={condition} milestone={milestone} readOnly={readOnly}
      referenced={milestones.find(item => item.milestoneId === condition.referencedMilestone?.id)}
      onViewMilestone={onViewMilestone} onViewEvidence={onViewEvidence} onApplied={onApplied} />)}
  </ul>;
}

function EvidenceCondition({ condition, milestone, referenced, readOnly, onViewMilestone, onViewEvidence, onApplied }: {
  condition: OutcomeCondition;
  milestone?: Milestone;
  referenced?: Milestone;
  readOnly: boolean;
  onViewMilestone?: (id: string) => void;
  onViewEvidence?: ShowEvidence;
  onApplied?: Applied;
}) {
  const evidence = condition.evidence;
  const valid = condition.referencedMilestone ? referenced?.status === 'ACHIEVED' : evidence?.valid;
  const Mark = valid ? CircleCheck : evidence ? X : Circle;
  const label = evidence ? '查看证明' : '记录成果证明';
  const canOpen = evidence || condition.allowedActions.includes('RECORD_EVIDENCE');
  return <li className="goal-condition" data-state={valid ? 'valid' : evidence ? 'invalid' : 'missing'}>
    <Mark size={18} aria-hidden="true" className="goal-condition-mark" />
    <div className="goal-condition-body">
      <div>{condition.content}</div>
      {condition.referencedMilestone ?
        <small className="muted">里程碑 {condition.referencedMilestone.name} · {valid ? '已达成' : '缺少达成确认'}</small>
        : evidence ? <EvidenceCaption evidence={evidence} readOnly={readOnly} />
          : <small className="muted">缺少成果证明</small>}
    </div>
    {!readOnly && <div className="goal-condition-actions">
      {referenced && onViewMilestone && <Button variant="ghost" size="sm" type="button" className="goal-detail-text-action"
        onClick={() => onViewMilestone(referenced.milestoneId)}>查看里程碑</Button>}
      {!condition.referencedMilestone && canOpen && (onViewEvidence
        ? <Button variant="ghost" size="sm" type="button" className="goal-detail-text-action" id={evidenceTriggerId(condition.conditionId)}
          aria-label={label} onClick={() => onViewEvidence(condition.conditionId)}>{label}</Button>
        : <EvidenceDialog condition={condition} milestone={milestone} label={label} onApplied={onApplied} />)}
    </div>}
  </li>;
}

function EvidenceCaption({ evidence, readOnly }: { evidence: Evidence; readOnly: boolean }) {
  if (evidence.invalidReason === 'TASK_NOT_COMPLETED') {
    return <small className="text-destructive">证明已失效：引用的任务「{evidence.task?.name}」已撤销完成确认
      {readOnly && ' · ' + [evidence.content, evidence.linkUrl, evidence.localPath].filter(Boolean).join(' · ')}</small>;
  }
  if (!readOnly) return <small className="sr-only">已有有效证明</small>;
  return <small className="muted">{[evidence.content, evidence.linkUrl, evidence.localPath, evidence.task?.name].filter(Boolean).join(' · ')}</small>;
}

function EvidenceDialog({ condition, milestone, label, onApplied }: {
  condition: OutcomeCondition;
  milestone?: Milestone;
  label: string;
  onApplied?: Applied;
}) {
  const [open, setOpen] = useState(false);
  const draft = useRef<Draft>(undefined);
  const leave = useRef<(() => void) | null>(null);

  return <Dialog open={open} onOpenChange={next => {
    if (next) setOpen(true);
    else leave.current?.();
  }}>
    <DialogTrigger asChild><Button variant="ghost" size="sm" type="button" className="goal-detail-text-action"
      id={evidenceTriggerId(condition.conditionId)}>{label}</Button></DialogTrigger>
    <DialogContent className="ui-theme ui-dialog goal-evidence-dialog" overlayClassName="ui-dialog-scrim"
      showCloseButton={false} aria-describedby={undefined}>
      <OutcomeEvidenceFlow condition={condition} milestone={milestone} draftRef={draft} leaveRef={leave}
        onReturn={() => setOpen(false)} onApplied={onApplied} />
    </DialogContent>
  </Dialog>;
}

function draftFrom(condition: OutcomeCondition): Draft {
  return {
    base: condition, content: condition.evidence?.content ?? '', linkUrl: condition.evidence?.linkUrl ?? '',
    localPath: condition.evidence?.localPath ?? '', taskId: condition.evidence?.task?.id ?? '',
  };
}

export function OutcomeEvidenceFlow({ condition, milestone, phase, draftRef, leaveRef, onReturn, onApplied }: {
  condition: OutcomeCondition;
  milestone?: Milestone;
  phase?: Phase;
  draftRef?: RefObject<Draft | undefined>;
  leaveRef: LeaveRef;
  onReturn: () => void;
  onApplied?: Applied;
}) {
  const [initialMode] = useState<Mode>(() => condition.evidence ? 'view' : 'record');
  const [mode, setMode] = useState(initialMode);
  const [draft, setDraft] = useState(() => draftRef?.current ?? draftFrom(condition));
  const [withdrawn, setWithdrawn] = useState<OutcomeCondition>();
  const [attachments, setAttachments] = useState(Boolean(draft.base.evidence || draft.linkUrl || draft.localPath || draft.taskId));
  const write = useOutcomeEvidenceWrite({ conditionId: condition.conditionId });
  const main = useRef<HTMLTextAreaElement | HTMLHeadingElement>(null);
  const withdrawTrigger = useRef<HTMLButtonElement>(null);
  const editing = mode === 'record';
  const withdrawingInPhase = mode === 'withdraw' && !!phase;
  const title = editing ? (draft.base.evidence ? '重新记录成果证明' : '记录成果证明')
    : withdrawingInPhase ? '撤回「' + condition.content + '」的证明？' : '成果证明';

  function changeDraft(value: Draft) {
    if (draftRef) draftRef.current = value;
    setDraft(value);
  }

  function leave() {
    if (write.pending) return;
    write.resetError();
    if (mode === 'view' || initialMode === 'record') onReturn();
    else setMode('view');
  }

  useLayoutEffect(() => {
    leaveRef.current = leave;
    return () => { leaveRef.current = null; };
  });
  useLayoutEffect(() => {
    main.current?.focus({ preventScroll: true });
  }, [mode]);

  async function record(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.content.trim() || write.versionConflict) return;
    const input = {
      baseVersion: draft.base.version, content: draft.content.trim(), linkUrl: draft.linkUrl.trim() || undefined,
      localPath: draft.localPath.trim() || undefined, taskId: draft.taskId || undefined,
    };
    if (await write.run(() => write.api.record(condition.conditionId, input), input)) {
      if (draftRef) draftRef.current = undefined;
      onReturn();
      onApplied?.('已记录「' + condition.content + '」的证明');
    }
  }

  async function withdraw() {
    if (!withdrawn?.evidence) return;
    if (await write.run(() => write.api.withdraw(condition.conditionId, withdrawn.version))) {
      if (draftRef) draftRef.current = undefined;
      onReturn();
      onApplied?.('已撤回「' + condition.content + '」的证明');
    }
  }

  function resolveConflict(keepDraft: boolean) {
    const resolved = keepDraft ? { ...draft, base: condition } : draftFrom(condition);
    changeDraft(resolved);
    setAttachments(Boolean(resolved.base.evidence || resolved.linkUrl || resolved.localPath || resolved.taskId));
    write.resetError();
  }

  const blocked = write.pending || write.disconnected || write.frozen || write.readRequired;
  const error = <OutcomeEvidenceWriteFeedback write={write} />;
  const withdrawDetails = withdrawn?.evidence && <EvidenceWithdrawalDetails condition={withdrawn} evidence={withdrawn.evidence}
    phase={phase} milestone={milestone} />;
  const withdrawButton = <Button variant="destructive" size="sm" disabled={blocked || write.versionConflict}
    type="button" onClick={() => void withdraw()}>{write.pending ? '正在撤回…' : '撤回证明'}</Button>;

  return <>
    <header className="goal-evidence-title">
      <DialogTitle tabIndex={-1} ref={node => { if (!editing) main.current = node; }}>{title}</DialogTitle>
      {!withdrawingInPhase && <Button className="goal-detail-text-action" variant="ghost" size="sm" type="button"
        disabled={write.pending} onClick={leave} aria-label={phase ? '返回阶段详情' : '关闭'}>{phase ? '返回' : '关闭'}</Button>}
    </header>
    {editing ? <form className="goal-evidence-form" aria-busy={write.pending} onSubmit={event => void record(event)}>
      <p className="font-medium">{condition.content}</p>
      <fieldset className="min-w-0" disabled={write.pending || write.frozen}>
        <FieldGroup className="gap-3">
          <EvidenceFields draft={draft} attachments={attachments} onAttachments={setAttachments} onChange={changeDraft}
            descriptionRef={node => { main.current = node; }} />
        </FieldGroup>
      </fieldset>
      {write.versionConflict ? <div className="goal-evidence-conflict" role="alert">
        <p>这条成果证明已更新。请选择要保存的版本。</p>
        <dl className="goal-evidence-values">
          <dt>编辑开始时</dt><dd>{draft.base.evidence ? <EvidenceValues evidence={draft.base.evidence} /> : '无成果证明'}</dd>
          <dt>当前证明</dt><dd>{condition.evidence ? <EvidenceValues evidence={condition.evidence} /> : '无成果证明'}</dd>
        </dl>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => resolveConflict(false)}>采用当前证明</Button>
          <Button type="button" size="sm" variant="outline" onClick={() => resolveConflict(true)}>保留我的草稿</Button>
        </div>
      </div> : error}
      <footer className="goal-evidence-footer">
        <Button variant="outline" size="sm" disabled={write.pending} type="button" onClick={leave}>{phase ? '返回' : '取消'}</Button>
        {write.observed && <Button variant="outline" size="sm" type="button" onClick={() => resolveConflict(true)}>继续编辑</Button>}
        <Button size="sm" type="submit" disabled={blocked || write.versionConflict || !draft.content.trim()}>
          {write.pending ? '正在保存…' : '保存证明'}
        </Button>
      </footer>
    </form> : withdrawingInPhase ? <>
      {withdrawDetails}
      {error}
      <footer className="goal-evidence-footer">
        <Button variant="outline" size="sm" disabled={write.pending} type="button" onClick={leave}>返回</Button>
        {withdrawButton}
      </footer>
    </> : <>
      <p className="font-medium">{condition.content}</p>
      {condition.evidence
        ? <EvidenceValues evidence={condition.evidence} />
        : <p className="muted">缺少成果证明</p>}
      <footer className="goal-evidence-footer">
        <Button variant="outline" size="sm" type="button" onClick={leave}>返回</Button>
        {condition.allowedActions.includes('WITHDRAW_EVIDENCE') && <Button size="sm" variant="outline" ref={withdrawTrigger}
          type="button" onClick={() => { setWithdrawn(condition); setMode('withdraw'); }}>撤回证明</Button>}
        {condition.allowedActions.includes('RECORD_EVIDENCE') && <Button size="sm" type="button"
          onClick={() => setMode('record')}>重新记录</Button>}
      </footer>
      {!phase && <AlertDialog open={mode === 'withdraw'} onOpenChange={next => { if (!next) leave(); }}>
        <AlertDialogContent className="ui-theme ui-alert goal-evidence-alert" overlayClassName="ui-alert-scrim"
          onEscapeKeyDown={event => { if (write.pending) event.preventDefault(); }}
          onCloseAutoFocus={event => {
            event.preventDefault();
            withdrawTrigger.current?.focus({ preventScroll: true });
          }}>
          <AlertDialogTitle className="ui-alert-title">撤回这条成果证明？</AlertDialogTitle>
          <AlertDialogDescription asChild><div>{withdrawDetails}</div></AlertDialogDescription>
          {error}
          <footer className="ui-alert-actions">
            <AlertDialogCancel size="sm" type="button" disabled={write.pending}>返回</AlertDialogCancel>
            {withdrawButton}
          </footer>
        </AlertDialogContent>
      </AlertDialog>}
    </>}
  </>;
}

function EvidenceFields({ draft, attachments, onAttachments, onChange, descriptionRef }: {
  draft: Draft;
  attachments: boolean;
  onAttachments: (open: boolean) => void;
  onChange: (draft: Draft) => void;
  descriptionRef: (node: HTMLTextAreaElement | null) => void;
}) {
  const fieldId = useId();
  const tasks = useListTasks({ status: 'COMPLETED', includeArchived: true, sort: 'NAME' }, { enabled: attachments });
  const options = tasks.data?.items ?? [];
  const priorTask = draft.base.evidence?.task;
  const showPriorTask = priorTask?.id === draft.taskId && !options.some(task => task.taskId === draft.taskId);
  const ExpandIcon = attachments ? Minus : Plus;
  return <>
    <Field className="gap-1">
      <FieldLabel htmlFor={fieldId + '-description'}>说明</FieldLabel>
      <Textarea ref={descriptionRef} id={fieldId + '-description'} placeholder="输入说明" required rows={3}
        maxLength={4000} value={draft.content} onChange={event => onChange({ ...draft, content: event.currentTarget.value })} />
    </Field>
    <Collapsible className="grid gap-3" open={attachments} onOpenChange={onAttachments}>
      {!draft.base.evidence && <CollapsibleTrigger asChild><Button className="justify-self-start" variant="outline" size="sm" type="button">
        <ExpandIcon data-icon="inline-start" size={14} aria-hidden="true" />{attachments ? '收起佐证' : '添加佐证'}
      </Button></CollapsibleTrigger>}
      <CollapsibleContent>
        <FieldGroup className="gap-3">
          <Field className="gap-1">
            <FieldLabel htmlFor={fieldId + '-url'}>链接</FieldLabel>
            <Input id={fieldId + '-url'} type="text" placeholder="https://" maxLength={2000} value={draft.linkUrl}
              onChange={event => onChange({ ...draft, linkUrl: event.currentTarget.value })} />
          </Field>
          <Field className="gap-1">
            <FieldLabel htmlFor={fieldId + '-path'}>本地路径</FieldLabel>
            <Input id={fieldId + '-path'} maxLength={2000} value={draft.localPath}
              onChange={event => onChange({ ...draft, localPath: event.currentTarget.value })} />
          </Field>
          <Field className="gap-1" data-invalid={showPriorTask && !!draft.base.evidence?.invalidReason}>
            <FieldLabel htmlFor={fieldId + '-task'}>引用已完成任务</FieldLabel>
            {tasks.isPending ? <span role="status"><Skeleton className="h-8 w-full" /><span className="sr-only">正在读取已完成任务</span></span>
              : <NativeSelect className="w-full" id={fieldId + '-task'} value={draft.taskId}
                aria-invalid={showPriorTask && !!draft.base.evidence?.invalidReason}
                onChange={event => onChange({ ...draft, taskId: event.currentTarget.value })}>
                <NativeSelectOption value="">{options.length > 0 ? '选择已完成任务' : '暂无可引用的已完成任务'}</NativeSelectOption>
                {showPriorTask && <NativeSelectOption value={draft.taskId}>{priorTask?.name}（当前引用）</NativeSelectOption>}
                {options.map(task => <NativeSelectOption key={task.taskId} value={task.taskId}>{task.name}</NativeSelectOption>)}
              </NativeSelect>}
            {tasks.error && <Feedback error={tasks.error} retry={() => void tasks.refetch()} />}
            {showPriorTask && draft.base.evidence?.invalidReason &&
              <p className="text-xs text-destructive">当前引用的任务已撤销完成确认。保存前请清除或更换引用。</p>}
          </Field>
        </FieldGroup>
      </CollapsibleContent>
    </Collapsible>
  </>;
}

function safeEvidenceUrl(value: string | null) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function EvidenceValues({ evidence }: { evidence: Evidence }) {
  const url = safeEvidenceUrl(evidence.linkUrl);
  return <dl className="goal-evidence-values">
    <dt>说明</dt><dd>{evidence.content}</dd>
    {evidence.linkUrl && <><dt>链接</dt><dd>{url
      ? <a className="text-primary font-semibold hover:text-primary-hover" href={url} target="_blank" rel="noopener noreferrer">{evidence.linkUrl}</a>
      : evidence.linkUrl}</dd></>}
    {evidence.localPath && <><dt>本地路径</dt><dd>{evidence.localPath}</dd></>}
    {evidence.task && <><dt>引用任务</dt><dd>{evidence.task.name}{!evidence.valid ? '（已撤销完成确认）' : ''}</dd></>}
  </dl>;
}

function EvidenceWithdrawalDetails({ condition, evidence, milestone, phase }: {
  condition: OutcomeCondition;
  evidence: Evidence;
  milestone?: Milestone;
  phase?: Phase;
}) {
  return <div className="goal-evidence-confirm-body">
    {!phase && <p className="font-medium">{condition.content}</p>}
    <EvidenceValues evidence={evidence} />
    {phase && <>
      <p>{phase.name} · 退出条件 {phase.evidenceSummary.valid}/{phase.evidenceSummary.total} → {phase.evidenceSummary.valid - Number(evidence.valid)}/{phase.evidenceSummary.total}</p>
      <p>阶段保持{phaseStatuses[phase.status]}</p>
    </>}
    {milestone?.status === 'ACHIEVED' && <p>里程碑「{milestone.name}」已达成。撤回后该条件变为缺少证明，已达成状态会保留。</p>}
  </div>;
}

export function OutcomeEvidenceWriteFeedback({ write }: { write: ReturnType<typeof useOutcomeEvidenceWrite> }) {
  return <>
    <Feedback error={write.failure} />
    <Feedback error={write.recovery.error} />
    {write.observed && <p role="status">{write.observed}</p>}
    {write.disconnected && <Feedback>连接并核对规划空间后可继续保存。</Feedback>}
    {write.readRequired && <Button variant="outline" size="sm" type="button" disabled={write.recovery.reading}
      onClick={() => void write.recovery.read()}>{write.recovery.reading ? '正在读回…' : '读取最新结果'}</Button>}
  </>;
}
