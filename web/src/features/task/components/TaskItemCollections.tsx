import { Link } from '@tanstack/react-router';
import { useId, useState } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Field, FieldLabel } from '../../../components/ui/field';
import { NativeSelect, NativeSelectOption } from '../../../components/ui/native-select';
import {
  useItemCollection, useItemCollections, useItemProcessing,
} from '../api/item-collections';
import { ItemCollectionDialog, type CollectionAction } from './ItemCollectionDialog';

export function TaskItemCollections({ taskId }: { taskId: string }) {
  const headingId = useId();
  const selectId = useId();
  const linked = useItemCollections(taskId);
  const [selectedId, setSelectedId] = useState<string>();
  const [historyItemId, setHistoryItemId] = useState<string>();
  const [action, setAction] = useState<CollectionAction>();
  const linkedItems = linked.data?.items ?? [];
  const active = linkedItems.find(item => item.collectionId === selectedId) ?? linkedItems[0];
  const collection = useItemCollection(active?.collectionId);

  return <section className="panel task-detail-section" aria-labelledby={headingId}>
    <div className="task-section-heading flex-wrap gap-2">
      <h2 id={headingId}>条目集合</h2>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => setAction({ type: 'link' })}>关联已有集合</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setAction({ type: 'create' })}>新建集合</Button>
      </div>
    </div>
    {linked.error && <Feedback error={linked.error} retry={() => void linked.refetch()} />}
    {linked.isPending && <p className="muted" role="status">正在读取条目集合…</p>}
    {linked.data && !active && <p className="muted">尚未关联条目集合</p>}
    {active && <div className="flex min-w-0 flex-col gap-3">
      <div className="flex min-w-0 flex-wrap items-end justify-between gap-2">
        {linkedItems.length > 1
          ? <Field className="w-auto min-w-0 max-w-full">
            <FieldLabel htmlFor={selectId}>当前集合</FieldLabel>
            <NativeSelect className="max-w-full" id={selectId} value={active.collectionId}
              onChange={event => { setSelectedId(event.target.value); setHistoryItemId(undefined); }}>
              {linkedItems.map(item => <NativeSelectOption key={item.collectionId} value={item.collectionId}>
                {item.name}
              </NativeSelectOption>)}
            </NativeSelect>
          </Field>
          : <h3 className="min-w-0 [overflow-wrap:anywhere]">{active.name}</h3>}
        <Button type="button" variant="outline" size="sm"
          onClick={() => setAction({ type: 'add', collectionId: active.collectionId })}>新增条目</Button>
      </div>
      {collection.error && <Feedback error={collection.error} retry={() => void collection.refetch()} />}
      {collection.isPending && <p className="muted" role="status">正在读取共享条目…</p>}
      {collection.data?.items.length === 0 && <p className="muted">集合暂无条目</p>}
      <ul className="divide-y divide-border">
        {collection.data?.items.map(item => <li key={item.itemId} className="flex min-w-0 flex-col gap-2 py-3">
          <h4 className="font-medium [overflow-wrap:anywhere]">{item.title}</h4>
          {item.content && <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{item.content}</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" aria-label={'编辑 ' + item.title}
              onClick={() => setAction({ type: 'edit', collectionId: active.collectionId, item })}>编辑</Button>
            <Button type="button" variant="outline" size="sm" aria-label={item.title + '的处理记录'}
              aria-expanded={historyItemId === item.itemId}
              onClick={() => setHistoryItemId(current => current === item.itemId ? undefined : item.itemId)}>处理记录</Button>
          </div>
          {historyItemId === item.itemId && <ProcessingHistory collectionId={active.collectionId}
            itemId={item.itemId} title={item.title} taskId={taskId}
            onRecord={() => setAction({ type: 'record', collectionId: active.collectionId, item })} />}
        </li>)}
      </ul>
    </div>}
    {action && <ItemCollectionDialog action={action} taskId={taskId} linkedIds={linkedItems.map(item => item.collectionId)}
      close={() => setAction(undefined)} onSaved={id => { if (id) setSelectedId(id); }} />}
  </section>;
}

function ProcessingHistory({ collectionId, itemId, title, taskId, onRecord }: {
  collectionId: string; itemId: string; title: string; taskId: string; onRecord: () => void;
}) {
  const { history, count } = useItemProcessing(collectionId, itemId, taskId);
  const records = history.data?.pages.flatMap(page => page.items);
  return <section aria-label={title + '的处理记录'} className="flex min-w-0 flex-col gap-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
      {count.data !== undefined && <span className="muted">本任务处理 {count.data} 次</span>}
      <Button type="button" variant="outline" size="sm" onClick={onRecord}>记录本次处理</Button>
    </div>
    {count.error && <Feedback error={count.error} retry={() => void count.refetch()} />}
    {history.error && <Feedback error={history.error} retry={() => void history.refetch()} />}
    {history.isPending && <p className="muted" role="status">正在读取处理记录…</p>}
    {records?.length === 0 && <p className="muted">暂无处理记录</p>}
    {records?.length ? <ul className="flex flex-col gap-2">
      {records.map(record => <li key={record.recordId}>
        <p className="font-medium [overflow-wrap:anywhere]">
          <Link to="/tasks/$taskId" params={{ taskId: record.taskId }}
            className="text-primary no-underline hover:text-primary/80">{record.taskName}</Link>
          {' · '}{record.businessDate}
        </p>
        <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">任务 ID {record.taskId}</p>
        {record.result && <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{record.result}</p>}
      </li>)}
    </ul> : null}
    {history.hasNextPage && <Button type="button" variant="outline" size="sm" className="self-start"
      disabled={history.isFetchingNextPage} onClick={() => void history.fetchNextPage()}>加载更早记录</Button>}
  </section>;
}
