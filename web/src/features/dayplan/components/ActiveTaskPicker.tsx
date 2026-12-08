import { useId, useImperativeHandle, useLayoutEffect, useRef, useState, type KeyboardEvent, type Ref } from 'react';
import './active-task-picker.css';

type TaskOption = { id: string; name: string; lockMessage?: string };
type PhaseOption = { id: string; name: string; lockMessage?: string; tasks: readonly TaskOption[] };
export type ActiveTaskGoal = { id: string; name: string; lockMessage?: string; phases: readonly PhaseOption[] };

type Props = {
  goals: readonly ActiveTaskGoal[];
  value: string;
  valueLabel?: string;
  onChange: (taskId: string) => void;
  triggerRef?: Ref<HTMLButtonElement>;
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
  invalid?: boolean;
};

type Branch = { goalId?: string; phaseId?: string };

export function ActiveTaskPicker({
  goals, value, valueLabel, onChange, triggerRef, loading, error, onRetry, invalid,
}: Props) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLDivElement>(null);
  const nextFocus = useRef<number | null>(null);
  const [open, setOpen] = useState(false);
  const [branch, setBranch] = useState<Branch>({});
  const [chosenBranch, setChosenBranch] = useState<Branch>({});
  const goal = goals.find(item => item.id === branch.goalId && !item.lockMessage);
  const phase = goal?.phases.find(item => item.id === branch.phaseId && !item.lockMessage);

  useImperativeHandle(triggerRef, () => trigger.current!, []);

  const hasTask = (item: PhaseOption) => item.tasks.some(task => task.id === value);
  const chosenGoal = value && goals.find(item => item.id === chosenBranch.goalId && item.phases.some(hasTask));
  const selectedGoal = chosenGoal || (value ? goals.find(item => item.phases.some(hasTask)) : undefined);
  const selectedPhase = selectedGoal?.phases.find(item => item.id === chosenBranch.phaseId && hasTask(item))
    ?? selectedGoal?.phases.find(hasTask);
  const selectedTask = selectedPhase?.tasks.find(task => task.id === value);

  function close(restoreFocus: boolean) {
    nextFocus.current = null;
    setOpen(false);
    if (restoreFocus) trigger.current?.focus();
  }

  function toggle() {
    if (open) {
      close(false);
      return;
    }
    setBranch({});
    nextFocus.current = 0;
    setOpen(true);
  }

  function openChild(nextBranch: Branch, depth: number) {
    nextFocus.current = depth;
    setBranch(nextBranch);
  }

  function selectTask(taskId: string) {
    setChosenBranch(branch);
    onChange(taskId);
    close(true);
  }

  function onMenuKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'ArrowRight') return;
    const button = event.target instanceof HTMLButtonElement ? event.target : null;
    if (!button) return;
    if (event.key === 'ArrowRight') {
      if (button.hasAttribute('aria-expanded')) {
        event.preventDefault();
        button.click();
      }
      return;
    }
    const siblings = [...(button.closest('section')?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])];
    const step = event.key === 'ArrowDown' ? 1 : -1;
    siblings[(siblings.indexOf(button) + step + siblings.length) % siblings.length]?.focus();
    event.preventDefault();
  }

  useLayoutEffect(() => {
    if (!open) return;
    const menu = popup.current!;
    menu.showPopover();
    return () => menu.hidePopover();
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    const menu = popup.current!;
    function position() {
      const anchor = trigger.current!.getBoundingClientRect();
      const left = Math.max(8, Math.min(anchor.left, window.innerWidth - menu.offsetWidth - 8));
      menu.style.left = left + 'px';
      const menus = [...menu.children] as HTMLElement[];
      for (let index = 1; index < menus.length; index++) {
        const parentRow = menus[index - 1].querySelector<HTMLButtonElement>('[aria-expanded="true"]');
        if (parentRow) {
          if (index === 1) menus[index].toggleAttribute('data-goal-truncated', parentRow.scrollWidth > parentRow.clientWidth);
          const offset = parentRow.getBoundingClientRect().top - menu.getBoundingClientRect().top + menu.scrollTop;
          menus[index].style.marginTop = Math.max(0, offset) + 'px';
        }
      }
      const height = Math.min(menu.scrollHeight + 8, window.innerHeight - 16);
      menu.style.top = Math.max(8, Math.min(anchor.bottom + 4, window.innerHeight - height)) + 'px';
    }

    position();
    if (nextFocus.current !== null) {
      const level = menu.children[nextFocus.current];
      const first = level?.querySelector<HTMLButtonElement>('button:not(:disabled)');
      if (first) {
        first.focus({ preventScroll: true });
        menu.scrollLeft = menu.scrollWidth;
      } else {
        menu.focus({ preventScroll: true });
      }
      nextFocus.current = null;
    }

    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    return () => {
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
    };
  }, [open, branch, goals, loading, error]);

  useLayoutEffect(() => {
    if (!open) return;
    const menu = popup.current!;
    function dismiss(event: PointerEvent | FocusEvent) {
      if (event.target instanceof Node && !picker.current?.contains(event.target)) setOpen(false);
    }
    function returnToParent(event: globalThis.KeyboardEvent) {
      if (event.defaultPrevented || (event.key !== 'Escape' && event.key !== 'ArrowLeft')) return;
      if (!(event.target instanceof Element) || !picker.current?.contains(event.target)) return;
      const level = event.target.closest('section')?.dataset.pickerLevel;
      if (!level && event.key !== 'Escape') return;
      if (level === 'task' || level === 'phase') {
        const parentRow = level === 'task'
          ? menu.children[1].querySelector<HTMLButtonElement>('[aria-expanded="true"]')
          : menu.children[0].querySelector<HTMLButtonElement>('[aria-expanded="true"]');
        parentRow?.focus();
        setBranch(level === 'task' ? { goalId: goal?.id } : {});
      } else if (event.key === 'Escape') {
        trigger.current?.focus();
        setOpen(false);
      } else {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
    }

    window.addEventListener('keydown', returnToParent, true);
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    return () => {
      window.removeEventListener('keydown', returnToParent, true);
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
    };
  }, [open, goal]);

  return <div ref={picker} className="active-task-picker">
    <label id={id + '-label'} htmlFor={id}>任务</label>
    <button id={id} ref={trigger} type="button" className="active-task-trigger"
      aria-labelledby={id + '-label ' + id} aria-controls={id + '-options'}
      aria-expanded={open} aria-invalid={invalid || undefined} onClick={toggle}>
      {selectedTask?.name ?? valueLabel ?? (loading ? '正在读取任务…' : '请选择任务')}
    </button>
    {selectedTask && selectedGoal && selectedPhase && <div className="active-task-path">{selectedGoal.name} › {selectedPhase.name}</div>}
    <div id={id + '-options'} ref={popup} popover="manual" tabIndex={-1}
      className="active-task-popup" role="group" aria-label="选择任务" onKeyDown={onMenuKey}>
      {open && <>
        <section className="active-task-menu" aria-label="目标" data-picker-level="goal">
          <div className="active-task-menu-title">目标</div>
          {goals.map(item => item.lockMessage
            ? <div key={item.id} className="active-task-locked-goal">
              <button type="button" disabled>{item.name}<small>{item.lockMessage}</small></button>
              {item.phases.map(phase => <LockedPhase key={phase.id} phase={phase} />)}
            </div>
            : <button key={item.id} type="button" title={item.name} aria-expanded={item === goal}
              onClick={() => openChild({ goalId: item.id }, 1)}>{item.name}</button>)}
          {error && <p role="alert">无法读取任务</p>}
          {error && onRetry && <button type="button" onClick={onRetry}>重新读取任务</button>}
          {!error && loading && <p role="status">正在读取任务…</p>}
          {!error && !loading && !goals.length && <p role="status">没有可选任务</p>}
        </section>
        {goal && <section key={goal.id} className="active-task-menu" aria-label="阶段" data-picker-level="phase">
          <div className="active-task-menu-title">阶段</div>
          <div className="active-task-parent-name">{goal.name}</div>
          {goal.phases.map(item => item.lockMessage
            ? <LockedPhase key={item.id} phase={item} />
            : <button key={item.id} type="button" aria-expanded={item === phase}
              onClick={() => openChild({ goalId: goal.id, phaseId: item.id }, 2)}>{item.name}</button>)}
        </section>}
        {phase && <section key={phase.id} className="active-task-menu" aria-label="任务" data-picker-level="task">
          <div className="active-task-menu-title">任务</div>
          {phase.tasks.map(task => <button key={task.id} type="button" aria-current={task.id === value || undefined}
            disabled={Boolean(task.lockMessage)} onClick={() => selectTask(task.id)}>
            {task.name}{task.id === value && <span aria-hidden="true"> ✓</span>}
            {task.lockMessage && <small>{task.lockMessage}</small>}
          </button>)}
        </section>}
      </>}
    </div>
  </div>;
}


function LockedPhase({ phase }: { phase: PhaseOption }) {
  return <div className="active-task-locked-phase">
    <button type="button" disabled>{phase.name}{phase.lockMessage && <small>{phase.lockMessage}</small>}</button>
    {phase.tasks.map(task => <button key={task.id} type="button" disabled>
      {task.name}{task.lockMessage && <small>{task.lockMessage}</small>}
    </button>)}
  </div>;
}
