import { Circle, CircleCheck, Info, Pencil, X } from 'lucide-react';
import { useId, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { Input } from '../../../components/ui/input';
import { NativeSelect, NativeSelectOption } from '../../../components/ui/native-select';
import { useServiceUnavailable } from '../../settings/api/health';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { useListTasks } from '../../task/api/tasks';
import { useOutcomeEvidence } from '../api/outcome-evidence';
import { useGoalMenuDialog, type GoalMenuDialog } from './GoalActionsMenu';
import type { EvidenceSummary, Milestone, OutcomeCondition } from '../types/goal';

type Evidence = NonNullable<OutcomeCondition['evidence']>;

export function evidenceCount(summary: EvidenceSummary) {
  return summary.valid < summary.withEvidence
    ? `${summary.valid}/${summary.total} 条证明有效`
    : `${summary.withEvidence}/${summary.total} 条已有证明`;
}

export function EvidenceConditions({ conditions, milestones, milestone, readOnly = false, onViewMilestone }: {
  conditions: OutcomeCondition[];
  milestones: Milestone[];
  milestone?: Milestone;
  readOnly?: boolean;
  onViewMilestone?: (id: string) => void;
}) {
  if (conditions.length === 0) return null;
  return <ul className="goal-conditions">
    {conditions.map(condition => <EvidenceCondition key={condition.conditionId} condition={condition} milestone={milestone} readOnly={readOnly}
      referenced={milestones.find(item => item.milestoneId === condition.referencedMilestone?.id)}
      onViewMilestone={onViewMilestone} />)}
  </ul>;
}

function EvidenceCondition({ condition, milestone, referenced, readOnly, onViewMilestone }: {
  condition: OutcomeCondition;
  milestone?: Milestone;
  referenced?: Milestone;
  readOnly: boolean;
  onViewMilestone?: (id: string) => void;
}) {
  const editor = useRef<HTMLButtonElement>(null);
  const evidence = condition.evidence;
  const valid = referenced?.status === 'ACHIEVED' || evidence?.valid;
  const Mark = valid ? CircleCheck : evidence ? X : Circle;
  return <li className="goal-condition" data-state={valid ? 'valid' : evidence ? 'invalid' : 'missing'}>
    <Mark size={18} aria-hidden="true" className="goal-condition-mark" />
    <div className="goal-condition-body">
      <div>{condition.content}</div>
      {condition.referencedMilestone
        ? <small className={valid ? 'muted' : 'goal-evidence-warning'}>
          里程碑：{condition.referencedMilestone.name} · {valid ? '已达成' : '缺少达成确认'}
        </small>
        : evidence ? <EvidenceCaption evidence={evidence} includeInvalidContent={readOnly} />
          : <small className="goal-evidence-warning">缺少成果证明</small>}
    </div>
    {!readOnly && <div className="goal-condition-actions">
      {referenced && onViewMilestone && <button type="button" className="goal-evidence-link"
        onClick={() => onViewMilestone(referenced.milestoneId)}>查看里程碑</button>}
      {condition.allowedActions.includes('RECORD_EVIDENCE') && <EvidenceEditor condition={condition} trigger={editor} />}
      {condition.allowedActions.includes('WITHDRAW_EVIDENCE') && evidence &&
        <WithdrawEvidence condition={condition} evidence={evidence} milestone={milestone} editor={editor} />}
    </div>}
  </li>;
}

function EvidenceCaption({ evidence, includeInvalidContent }: { evidence: Evidence; includeInvalidContent: boolean }) {
  const invalid = evidence.invalidReason === 'TASK_NOT_COMPLETED';
  if (invalid && !includeInvalidContent) {
    return <small className="goal-evidence-warning">证明已失效：引用的任务「{evidence.task?.name}」已撤销完成确认</small>;
  }
  return <small className={invalid ? 'goal-evidence-warning' : 'muted'}>
    {invalid ? <>证明已失效：引用的任务「{evidence.task?.name}」已撤销完成确认 · </>
      : evidence.task && <>已完成任务：{evidence.task.name} · </>}
    {evidence.content}
    {evidence.linkUrl && <> · <span>{evidence.linkUrl}</span></>}
    {evidence.localPath && <> · <span>{evidence.localPath}</span></>}
  </small>;
}

function EvidenceEditor({ condition, trigger }: { condition: OutcomeCondition; trigger: RefObject<HTMLButtonElement | null> }) {
  const fieldId = useId();
  const disconnected = useServiceUnavailable();
  const [open, setOpen] = useState(false);
  const [base, setBase] = useState(condition.version);
  const [draft, setDraft] = useState<{ content: string; linkUrl: string; localPath: string; taskId: string }>();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<unknown>();
  const api = useOutcomeEvidence();
  const idempotency = useIdempotencyKey();
  const tasks = useListTasks({ status: 'COMPLETED', includeArchived: true, sort: 'NAME' }, open);
  const evidence = condition.evidence;
  const label = evidence ? '重新记录证明' : '记录成果证明';
  const options = tasks.data?.items ?? [];
  const fields = draft ?? { content: evidence?.content ?? '', linkUrl: evidence?.linkUrl ?? '',
    localPath: evidence?.localPath ?? '', taskId: evidence?.valid ? evidence.task?.id ?? '' : '' };
  const showPreviousTask = fields.taskId === evidence?.task?.id && !options.some(task => task.taskId === fields.taskId);

  function toggle(next: boolean) {
    if (busy) return;
    if (next && !draft) setBase(condition.version);
    setOpen(next);
    setFailure(undefined);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disconnected || busy || !fields.content.trim()) return;
    setBusy(true);
    setFailure(undefined);
    const input = { baseVersion: base, content: fields.content.trim(), linkUrl: fields.linkUrl.trim() || undefined,
      localPath: fields.localPath.trim() || undefined, taskId: fields.taskId || undefined };
    try {
      await api.record(condition.conditionId, input, idempotency.headers(input).headers);
      setOpen(false);
      setDraft(undefined);
      idempotency.clear();
      await api.refresh();
    } catch (error) {
      setFailure(error);
    } finally {
      setBusy(false);
    }
  }

  return <Dialog open={open} onOpenChange={toggle}>
    <DialogTrigger asChild><button ref={trigger} className={evidence ? "goal-evidence-icon" : "goal-evidence-link"} type="button" aria-label={label}>
      {evidence ? <Pencil size={16} aria-hidden="true" /> : label}
    </button></DialogTrigger>
    <DialogContent className="goal-evidence-dialog goal-evidence-editor" showCloseButton={false} aria-describedby={undefined}>
      <EvidenceTitle disabled={busy}>{label}</EvidenceTitle>
      <form className="goal-evidence-form" onSubmit={save}>
        <div className="goal-evidence-detail"><small>成果条件</small><p>{condition.content}</p></div>
        <fieldset disabled={busy}>
          <div className="goal-evidence-field">
            <label htmlFor={fieldId + '-content'}>说明</label>
            <textarea id={fieldId + '-content'} required rows={3} maxLength={4000} value={fields.content}
              onChange={event => setDraft({ ...fields, content: event.currentTarget.value })} />
          </div>
          <div className="goal-evidence-field">
            <label htmlFor={fieldId + '-url'}>链接（可选）</label>
            <Input id={fieldId + '-url'} type="text" placeholder="https://" maxLength={2000} value={fields.linkUrl}
              onChange={event => setDraft({ ...fields, linkUrl: event.currentTarget.value })} />
          </div>
          <div className="goal-evidence-field">
            <label htmlFor={fieldId + '-path'}>本地路径（可选）</label>
            <Input id={fieldId + '-path'} maxLength={2000} value={fields.localPath}
              onChange={event => setDraft({ ...fields, localPath: event.currentTarget.value })} />
          </div>
          <div className="goal-evidence-field">
            <label htmlFor={fieldId + '-task'}>引用已完成任务（可选）</label>
            <NativeSelect className="w-full" id={fieldId + '-task'} value={fields.taskId} disabled={tasks.isPending}
              onChange={event => setDraft({ ...fields, taskId: event.currentTarget.value })}>
              <NativeSelectOption value="">{tasks.isPending ? '正在读取任务…' : '选择已完成任务'}</NativeSelectOption>
              {showPreviousTask && <NativeSelectOption value={fields.taskId}>{evidence?.task?.name}</NativeSelectOption>}
              {options.map(task => <NativeSelectOption key={task.taskId} value={task.taskId}>{task.name}</NativeSelectOption>)}
            </NativeSelect>
          </div>
        </fieldset>
        {tasks.error && <Feedback error={tasks.error} retry={() => void tasks.refetch()} />}
        <p className="goal-evidence-note">只校验记录与引用是否有效；成果是否达标由你判断。</p>
        {failure !== undefined && <Feedback error={failure} />}
        <footer>
          <DialogClose asChild><Button variant="outline" disabled={busy}>取消</Button></DialogClose>
          <Button type="submit" disabled={disconnected || busy || !fields.content.trim()}>{busy ? '保存中…' : '保存'}</Button>
        </footer>
      </form>
    </DialogContent>
  </Dialog>;
}

function EvidenceTitle({ children, disabled }: { children: ReactNode; disabled: boolean }) {
  return <header className="goal-evidence-title">
    <DialogTitle>{children}</DialogTitle>
    <DialogClose className="list-plain-button" aria-label="关闭" disabled={disabled}><X size={16} aria-hidden="true" /></DialogClose>
  </header>;
}

function WithdrawEvidence({ condition, evidence, milestone, editor }: { condition: OutcomeCondition; evidence: Evidence; milestone?: Milestone;
  editor: RefObject<HTMLButtonElement | null>;
}) {
  const api = useOutcomeEvidence();
  return <EvidenceConfirmation trigger="撤回证明" title="撤回这条成果证明？" action="撤回证明" warning
    fallback={editor} baseVersion={condition.version} footerNote="撤回会记入变更历史"
    write={(version, headers) => api.withdraw(condition.conditionId, version, headers)}>
    <div className="goal-evidence-detail"><small>成果条件</small><p>{condition.content}</p></div>
    <div className="goal-evidence-detail"><small>当前证明</small>
      <p>{[evidence.content, evidence.linkUrl, evidence.localPath, evidence.task?.name].filter(Boolean).join(' · ')}</p>
    </div>
    {milestone?.status === 'ACHIEVED'
      ? <p className="goal-evidence-info"><Info size={16} aria-hidden="true" />
        <span>里程碑「{milestone.name}」已达成。撤回后该条件变为缺少证明，已达成状态不会自动撤销；需要时可以「纠正达成」。</span>
      </p>
      : <p className="goal-evidence-info"><Info size={16} aria-hidden="true" /><span>撤回后该条件变为缺少证明。</span></p>}
  </EvidenceConfirmation>;
}

export function MilestoneEvidenceActions({ milestone, menu }: { milestone: Milestone; menu?: GoalMenuDialog }) {
  const api = useOutcomeEvidence();
  const undo = milestone.allowedActions.includes('UNDO_ACHIEVEMENT');
  const allowed = milestone.allowedActions.includes('ACHIEVE') || undo;
  const missing = milestone.blockedActions.find(item => item.action === 'ACHIEVE' && item.reason === 'EVIDENCE_MISSING');
  if (!allowed && !missing) return null;
  if (missing) return <div className="goal-evidence-actions"><Button disabled>确认达成</Button>
    <small className="goal-evidence-warning"><Info size={14} aria-hidden="true" />{missing.missingCount} 条成果条件缺少证明</small></div>;
  const action = undo ? '纠正达成' : '确认达成';
  const confirmation = <EvidenceConfirmation trigger={action} title={`${action}「${milestone.name}」？`} action={action}
      baseVersion={milestone.version} primary menu={menu}
      write={(version, headers) => api.achievement(milestone.milestoneId, version, undo ? 'undo-achievement' : 'achieve', headers)}>
      {undo ? <p>里程碑将回到未达成，已记录的成果证明和阶段历史会保留。</p>
        : milestone.conditions.length > 0
          ? <ul className="goal-evidence-acceptance">{milestone.conditions.map(condition =>
            <li key={condition.conditionId}><CircleCheck size={16} aria-hidden="true" />{condition.content}</li>)}</ul>
          : <p>请核对里程碑成果后确认。</p>}
    </EvidenceConfirmation>;
  return menu ? confirmation : <div className="goal-evidence-actions">{confirmation}</div>;
}

function EvidenceConfirmation({ trigger, title, action, warning = false, primary = false, baseVersion, write, children, fallback, footerNote, menu }: {
  trigger: string;
  title: string;
  action: string;
  warning?: boolean;
  primary?: boolean;
  baseVersion: number;
  write: (version: number, headers: HeadersInit) => Promise<void>;
  children: ReactNode;
  fallback?: RefObject<HTMLButtonElement | null>;
  footerNote?: string;
  menu?: GoalMenuDialog;
}) {
  const disconnected = useServiceUnavailable();
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState(baseVersion);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<unknown>();
  const saved = useRef(false);
  const key = useIdempotencyKey();
  const api = useOutcomeEvidence();
  function toggle(next: boolean) {
    if (busy) return;
    setOpen(next);
    setFailure(undefined);
    if (next) {
      saved.current = false;
      setVersion(baseVersion);
    } else {
      menu?.close();
      key.clear();
    }
  }
  async function submit() {
    if (disconnected || busy) return;
    setBusy(true);
    setFailure(undefined);
    try {
      await write(version, key.headers({ title, version }).headers);
      saved.current = true;
      setOpen(false);
      menu?.close();
      key.clear();
      await api.refresh();
    } catch (error) {
      setFailure(error);
    } finally {
      setBusy(false);
    }
  }
  useGoalMenuDialog(menu, () => toggle(true));
  return <Dialog open={open} onOpenChange={toggle}>
    {!menu && <DialogTrigger asChild>{primary ? <Button type="button" variant={action === '纠正达成' ? 'outline' : 'default'}>{trigger}</Button>
      : <button className="goal-evidence-link" type="button">{trigger}</button>}</DialogTrigger>}
    <DialogContent className="goal-evidence-dialog goal-evidence-confirm" data-withdraw={warning || undefined} showCloseButton={false}
      onCloseAutoFocus={event => {
        const target = menu?.trigger ?? (saved.current ? fallback : undefined);
        if (target) {
          event.preventDefault();
          target.current?.focus({ preventScroll: true });
        }
      }}>
      <EvidenceTitle disabled={busy}>{title}</EvidenceTitle>
      <DialogDescription asChild><div className="goal-evidence-confirm-body">{children}</div></DialogDescription>
      {failure !== undefined && <Feedback error={failure} />}
      <footer>
        {footerNote && <p className="goal-evidence-note">{footerNote}</p>}
        <DialogClose asChild><Button variant="outline" disabled={busy}>取消</Button></DialogClose>
        <Button variant={warning ? 'destructive' : 'default'} disabled={disconnected || busy} onClick={() => void submit()}>
          {busy ? '提交中…' : action}
        </Button>
      </footer>
    </DialogContent>
  </Dialog>;
}
