import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState, type FormEvent, type MouseEvent, type ReactNode } from 'react';
import { useServiceUnavailable } from '../../../app/service-health';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '../../../components/ui/dialog';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '../../../components/ui/field';
import { Input } from '../../../components/ui/input';
import { NativeSelect, NativeSelectOption } from '../../../components/ui/native-select';
import { Textarea } from '../../../components/ui/textarea';
import { checkEditorPlanningSpace, useEditorPlanningSpace } from '../../../lib/editorDraft';
import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { dayReviewQueryKey } from '../../dayreview/api/dayreview';
import { getNotes, notePath, sameNote, saveNote, type Note, type NoteKind, type NoteResource } from '../api/notes';

const labels: Record<NoteKind, string> = { FACT: '一次事实', DATE_REQUIREMENT: '指定日期需求', EXPERIENCE: '参考经验' };
const taskKinds: NoteKind[] = ['FACT', 'EXPERIENCE'];
const dayKinds: NoteKind[] = ['FACT', 'DATE_REQUIREMENT', 'EXPERIENCE'];
const futureKinds: NoteKind[] = ['DATE_REQUIREMENT'];

type NotesSectionProps = { resource: NoteResource; renderHeader?: (addButton: ReactNode) => ReactNode };

export function NotesSection(props: NotesSectionProps) {
  const path = notePath(props.resource);
  return <ResourceNotes key={path} path={path} {...props} />;
}

function ResourceNotes({ resource, path, renderHeader }: NotesSectionProps & { path: string }) {
  const titleId = useId();
  const task = 'taskId' in resource;
  const label = task ? '任务备注' : '每日备注';
  const client = useQueryClient();
  const unavailable = useServiceUnavailable();
  const space = useEditorPlanningSpace();
  const query = useQuery({ queryKey: [path], queryFn: ({ signal }) => getNotes(path, signal) });
  const items = query.data ?? [];
  const [editor, setEditor] = useState<{ note?: Note; space: string }>();
  const add = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const disabled = unavailable || !space || !query.data || query.isError;

  function open(event: MouseEvent<HTMLButtonElement>, note?: Note) {
    if (!space) return;
    trigger.current = event.currentTarget;
    setEditor({ note, space });
  }

  async function refresh() {
    await client.cancelQueries({ queryKey: [path] });
    const latest = await getNotes(path);
    client.setQueryData([path], latest);
    if ('businessDate' in resource) void client.invalidateQueries({ queryKey: dayReviewQueryKey(resource.businessDate) });
    return latest;
  }

  const addButton = <Button ref={add} type="button" variant="outline" size="sm" disabled={disabled}
    onClick={event => open(event)}>添加{label}</Button>;

  return <>
    {renderHeader?.(addButton)}
    {(!renderHeader || items.length > 0 || query.error) && <section aria-labelledby={titleId}
      className={items.length ? 'panel flex min-w-0 flex-col gap-3 p-4' : 'flex min-w-0 flex-col gap-2'}>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={titleId} className={items.length ? 'text-base font-semibold' : 'sr-only'}>{label}</h2>
        {!renderHeader && addButton}
      </header>
      {query.error && <Feedback error={query.error} retry={() => void query.refetch()} />}
      {!!items.length && <ul className="flex min-w-0 flex-col gap-3">
        {items.map(note => {
          const scope = note.stageName ?? (task ? '任务' : '当日');
          return <li key={JSON.stringify([note.stageName, note.kind])} className="flex min-w-0 flex-col gap-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="min-w-0 [overflow-wrap:anywhere]">{scope} · {labels[note.kind]}</h3>
              <Button type="button" variant="outline" size="sm" disabled={disabled}
                aria-label={`编辑 ${scope} ${labels[note.kind]}`} onClick={event => open(event, note)}>编辑</Button>
            </div>
            <p className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere]">{note.content}</p>
          </li>;
        })}
      </ul>}
    </section>}
    {editor && <NoteEditor resource={resource} label={label} path={path} items={items} {...editor}
      refresh={refresh} invalidate={() => {
        void client.invalidateQueries({ queryKey: [path] });
        if ('businessDate' in resource) void client.invalidateQueries({ queryKey: dayReviewQueryKey(resource.businessDate) });
      }} close={() => setEditor(undefined)} restoreFocus={() => {
        const button = trigger.current?.isConnected ? trigger.current : add.current;
        button?.focus({ preventScroll: true });
      }} />}
  </>;
}

function NoteEditor({ resource, label, path, items, note, space, refresh, invalidate, close, restoreFocus }: {
  resource: NoteResource;
  label: string;
  path: string;
  items: Note[];
  note?: Note;
  space: string;
  refresh: () => Promise<Note[]>;
  invalidate: () => void;
  close: () => void;
  restoreFocus: () => void;
}) {
  const editorId = useId();
  const task = 'taskId' in resource;
  const kinds = task ? taskKinds : resource.future ? futureKinds : dayKinds;
  const [stage, setStage] = useState(note?.stageName ?? '');
  const [kind, setKind] = useState<NoteKind>(note?.kind ?? kinds[0]);
  const [draft, setDraft] = useState(note?.content ?? '');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<unknown>();
  const [observed, setObserved] = useState<string>();
  const unmatched = observed !== undefined;
  const unavailable = useServiceUnavailable();
  const active = useRef(false);
  const selection = { kind, stageName: note ? note.stageName : stage.trim() || null };
  const content = draft.trim() ? draft : '';
  const duplicate = !note && !unmatched && items.some(existing => sameNote(existing, selection));
  const attempted = useRef<{ selection: typeof selection; content: string }>(undefined);
  const recovery = useWriteReadBack(async () => {
    await checkEditorPlanningSpace(space);
    const latest = await refresh();
    const pending = attempted.current;
    if (!pending) return;
    const current = latest.find(item => sameNote(item, pending.selection))?.content ?? '';
    if (current === pending.content) close();
    else setObserved(current);
  });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (active.current || unavailable || duplicate || recovery.required) return;
    active.current = true;
    setBusy(true);
    setObserved(undefined);
    setFailure(undefined);
    try {
      await checkEditorPlanningSpace(space);
      attempted.current = { selection, content };
      await saveNote(path, selection, content);
      invalidate();
      close();
    } catch (error) {
      if (isUncertainWrite(error)) {
        recovery.requireFor(error);
        await recovery.read();
      } else setFailure(error);
    } finally {
      active.current = false;
      setBusy(false);
    }
  }

  const disabled = busy || recovery.reading || recovery.required;
  return <Dialog open onOpenChange={open => { if (!open && !busy) close(); }}>
    <DialogContent showCloseButton={!busy} aria-describedby={undefined}
      onCloseAutoFocus={event => { event.preventDefault(); restoreFocus(); }}>
      <DialogHeader><DialogTitle className="pe-8 [overflow-wrap:anywhere]">
        {note ? '编辑' : '添加'}{label}{note?.stageName && ` · ${note.stageName}`}
      </DialogTitle></DialogHeader>
      <form className="flex min-w-0 flex-col gap-4" onSubmit={event => void submit(event)}>
        <FieldGroup>
          {task && !note && <Field>
            <FieldLabel htmlFor={editorId + '-stage'}>内部阶段（可选）</FieldLabel>
            <Input id={editorId + '-stage'} value={stage} maxLength={200} onChange={event => setStage(event.target.value)} disabled={disabled} />
          </Field>}
          {note ? <p>{labels[note.kind]}</p> : <Field>
            <FieldLabel htmlFor={editorId + '-kind'}>用途</FieldLabel>
            <NativeSelect id={editorId + '-kind'} value={kind} disabled={disabled}
              onChange={event => setKind(kinds.find(value => value === event.target.value) ?? kinds[0])}>
              {kinds.map(value => <NativeSelectOption key={value} value={value}>{labels[value]}</NativeSelectOption>)}
            </NativeSelect>
          </Field>}
          <Field>
            <FieldLabel htmlFor={editorId + '-content'}>备注正文</FieldLabel>
            <Textarea id={editorId + '-content'} rows={5} maxLength={4000} value={draft}
              onChange={event => setDraft(event.target.value)} disabled={disabled} />
            {duplicate && <FieldDescription>该用途已有备注，请从已有备注进入编辑。</FieldDescription>}
            {note && <FieldDescription>清空正文并保存可移除这条备注。</FieldDescription>}
          </Field>
        </FieldGroup>
        {unmatched && <Feedback error={new Error('当前备注与本次输入不同。')}>
          <p>已保留输入。确认后可以再次保存。</p>
          <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">当前正文 · {observed || '无'}</p>
        </Feedback>}
        {recovery.required && <Feedback error={new Error(recovery.error ? '暂时无法核实当前备注。' : '正在核实当前备注。')}
          retry={recovery.reading || unavailable ? undefined : () => void recovery.read()} />}
        {failure instanceof Error && <Feedback error={failure} />}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={close} disabled={busy}>取消</Button>
          <Button type="submit" disabled={disabled || unavailable || duplicate || (!note && !content)}>
            {busy ? '保存中…' : unmatched ? '再次保存备注' : '保存备注'}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
