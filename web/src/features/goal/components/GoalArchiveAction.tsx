import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { DesignToast } from '../../../components/common/DesignFeedback';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { archivePending, archiveVerb, type ArchiveEntry, type GoalArchive } from '../api/archive';
import type { GoalHeader } from '../types/goal';

type ArchiveFocus = {
  id: string;
  entry: ArchiveEntry;
  root: HTMLElement;
  anchor: HTMLElement;
  trigger: Element | null;
  location: string;
  fallback: () => void;
};

function useArchiveFocus(entries: GoalArchive['entries']) {
  const pending = useRef<ArchiveFocus>(null);
  const [settled, setSettled] = useState<ArchiveFocus | null>(null);

  useLayoutEffect(() => {
    if (!settled || pending.current !== settled) return;
    const { root, anchor, trigger, location, id, entry, fallback } = settled;
    const stage = entries[id]?.stage;
    // 等读回完成且反馈提交到页面，再决定回到重试按钮还是列表项。
    if (entries[id] === entry || stage === 'sending' || stage === 'verifying' || stage === 'refreshing') return;
    pending.current = null;
    requestAnimationFrame(() => {
      if (!root.isConnected || window.location.href !== location) return;
      // 用户在请求期间离开时保留新焦点。
      const active = document.activeElement;
      if (active !== anchor && (active !== document.body || trigger?.isConnected)) return;
      const recovery = document.getElementById('goal-archive-recovery-' + id)?.querySelector<HTMLButtonElement>('button:not([disabled])');
      if (recovery) recovery.focus({ preventScroll: true });
      else fallback();
    });
  }, [entries, settled]);

  return async (root: HTMLElement | null, entry: ArchiveEntry, act: () => Promise<unknown> | void, fallback: () => void) => {
    const id = entry.write.goal.goalId;
    const trigger = document.activeElement;
    const anchor = root?.querySelector<HTMLElement>('#goal-archive-entry-' + id) ?? root;
    if (root && anchor?.contains(trigger)) {
      const focus = { id, entry, root, anchor, trigger, location: window.location.href, fallback };
      pending.current = focus;
      anchor.focus({ preventScroll: true });
      await act();
      if (pending.current === focus) setSettled(focus);
    } else {
      await act();
    }
  };
}

export function GoalArchiveAction({ archive, goal, fallbackFocus }: {
  archive: GoalArchive;
  goal: GoalHeader;
  fallbackFocus: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const activate = useArchiveFocus(archive.entries);
  const entry = archive.entries[goal.goalId];
  const action = goal.archivedAt === null ? 'ARCHIVE' : 'UNARCHIVE';
  const disabled = !archive.ready || Boolean(archivePending(entry));
  return <>
    {goal.allowedActions.includes(action) &&
      <Button id="goal-archive-action" type="button" size="sm" variant="outline" aria-disabled={disabled}
        onClick={() => { if (!disabled) archive.start(goal, action); }}>
        {archiveVerb[action]}
      </Button>}
    <div ref={root} className="goal-archive-recovery" tabIndex={-1} role="group" aria-label="核实归档">
      {entry && <GoalArchiveRecovery archive={archive} entry={entry}
        activate={act => void activate(root.current, entry, act, fallbackFocus)} />}
    </div>
  </>;
}

function GoalArchiveRecovery({ archive, entry, activate }: {
  archive: GoalArchive;
  entry: ArchiveEntry;
  activate: (act: () => Promise<unknown> | void) => void;
}) {
  const { stage, write } = entry;
  if (stage === 'undo' || stage === 'notice') return null;
  return <div id={'goal-archive-recovery-' + write.goal.goalId} className="goal-archive-recovery">
    {stage === 'sending' ? <Feedback>正在{write.undo ? '撤销' : archiveVerb[write.action]}…</Feedback>
      : stage === 'conflict' || stage === 'refreshing' ? <>
        <Feedback error={entry.error}>{write.undo && <p>撤销已失效，正在核对较新版本。</p>}</Feedback>
        <Feedback error={entry.readError}
          retry={stage === 'conflict' && archive.ready ? () => activate(() => archive.reconcile(entry)) : undefined} />
      </> : <>
        <Feedback error={entry.error} retry={stage === 'verify' && archive.ready ? () => activate(() => archive.verify(entry)) : undefined}>
          {stage === 'retry' && <p>尚未找到此请求的回执，可按原请求重试。</p>}
        </Feedback>
        <Feedback error={entry.readError} />
        {stage === 'verifying' && <p role="status">正在核对归档结果…</p>}
        {stage === 'retry' && <Button type="button" size="sm" variant="outline" disabled={!archive.ready}
          onClick={() => activate(() => archive.execute(entry))}>按原请求重试</Button>}
      </>}
  </div>;
}

export function GoalArchiveFeedback({ archive, goalId, prepareFocus, children }: {
  archive: GoalArchive;
  goalId?: string;
  prepareFocus: (id: string) => () => void;
  children?: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const restoreFocus = useArchiveFocus(archive.entries);
  const entries = goalId ? [archive.entries[goalId]].filter(entry => entry !== undefined) : Object.values(archive.entries);
  return <div className="goal-archive-feedback" ref={root}>
    {entries.map(entry => {
      const { goal } = entry.write;
      const activate = (act: () => Promise<unknown> | void) =>
        void restoreFocus(root.current, entry, act, prepareFocus(goal.goalId));
      return <section key={goal.goalId} id={'goal-archive-entry-' + goal.goalId} className="goal-archive-feedback-item"
        tabIndex={-1} aria-label={'归档操作 · ' + goal.name}>
        {entry.stage === 'undo' || entry.stage === 'notice' ?
          <DesignToast toast={{ ...entry.notice, action: entry.stage === 'undo' && archive.ready
            ? { label: '撤销', run: () => activate(() => archive.execute(entry)) } : undefined }}
            dismiss={() => activate(() => archive.dismiss(entry))} />
          : !goalId && <GoalArchiveRecovery archive={archive} entry={entry} activate={activate} />}
      </section>;
    })}
    {children}
  </div>;
}
