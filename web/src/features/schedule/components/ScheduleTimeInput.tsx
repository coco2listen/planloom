import { animate, cubicBezier, useMotionValue } from 'motion/react';
import { Popover as PopoverPrimitive } from 'radix-ui';
import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState,
  type ChangeEvent, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { Input } from '../../../components/ui/input';
import { Popover, PopoverAnchor } from '../../../components/ui/popover';
import './ScheduleTimeInput.css';

const hour = { name: '小时', start: 0, max: 23 };
const minute = { name: '分钟', start: 3, max: 59 };
const format = (value: number) => String(value).padStart(2, '0');
const clamp = (value: number, max: number) => Math.max(0, Math.min(value, max));

const rowHeight = 28;

function TimeWheel({ segment, selected, onSelect, gesture }: {
  segment: typeof hour;
  selected: number;
  onSelect: (value: number) => void;
  gesture: { current: (() => void) | null };
}) {
  const id = useId();
  const center = clamp(selected, segment.max);
  const position = useMotionValue(center);
  const target = useRef(center);
  const list = useRef<HTMLDivElement>(null);
  const wheelOffset = useRef(0);
  const drag = useRef<{ id: number; y: number; position: number; active: boolean }>(null);
  const suppressClick = useRef(false);
  const reducedMotion = useRef(false);

  useLayoutEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePreference = () => {
      reducedMotion.current = preference.matches;
      if (preference.matches && !drag.current) position.jump(target.current);
    };
    const render = (value: number) => list.current?.style.setProperty('--wheel-position', String(value));
    render(position.get());
    const unsubscribe = position.on('change', render);
    updatePreference();
    preference.addEventListener('change', updatePreference);
    return () => {
      preference.removeEventListener('change', updatePreference);
      unsubscribe();
      position.stop();
    };
  }, [position]);

  useLayoutEffect(() => {
    if (center !== target.current) {
      target.current = center;
      position.jump(center);
    }
  }, [center, position]);

  function snap(value: number, velocity = 0) {
    const distance = value - position.get();
    if (reducedMotion.current || !distance) {
      position.jump(value);
      return;
    }
    const duration = 0.22;
    // 让吸附接续释放速度，并限制曲线始终向整档靠近。
    const firstControlY = clamp(velocity * duration / distance / 3, 1);
    animate(position, value, { type: 'tween', duration, ease: cubicBezier(1 / 3, firstControlY, 2 / 3, 1) });
  }

  function select(value: number, velocity?: number) {
    const next = clamp(value, segment.max);
    target.current = next;
    if (velocity === undefined) position.jump(next);
    else snap(next, velocity);
    if (next !== selected) onSelect(next);
  }

  function clearDrag() {
    const previous = drag.current;
    if (!previous) return;
    drag.current = null;
    gesture.current = null;
    const node = list.current;
    if (node?.hasPointerCapture(previous.id)) node.releasePointerCapture(previous.id);
  }

  function cancelDrag() {
    if (!drag.current) return;
    clearDrag();
    snap(target.current);
  }

  const cancelOnBlur = useEffectEvent(cancelDrag);
  useEffect(() => {
    const blur = () => cancelOnBlur();
    window.addEventListener('blur', blur);
    window.addEventListener('resize', blur);
    return () => {
      window.removeEventListener('blur', blur);
      window.removeEventListener('resize', blur);
      if (drag.current) gesture.current = null;
    };
  }, [gesture]);

  const handleWheel = useEffectEvent((event: WheelEvent) => {
    if (event.ctrlKey || event.deltaY === 0 || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    event.preventDefault();
    gesture.current?.();
    const distance = event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? event.deltaY * rowHeight * 5
      : event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * rowHeight : event.deltaY;
    wheelOffset.current += distance;
    const steps = Math.trunc(wheelOffset.current / rowHeight);
    if (steps === 0) return;
    wheelOffset.current %= rowHeight;
    select(target.current + steps);
  });

  useEffect(() => {
    const node = list.current;
    const onWheel = (event: WheelEvent) => handleWheel(event);
    node?.addEventListener('wheel', onWheel, { passive: false });
    return () => node?.removeEventListener('wheel', onWheel);
  }, []);

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    gesture.current?.();
    wheelOffset.current = 0;
    suppressClick.current = false;
    const current = position.get();
    position.jump(current);
    drag.current = { id: event.pointerId, y: event.clientY, position: current, active: false };
    gesture.current = cancelDrag;
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (start?.id !== event.pointerId) return;
    const distance = start.y - event.clientY;
    if (!start.active) {
      if (Math.abs(distance) < 4) return;
      start.active = true;
      suppressClick.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    position.set(clamp(start.position + distance / rowHeight, segment.max));
  }

  function endDrag(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (start?.id !== event.pointerId) return;
    if (event.type !== 'pointerup') {
      cancelDrag();
      return;
    }
    clearDrag();
    if (!start.active) {
      snap(target.current);
      return;
    }
    const velocity = reducedMotion.current ? 0 : position.getVelocity();
    const inertia = Math.max(-5, Math.min(5, velocity * 0.12));
    select(Math.round(position.get() + inertia), velocity);
  }

  function handleKeyDown(event: KeyboardEvent) {
    const keys: Record<string, number> = { Home: 0, End: segment.max, ArrowUp: center - 1, ArrowDown: center + 1 };
    const next = keys[event.key];
    if (next === undefined) return;
    event.preventDefault();
    if (drag.current) clearDrag();
    else gesture.current?.();
    wheelOffset.current = 0;
    select(next);
  }

  return <div className="schedule-time-wheel-column">
    <span aria-hidden="true">{segment.name}</span>
    <div className="schedule-time-wheel-list" role="listbox" aria-label={segment.name} tabIndex={0} ref={list}
      style={{ '--wheel-row-height': `${rowHeight}px` } as CSSProperties}
      aria-activedescendant={selected === center ? `${id}-${selected}` : undefined} onKeyDown={handleKeyDown}
      onMouseDown={event => event.preventDefault()}
      onClick={event => {
        if (!(event.target instanceof Element) || (event.detail && suppressClick.current)) return;
        const target = event.target.closest<HTMLElement>('[data-time-option]');
        if (target) select(Number(target.dataset.timeOption));
      }}
      onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag}
      onLostPointerCapture={event => {
        // 触摸从选项的隐式捕获转交给列表时，选项会先派发丢失捕获事件。
        if (event.target === event.currentTarget) endDrag(event);
      }}
      onPointerCancel={endDrag} onPointerLeave={() => { if (!drag.current?.active) cancelDrag(); }}>
      <div className="schedule-time-wheel-selection" aria-hidden="true" />
      {Array.from({ length: segment.max + 1 }, (_, option) =>
        <div key={option} id={`${id}-${option}`} className="schedule-time-wheel-option" role="option"
          aria-selected={option === selected} data-time-option={option} style={{ '--wheel-option': option } as CSSProperties}>
          {format(option)}
        </div>)}
    </div>
  </div>;
}

export function ScheduleTimeInput({ label, focusKey, value, onChange, overlayContainer }: {
  label: string;
  focusKey: string;
  value: string;
  onChange: (value: string) => void;
  overlayContainer?: HTMLElement | null;
}) {
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  const firstDigit = useRef<{ segment: typeof hour; value: string }>(null);
  const restoreCaret = useRef<number>(null);
  const gesture = useRef<(() => void) | null>(null);
  const [open, setOpen] = useState(false);
  const [hours, minutes = ''] = value.split(':');

  useLayoutEffect(() => {
    if (restoreCaret.current === null) return;
    field.current?.setSelectionRange(restoreCaret.current, restoreCaret.current);
    restoreCaret.current = null;
  });

  function updateSegment(segment: typeof hour, next: string) {
    const updated = segment === hour ? `${next}:${minutes}` : `${hours}:${next}`;
    const caret = segment.start + 2;
    if (updated === value) field.current?.setSelectionRange(caret, caret);
    else {
      restoreCaret.current = caret;
      onChange(updated);
    }
  }

  function writeDigit(segment: typeof hour, digit: string) {
    const first = firstDigit.current;
    const secondDigit = first?.segment === segment;
    updateSegment(segment, secondDigit ? first.value + digit : `0${digit}`);
    firstDigit.current = secondDigit ? null : { segment, value: digit };
  }

  function changeText(event: ChangeEvent<HTMLInputElement>) {
    gesture.current?.();
    const { value: text, selectionStart } = event.currentTarget;
    const inserted = (event.nativeEvent as InputEvent).data;
    if (inserted && /^\d$/.test(inserted)) {
      writeDigit((selectionStart ?? 1) <= 3 ? hour : minute, inserted);
    } else if (/^\d{2}:?\d{2}$/.test(text)) {
      firstDigit.current = null;
      const digits = text.replace(':', '');
      onChange(`${digits.slice(0, 2)}:${digits.slice(2)}`);
    } else if (/^\d{0,2}(?::\d{0,2})?$/.test(text)) {
      firstDigit.current = null;
      onChange(text);
    }
    setOpen(true);
  }

  function changeWheel(segment: typeof hour, next: number) {
    firstDigit.current = null;
    updateSegment(segment, format(next));
  }

  function closeWheel() {
    gesture.current?.();
    firstDigit.current = null;
    field.current?.focus();
    setOpen(false);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const { currentTarget, key } = event;
    const segment = (currentTarget.selectionStart ?? 0) <= hour.start + 2 ? hour : minute;
    if (key === 'Enter' && open) {
      event.preventDefault();
      closeWheel();
      return;
    }
    if (/^(Arrow(Left|Right|Up|Down)|Backspace|Delete|\d)$/.test(key)) gesture.current?.();
    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      if (event.shiftKey) return;
      event.preventDefault();
      firstDigit.current = null;
      const next = key === 'ArrowLeft' ? hour : minute;
      currentTarget.setSelectionRange(next.start + 2, next.start + 2);
    } else if (key === 'ArrowUp' || key === 'ArrowDown') {
      event.preventDefault();
      const current = Number(segment === hour ? hours : minutes);
      changeWheel(segment, clamp(current + (key === 'ArrowUp' ? 1 : -1), segment.max));
    } else if (/^\d$/.test(key)) {
      event.preventDefault();
      writeDigit(segment, key);
    } else if (key === 'Backspace' || key === 'Delete') {
      event.preventDefault();
      changeWheel(segment, 0);
    } else return;
    setOpen(true);
  }

  return <Popover open={open} onOpenChange={next => {
    if (!next) {
      gesture.current?.();
      firstDigit.current = null;
    }
    setOpen(next);
  }}>
    <PopoverAnchor asChild>
      <Input ref={field} type="text" inputMode="numeric" autoComplete="off" className="schedule-time-input"
        aria-label={label} data-editor-focus={focusKey} aria-haspopup="dialog" aria-controls={open ? id : undefined}
        value={value} onChange={changeText} onKeyDown={handleKeyDown} onFocus={() => setOpen(true)}
        onClick={event => {
          firstDigit.current = null;
          const input = event.currentTarget;
          input.setSelectionRange(input.selectionStart, input.selectionStart);
          setOpen(true);
        }} />
    </PopoverAnchor>
    <PopoverPrimitive.Portal container={overlayContainer}>
      <PopoverPrimitive.Content id={id} data-slot="popover-content" className="panel z-50 outline-none ui-theme schedule-time-wheel"
        aria-label={`${label}滚轮`} data-editor-focus={focusKey} side="bottom" align="start" sideOffset={6} collisionPadding={8}
        onOpenAutoFocus={event => event.preventDefault()} onCloseAutoFocus={event => event.preventDefault()}
        onInteractOutside={event => { if (event.target === field.current) event.preventDefault(); }}
        onEscapeKeyDown={event => { event.preventDefault(); closeWheel(); }}
        onKeyDown={event => {
          if (event.key === 'Enter') { event.preventDefault(); closeWheel(); }
        }}>
        {[hour, minute].map(segment => <TimeWheel key={segment.name} segment={segment}
          gesture={gesture} selected={Number(segment === hour ? hours : minutes)}
          onSelect={next => changeWheel(segment, next)} />)}
      </PopoverPrimitive.Content>
    </PopoverPrimitive.Portal>
  </Popover>;
}
