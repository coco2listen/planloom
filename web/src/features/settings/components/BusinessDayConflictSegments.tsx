/**
 * SegmentedControl
 * Adapted from Klyv (https://github.com/Klyv-UI/klyv), © 2026 Klyv contributors.
 * Licensed under the MIT License:
 *
 * MIT License
 *
 * Copyright (c) 2026 Klyv contributors
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
import { useRef, type KeyboardEvent, type ReactNode, type RefObject } from 'react';

type Option<T> = { value: T; label: ReactNode };

export function BusinessDayConflictSegments<T extends string>({ options, value, label, disabled, firstChoiceRef, onChange }: {
  options: readonly Option<T>[]; value: T | undefined; label: string; disabled: boolean;
  firstChoiceRef?: RefObject<HTMLButtonElement | null>; onChange: (value: T) => void;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  function move(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const direction = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (direction === 0) return;
    event.preventDefault();
    const next = (index + direction + options.length) % options.length;
    onChange(options[next].value);
    refs.current[next]?.focus();
  }

  return <div role="radiogroup" aria-label={label} aria-orientation="horizontal" className="settings-business-segments">
    {options.map((option, index) => {
      const selected = option.value === value;
      return <button key={option.value} type="button" role="radio" aria-checked={selected} disabled={disabled}
        ref={node => {
          refs.current[index] = node;
          if (index === 0 && firstChoiceRef) firstChoiceRef.current = node;
        }}
        tabIndex={selected || (value === undefined && index === 0) ? 0 : -1}
        onClick={() => onChange(option.value)} onKeyDown={event => move(event, index)}>
        {option.label}
      </button>;
    })}
  </div>;
}
