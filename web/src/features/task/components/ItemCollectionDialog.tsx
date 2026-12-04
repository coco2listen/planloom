import { useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState, type SubmitEvent } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../components/ui/dialog';
import { Field, FieldGroup, FieldLabel } from '../../../components/ui/field';
import { Input } from '../../../components/ui/input';
import { NativeSelect, NativeSelectOption } from '../../../components/ui/native-select';
import { Textarea } from '../../../components/ui/textarea';
import { useOnServiceRecovery } from '../../../app/service-health';
import { checkEditorPlanningSpace, useEditorPlanningSpace } from '../../../lib/editorDraft';
import { readEntityHistory } from '../../audit/api/history';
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
  const space = useEditorPlanningSpace();
  const originalSpace = useRef<string>(undefined);
  const [baseline, setBaseline] = useState(action.type === 'edit' ? action.item : undefined);
  const latestItem = useRef<EditingItem>(undefined);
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
    if (inFlight.current || !space || !valid || unknown) return;
    inFlight.current = true;
    setBusy(true);
    setError(undefined);
    setObserved(undefined);
    setReadError(undefined);
    let verify = false;
    try {
      await checkEditorPlanningSpace(space);
      originalSpace.current = space;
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
      verify = isUncertainWrite(failure);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
    if (verify) void check();
  }

  async function check() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setReadError(undefined);
    try {
      const space = originalSpace.current;
      if (!space) throw new Error('无法核实原规划空间。');
      await checkEditorPlanningSpace(space);
      let fact;
      switch (action.type) {
        case 'create': {
          const { items } = await listCollections(taskId);
          const matches = items.filter(item => item.name === label.trim());
          await Promise.all(matches.slice(0, 5).map(item => readEntityHistory('ITEM_COLLECTION', item.collectionId)));
          fact = `当前任务已关联 ${matches.length} 个同名集合。`;
          break;
        }
        case 'link': {
          const { items } = await listCollections(taskId);
          const linked = items.some(item => item.collectionId === selected);
          await readEntityHistory('ITEM_COLLECTION', selected);
          fact = linked ? '当前任务已有这条关联。' : '当前任务尚未读到这条关联。';
          break;
        }
        case 'add': {
          const { items } = await getCollection(action.collectionId);
          const matches = items.filter(item => item.title === label.trim() && item.content === (content || null));
          await Promise.all(matches.slice(0, 5).map(item => readEntityHistory('COLLECTION_ITEM', item.itemId)));
          fact = `当前集合有 ${matches.length} 个内容相同的条目。`;
          break;
        }
        case 'edit': {
          const { items } = await getCollection(action.collectionId);
          const current = items.find(item => item.itemId === action.item.itemId);
          latestItem.current = current;
          if (current) await readEntityHistory('COLLECTION_ITEM', current.itemId);
          const matches = current && (edited?.title === undefined || edited.title === current.title)
            && (edited?.content === undefined || edited.content === current.content);
          fact = !current ? '当前集合未读到此条目。'
            : matches ? '当前共享内容与所改字段一致。' : `当前版本 ${current.version} · ${current.title} · ${current.content ?? '无正文'}`;
          break;
        }
        case 'record': {
          let before: string | undefined;
          let matches = 0;
          do {
            const page = await listProcessing(action.collectionId, action.item.itemId, { taskId, before });
            matches += page.items.filter(item => item.businessDate === date && item.result === (content || null)).length;
            before = page.nextCursor ?? undefined;
          } while (before);
          void client.invalidateQueries({ queryKey: processingKey(action.collectionId, action.item.itemId) });
          fact = `本任务在该日期有 ${matches} 次结果相同的处理记录。`;
          break;
        }
      }
      await checkEditorPlanningSpace(space);
      setObserved(fact);
    } catch (failure) {
      setReadError(failure);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  useOnServiceRecovery(() => { if (unknown && !observed) void check(); });

  function continueEditing() {
    if (action.type === 'edit' && latestItem.current) {
      const current = latestItem.current;
      setBaseline(current);
      if (edited?.title === undefined) setLabel(current.title);
      if (edited?.content === undefined) setContent(current.content ?? '');
    }
    setError(undefined);
    setReadError(undefined);
    setObserved(undefined);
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
          {unknown && observed && (action.type !== 'edit' || latestItem.current) &&
            <Button type="button" variant="outline" disabled={busy} onClick={continueEditing}>继续编辑</Button>}
          <Button type="submit" disabled={busy || !valid || unknown}>保存</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
