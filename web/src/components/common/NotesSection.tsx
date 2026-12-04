import { useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useId, useRef, useState, type FormEvent, type MouseEvent, type ReactNode } from 'react';
import { useServiceUnavailable } from '../../app/service-health';
import { Feedback } from './Feedback';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '../ui/field';
import { Input } from '../ui/input';
import { NativeSelect, NativeSelectOption } from '../ui/native-select';
import { Textarea } from '../ui/textarea';
import { checkEditorPlanningSpace, readEditorDraft, storeEditorDraft, useEditorPlanningSpace } from '../../lib/editorDraft';
import { isUncertainWrite, useWriteReadBack } from '../../lib/useWriteReadBack';
import { sameNote, stripNoteWhitespace, type Note, type NoteKind, type NoteTarget } from '../../lib/planning-note';

const labels: Record<NoteKind, string> = { FACT: '一次事实', DATE_REQUIREMENT: '指定日期需求', EXPERIENCE: '参考经验' };
type NotesSectionProps = {
  path: string;
  label: string;
  scopeLabel: string;
  stages?: boolean;
  keepUnverified?: boolean;
  kinds: NoteKind[];
  read: (signal?: AbortSignal) => Promise<Note[]>;
  save: (target: NoteTarget, content: string) => Promise<void>;
  relatedQuery?: QueryKey;
  renderHeader?: (addButton: ReactNode) => ReactNode;
};

type NoteAttempt = { selection: NoteTarget; content: string };
type NoteDraft = { note?: Note; stage: string; kind: NoteKind; content: string; attempt?: NoteAttempt };

export function NotesSection(props: NotesSectionProps) {
  return <ResourceNotes key={props.path} {...props} />;
}

function ResourceNotes({ path, label, scopeLabel, stages, keepUnverified, kinds, read, save, relatedQuery, renderHeader }: NotesSectionProps) {
  const titleId = useId();
  const client = useQueryClient();
  const unavailable = useServiceUnavailable();
  const space = useEditorPlanningSpace();
  const query = useQuery({ queryKey: [path], queryFn: ({ signal }) => read(signal) });
  const items = query.data ?? [];
  const [editor, setEditor] = useState<{ note?: Note; space: string }>();
  const draftKey = keepUnverified && space ? `planloom.note.draft:${JSON.stringify([space, path])}` : undefined;
  const saved = draftKey ? readEditorDraft<NoteDraft>(draftKey) : undefined;
  const visibleEditor = editor && (!keepUnverified || editor.space === space)
    ? editor : space && saved ? { note: saved.note, space } : undefined;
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
    const latest = await read();
    client.setQueryData([path], latest);
    if (relatedQuery) void client.invalidateQueries({ queryKey: relatedQuery });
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
          const scope = note.stageName ?? scopeLabel;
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
    {visibleEditor && <NoteEditor key={visibleEditor.space} stages={stages} keepUnverified={keepUnverified}
      draftKey={draftKey} saved={saved} kinds={kinds} label={label} save={save} items={items} {...visibleEditor}
      refresh={refresh} invalidate={() => {
        void client.invalidateQueries({ queryKey: [path] });
        if (relatedQuery) void client.invalidateQueries({ queryKey: relatedQuery });
      }} close={() => {
        if (draftKey) storeEditorDraft(draftKey, undefined);
        setEditor(undefined);
      }} restoreFocus={() => {
        const button = trigger.current?.isConnected ? trigger.current : add.current;
        button?.focus({ preventScroll: true });
      }} />}
  </>;
}

function NoteEditor({ stages, keepUnverified, kinds, label, save, items, note, space, refresh, invalidate, close, restoreFocus, draftKey, saved }: {
  draftKey?: string;
  saved?: NoteDraft;
  stages?: boolean;
  keepUnverified?: boolean;
  kinds: NoteKind[];
  label: string;
  save: NotesSectionProps['save'];
  items: Note[];
  note?: Note;
  space: string;
  refresh: () => Promise<Note[]>;
  invalidate: () => void;
  close: () => void;
  restoreFocus: () => void;
}) {
  const editorId = useId();
  const [stage, setStage] = useState(saved?.stage ?? note?.stageName ?? '');
  const [kind, setKind] = useState<NoteKind>(saved?.kind ?? note?.kind ?? kinds[0]);
  const [draft, setDraft] = useState(saved?.content ?? note?.content ?? '');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<unknown>();
  const [observation, setObservation] = useState<{ current: string; matches: boolean }>();
  const unmatched = observation !== undefined;
  const unavailable = useServiceUnavailable();
  const active = useRef(false);
  const selection = { kind, stageName: note ? note.stageName : stripNoteWhitespace(stage) || null };
  const content = stripNoteWhitespace(draft) ? draft : '';
  const changed = draft !== (note?.content ?? '');
  const achieved = keepUnverified && observation?.matches && content === observation.current;
  const duplicate = !note && !unmatched && items.some(existing => sameNote(existing, selection));
  const attempted = useRef(saved?.attempt);
  function retain(next: Partial<NoteDraft>) {
    if (draftKey) storeEditorDraft(draftKey, { note, stage, kind, content: draft, attempt: attempted.current, ...next });
  }
  const recovery = useWriteReadBack(async () => {
    await checkEditorPlanningSpace(space);
    const latest = await refresh();
    const pending = attempted.current;
    if (!pending) return;
    const current = latest.find(item => sameNote(item, pending.selection))?.content ?? '';
    await checkEditorPlanningSpace(space);
    if (current === pending.content && !keepUnverified) close();
    else setObservation({ current, matches: current === pending.content });
  }, { autoRead: !!saved?.attempt, initiallyRequired: !!saved?.attempt });

  async function submit() {
    if (active.current || duplicate || recovery.required || !changed || achieved) return;
    if (unavailable) {
      setFailure(new Error('连接暂不可用。已保留输入，恢复连接后可重试。'));
      return;
    }
    active.current = true;
    setBusy(true);
    setObservation(undefined);
    setFailure(undefined);
    try {
      await checkEditorPlanningSpace(space);
      attempted.current = { selection, content };
      retain({});
      await save(selection, content);
      invalidate();
      close();
    } catch (error) {
      if (isUncertainWrite(error)) {
        recovery.requireFor(error);
        await recovery.read();
      } else {
        attempted.current = undefined;
        retain({});
        setFailure(error);
      }
    } finally {
      active.current = false;
      setBusy(false);
    }
  }

  const disabled = busy || recovery.reading || recovery.required;
  const preventClose = disabled || (!keepUnverified && unmatched);
  function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submit();
  }

  return <Dialog open onOpenChange={open => {
    if (!open && !active.current && !preventClose && (!note || !changed)) close();
  }}>
    <DialogContent showCloseButton={!preventClose && (!note || !changed)} aria-describedby={undefined}
      onCloseAutoFocus={event => { event.preventDefault(); restoreFocus(); }}>
      <DialogHeader><DialogTitle className="pe-8 [overflow-wrap:anywhere]">
        {note ? '编辑' : '添加'}{label}{note?.stageName && ` · ${note.stageName}`}
      </DialogTitle></DialogHeader>
      <form className="flex min-w-0 flex-col gap-4" onSubmit={submitForm}>
        <FieldGroup>
          {stages && !note && <Field>
            <FieldLabel htmlFor={editorId + '-stage'}>内部阶段（可选）</FieldLabel>
            <Input id={editorId + '-stage'} value={stage} maxLength={200} onChange={event => { setStage(event.target.value); retain({ stage: event.target.value }); }} disabled={disabled} />
          </Field>}
          {note ? <p>{labels[note.kind]}</p> : <Field>
            <FieldLabel htmlFor={editorId + '-kind'}>用途</FieldLabel>
            <NativeSelect id={editorId + '-kind'} value={kind} disabled={disabled}
              onChange={event => {
                const value = kinds.find(option => option === event.target.value) ?? kinds[0];
                setKind(value);
                retain({ kind: value });
              }}>
              {kinds.map(value => <NativeSelectOption key={value} value={value}>{labels[value]}</NativeSelectOption>)}
            </NativeSelect>
          </Field>}
          <Field>
            <FieldLabel htmlFor={editorId + '-content'}>备注正文</FieldLabel>
            <Textarea id={editorId + '-content'} rows={5} maxLength={4000} value={draft}
              onChange={event => { setDraft(event.target.value); retain({ content: event.target.value }); }} disabled={disabled} onBlur={() => {
                if (note && !failure && !unmatched) void submit();
              }} />
            {duplicate && <FieldDescription>该用途已有备注，请从已有备注进入编辑。</FieldDescription>}
            {note && <FieldDescription>离开正文时自动保存。清空正文可移除这条备注。</FieldDescription>}
          </Field>
        </FieldGroup>
        {observation && <Feedback error={new Error(observation.matches ? '当前备注与本次输入一致。' : '当前备注与本次输入不同。')}>
          <p>{keepUnverified ? '原请求仍待核实。输入已保留，请核对当前正文。' : '已保留输入。确认后可以再次保存。'}</p>
          {keepUnverified && !observation.matches && <p>再次保存会覆盖当前正文。</p>}
          <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">当前正文 · {observation.current || '无'}</p>
        </Feedback>}
        {recovery.required && <Feedback error={new Error(recovery.error ? '暂时无法核实当前备注。' : '正在核实当前备注。')}
          retry={recovery.reading || unavailable ? undefined : () => void recovery.read()} />}
        {failure instanceof Error && <Feedback error={failure} />}
        <DialogFooter>
          <Button type="button" variant="outline" onPointerDown={event => event.preventDefault()} onClick={close} disabled={disabled || (unmatched && !keepUnverified)}>取消</Button>
          {achieved ? <Button type="button" onClick={event => { event.preventDefault(); close(); }}>完成核实</Button>
            : <Button type="submit" disabled={disabled || unavailable || duplicate || !changed || (!note && !content)}>
              {busy ? '保存中…' : unmatched || failure ? '再次保存备注' : '保存备注'}
            </Button>}
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
