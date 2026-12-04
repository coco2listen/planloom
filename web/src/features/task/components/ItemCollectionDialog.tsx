import { useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState, type SubmitEvent } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../components/ui/dialog';
import { Field, FieldGroup, FieldLabel } from '../../../components/ui/field';
import { Input } from '../../../components/ui/input';
import { NativeSelect, NativeSelectOption } from '../../../components/ui/native-select';
import { Textarea } from '../../../components/ui/textarea';
import { isUncertainWrite } from '../../../lib/useWriteReadBack';
import { useCurrentBusinessDate } from '../../settings/api/app-shell';
import {
  collectionKey, createCollection, getCollection, itemCollectionsKey, linkCollection,
  listCollections, listProcessing, processingKey, recordItemProcessing, saveCollectionItem, useItemCollections,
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
  const [readError, setReadError] = useState<unknown>();
  const [observed, setObserved] = useState<string>();
  const unknown = isUncertainWrite(error);
  const edited = action.type === 'edit' ? {
    ...(label !== action.item.title && { title: label }),
    ...(content !== (action.item.content ?? '') && { content: content || null }),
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
    if (inFlight.current || !valid || (unknown && !observed)) return;
    inFlight.current = true;
    setBusy(true);
    setError(undefined);
    setObserved(undefined);
    setReadError(undefined);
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

  async function check() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setReadError(undefined);
    try {
      switch (action.type) {
        case 'create': {
          const { items } = await listCollections(taskId);
          const matches = items.filter(item => item.name === label).length;
          setObserved(`当前任务已关联 ${matches} 个同名集合。`);
          break;
        }
        case 'link': {
          const { items } = await listCollections(taskId);
          if (items.some(item => item.collectionId === selected)) finish(selected);
          else setObserved('当前任务尚未读到这条关联。');
          break;
        }
        case 'add': {
          const { items } = await getCollection(action.collectionId);
          const matches = items.filter(item => item.title === label && item.content === (content || null)).length;
          setObserved(`当前集合有 ${matches} 个内容相同的条目。`);
          break;
        }
        case 'edit': {
          const { items } = await getCollection(action.collectionId);
          const current = items.find(item => item.itemId === action.item.itemId);
          if (current && (edited?.title === undefined || edited.title === current.title)
            && (edited?.content === undefined || edited.content === current.content)) {
            finish();
          } else {
            setObserved(current ? '当前共享内容与这次修改不同。' : '当前集合未读到此条目。');
          }
          break;
        }
        case 'record': {
          const current = await listProcessing(action.collectionId, action.item.itemId, { taskId });
          void client.invalidateQueries({ queryKey: processingKey(action.collectionId, action.item.itemId) });
          setObserved(`本任务现有 ${current.total} 次处理记录。关闭表单可查看完整记录。`);
          break;
        }
      }
    } catch (failure) {
      setReadError(failure);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const title = titles[action.type];
  const fieldsDisabled = busy || unknown;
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
        <Feedback error={readError} />
        {observed && <Feedback>{observed} 原请求仍待核实。再次提交可能重复写入或覆盖当前内容。</Feedback>}
        <DialogFooter className="m-0 border-0 bg-transparent p-0">
          {unknown && <Button type="button" variant="outline" disabled={busy} onClick={() => void check()}>读取当前结果</Button>}
          <Button type="button" variant="outline" disabled={busy} onClick={close}>取消</Button>
          <Button type="submit" disabled={busy || !valid || (unknown && !observed)}>
            {unknown ? '确认再次提交' : '保存'}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
