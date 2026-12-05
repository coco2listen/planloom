import { useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState, type SubmitEvent } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../components/ui/dialog';
import { Field, FieldGroup, FieldLabel } from '../../../components/ui/field';
import { Input } from '../../../components/ui/input';
import { NativeSelect, NativeSelectOption } from '../../../components/ui/native-select';
import { Textarea } from '../../../components/ui/textarea';
import { useCurrentBusinessDate } from '../../settings/api/app-shell';
import {
  collectionKey, createCollection, itemCollectionsKey, linkCollection,
  processingKey, recordItemProcessing, saveCollectionItem, useItemCollections,
} from '../api/item-collections';

type EditingItem = { itemId: string; title: string; content: string | null };

export type CollectionAction =
  | { type: 'create' }
  | { type: 'link' }
  | { type: 'add'; collectionId: string }
  | { type: 'edit'; collectionId: string; item: EditingItem }
  | { type: 'record'; collectionId: string; item: EditingItem };

const titles = {
  create: '新建集合', link: '关联已有集合', add: '新增条目', edit: '编辑共享条目', record: '记录本次处理',
};

export function ItemCollectionDialog({ action, taskId, linkedIds, close, onSaved }: {
  action: CollectionAction; taskId: string; linkedIds: string[]; close: () => void; onSaved: (collectionId?: string) => void;
}) {
  const client = useQueryClient();
  const baseline = action.type === 'edit' ? action.item : undefined;
  const today = useCurrentBusinessDate();
  const choices = useItemCollections(undefined, action.type === 'link');
  const available = choices.data?.items.filter(item => !linkedIds.includes(item.collectionId));
  const fieldId = useId();
  const inFlight = useRef(false);
  const [label, setLabel] = useState(action.type === 'edit' ? action.item.title : '');
  const [content, setContent] = useState(action.type === 'edit' ? action.item.content ?? '' : '');
  const [date, setDate] = useState(today ?? '');
  const [selected, setSelected] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const edited = action.type === 'edit' ? {
    ...(label !== baseline?.title && { title: label }),
    ...(content !== (baseline?.content ?? '') && { content: content || null }),
  } : undefined;
  const valid = action.type === 'record' ? date : action.type === 'link' ? selected
    : label.trim() && (edited === undefined || Object.keys(edited).length > 0);

  function finish(collectionId?: string) {
    if (action.type === 'record') {
      void client.invalidateQueries({ queryKey: processingKey(action.collectionId, action.item.itemId) });
      void client.invalidateQueries({ queryKey: ['tasks', 'detail', taskId] });
    } else if (action.type === 'add' || action.type === 'edit') {
      void client.invalidateQueries({ queryKey: collectionKey(action.collectionId) });
    } else {
      void client.invalidateQueries({ queryKey: itemCollectionsKey });
    }
    onSaved(collectionId);
    close();
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || !valid) return;
    inFlight.current = true;
    setBusy(true);
    setError(undefined);
    try {
      switch (action.type) {
        case 'create':
          finish((await createCollection(taskId, label)).collectionId);
          break;
        case 'link':
          await linkCollection(taskId, selected);
          finish(selected);
          break;
        case 'add':
          await saveCollectionItem(action.collectionId, { title: label, content: content || null });
          finish();
          break;
        case 'edit':
          await saveCollectionItem(action.collectionId, edited ?? {}, action.item.itemId);
          finish();
          break;
        case 'record':
          await recordItemProcessing(action.collectionId, action.item.itemId, taskId, date, content || null);
          finish();
          break;
      }
    } catch (failure) {
      setError(failure);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const title = titles[action.type];
  const fieldsDisabled = busy;
  return <Dialog open onOpenChange={open => { if (!open && !inFlight.current) close(); }}>
    <DialogContent className="max-w-md">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription className={action.type === 'edit' || action.type === 'record' ? undefined : 'sr-only'}>
          {action.type === 'edit' ? '共享内容的修改会显示在所有关联任务。'
            : action.type === 'record' ? '为「' + action.item.title + '」记录在当前任务中实际发生的处理。' : title}
        </DialogDescription>
      </DialogHeader>
      <form className="flex flex-col gap-4" onSubmit={event => void submit(event)}>
        <FieldGroup className="gap-3">
          {action.type === 'link'
            ? <Field>
              <FieldLabel htmlFor={fieldId}>已有集合</FieldLabel>
              <NativeSelect id={fieldId} className="w-full" value={selected} onChange={event => setSelected(event.target.value)}
                disabled={fieldsDisabled || !available?.length} required>
                <NativeSelectOption value="">{choices.isPending ? '正在读取…' : '选择集合'}</NativeSelectOption>
                {available?.map(item => <NativeSelectOption key={item.collectionId} value={item.collectionId}>
                  {item.name}
                </NativeSelectOption>)}
              </NativeSelect>
              {choices.error && <Feedback error={choices.error} retry={() => void choices.refetch()} />}
              {available?.length === 0 && <p className="muted">没有可关联的其他集合。</p>}
            </Field>
            : <Field>
              <FieldLabel htmlFor={fieldId}>{action.type === 'record' ? '处理日期'
                : action.type === 'create' ? '集合名称' : '条目名称'}</FieldLabel>
              {action.type === 'record'
                ? <Input type="date" id={fieldId} required max={today} value={date} disabled={fieldsDisabled}
                  onChange={event => setDate(event.target.value)} />
                : <Input id={fieldId} required maxLength={200} value={label} disabled={fieldsDisabled}
                  onChange={event => setLabel(event.target.value)} />}
            </Field>}
          {(action.type === 'add' || action.type === 'edit' || action.type === 'record') &&
            <Field>
              <FieldLabel htmlFor={fieldId + '-content'}>{action.type === 'record' ? '处理结果' : '条目内容'}</FieldLabel>
              <Textarea id={fieldId + '-content'} maxLength={4000} value={content} disabled={fieldsDisabled}
                onChange={event => setContent(event.target.value)} />
            </Field>}
        </FieldGroup>
        <Feedback error={error} />
        <DialogFooter className="m-0 border-0 bg-transparent p-0">
          <Button type="button" variant="outline" disabled={busy} onClick={close}>取消</Button>
          <Button type="submit" disabled={busy || !valid}>保存</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
