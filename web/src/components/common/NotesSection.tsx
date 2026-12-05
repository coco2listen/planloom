import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useId, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useServiceUnavailable } from '../../app/service-health';
import { Feedback } from './Feedback';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '../ui/field';
import { Input } from '../ui/input';
import { NativeSelect, NativeSelectOption } from '../ui/native-select';
import { Textarea } from '../ui/textarea';
import { sameNote, stripNoteWhitespace, type Note, type NoteKind, type NoteTarget } from '../../lib/planning-note';

const labels: Record<NoteKind, string> = { FACT: '一次事实', DATE_REQUIREMENT: '指定日期需求', EXPERIENCE: '参考经验' };
type NotesSectionProps = {
  path: string;
  label: string;
  scopeLabel: string;
  stages?: boolean;
  kinds: NoteKind[];
  read: (signal?: AbortSignal) => Promise<Note[]>;
  save: (target: NoteTarget, content: string) => Promise<void>;
  relatedQuery?: QueryKey;
  renderHeader?: (addButton: ReactNode) => ReactNode;
};

export function NotesSection(props: NotesSectionProps) {
  return <ResourceNotes key={props.path} {...props} />;
}

function ResourceNotes({ path, label, scopeLabel, stages, kinds, read, save, relatedQuery, renderHeader }: NotesSectionProps) {
  const titleId = useId();
  const client = useQueryClient();
  const unavailable = useServiceUnavailable();
  const query = useQuery({ queryKey: [path], queryFn: ({ signal }) => read(signal) });
  const items = query.data ?? [];
  const [editor, setEditor] = useState<{ note?: Note }>();
  const add = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const disabled = unavailable || !query.data || query.isError;

  function open(event: MouseEvent<HTMLButtonElement>, note?: Note) {
    trigger.current = event.currentTarget;
    setEditor({ note });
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
    {editor && <NoteEditor path={path} stages={stages} kinds={kinds} label={label} save={save} items={items} {...editor}
      invalidate={async () => {
        await client.invalidateQueries({ queryKey: [path] });
        if (relatedQuery) void client.invalidateQueries({ queryKey: relatedQuery });
      }} close={() => setEditor(undefined)} restoreFocus={() => {
        const button = trigger.current?.isConnected ? trigger.current : add.current;
        button?.focus({ preventScroll: true });
      }} />}
  </>;
}

function NoteEditor({ path, stages, kinds, label, save, items, note, invalidate, close, restoreFocus }: {
  path: string;
  stages?: boolean;
  kinds: NoteKind[];
  label: string;
  save: NotesSectionProps['save'];
  items: Note[];
  note?: Note;
  invalidate: () => Promise<void>;
  close: () => void;
  restoreFocus: () => void;
}) {
  const editorId = useId();
  const unavailable = useServiceUnavailable();
  const form = useForm({ defaultValues: { stage: note?.stageName ?? '', kind: note?.kind ?? kinds[0], content: note?.content ?? '' } });
  const values = useWatch({ control: form.control });
  const selection = { kind: values.kind ?? kinds[0], stageName: note ? note.stageName : stripNoteWhitespace(values.stage ?? '') || null };
  const duplicate = !note && items.some(existing => sameNote(existing, selection));
  const content = stripNoteWhitespace(values.content ?? '') ? values.content ?? '' : '';
  const mutation = useMutation({
    scope: { id: path },
    mutationFn: ({ target, body }: { target: NoteTarget; body: string }) => save(target, body),
    onSuccess: invalidate,
  });
  const [savedContent, setSavedContent] = useState(note?.content ?? '');
  const attemptedContent = useRef<string>(undefined);
  const saving = useRef(false);
  const changed = content !== savedContent;

  async function submit(explicit = false) {
    const body = form.getValues('content');
    const normalized = stripNoteWhitespace(body) ? body : '';
    if (saving.current || duplicate || unavailable || (!note && !normalized)) return;
    if (normalized === savedContent && !mutation.isError) return;
    if (!explicit && attemptedContent.current === normalized) return;

    attemptedContent.current = normalized;
    saving.current = true;
    try {
      await mutation.mutateAsync({ target: selection, body: normalized });
      setSavedContent(normalized);
      if (form.getValues('content') === body && (explicit || normalized === '')) close();
    } catch {
      return;
    } finally {
      saving.current = false;
    }
  }

  const autoSave = useEffectEvent(() => void submit());
  useEffect(() => {
    if (!note || !changed || unavailable || mutation.isPending || mutation.isError || attemptedContent.current === content) return;
    const timer = window.setTimeout(autoSave, 400);
    return () => window.clearTimeout(timer);
  }, [note, changed, content, unavailable, mutation.isPending, mutation.isError, savedContent]);

  return <Dialog open onOpenChange={open => {
    if (!open && !saving.current && (!note || !changed)) close();
  }}>
    <DialogContent showCloseButton={!mutation.isPending && (!note || !changed)} aria-describedby={undefined}
      onCloseAutoFocus={event => { event.preventDefault(); restoreFocus(); }}>
      <DialogHeader><DialogTitle className="pe-8 [overflow-wrap:anywhere]">
        {note ? '编辑' : '添加'}{label}{note?.stageName && ` · ${note.stageName}`}
      </DialogTitle></DialogHeader>
      <form className="flex min-w-0 flex-col gap-4" onSubmit={form.handleSubmit(() => submit(true))}>
        <FieldGroup>
          {stages && !note && <Field>
            <FieldLabel htmlFor={editorId + '-stage'}>内部阶段（可选）</FieldLabel>
            <Input id={editorId + '-stage'} {...form.register('stage')} maxLength={200} disabled={mutation.isPending} />
          </Field>}
          {note ? <p>{labels[note.kind]}</p> : <Field>
            <FieldLabel htmlFor={editorId + '-kind'}>用途</FieldLabel>
            <NativeSelect id={editorId + '-kind'} {...form.register('kind')} disabled={mutation.isPending}>
              {kinds.map(value => <NativeSelectOption key={value} value={value}>{labels[value]}</NativeSelectOption>)}
            </NativeSelect>
          </Field>}
          <Field>
            <FieldLabel htmlFor={editorId + '-content'}>备注正文</FieldLabel>
            <Textarea id={editorId + '-content'} {...form.register('content', {
              onBlur: () => { if (note) void submit(); },
            })} rows={5} maxLength={4000} disabled={!note && mutation.isPending} />
            {duplicate && <FieldDescription>该用途已有备注，请从已有备注进入编辑。</FieldDescription>}
            {note && <FieldDescription>修改后自动保存。清空正文可移除这条备注。</FieldDescription>}
          </Field>
        </FieldGroup>
        <Feedback error={mutation.error} />
        <DialogFooter>
          <Button type="button" variant="outline" onPointerDown={event => event.preventDefault()} onClick={close}
            disabled={mutation.isPending}>{note && !changed ? '关闭' : '取消'}</Button>
          <Button type="submit" disabled={mutation.isPending || unavailable || duplicate || (!changed && !mutation.isError) || (!note && !content)}>
            {mutation.isPending ? '保存中…' : '保存备注'}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
