import { LoaderCircle } from 'lucide-react';
import './Segmented.css';

type Segment<T> = { value: T; label: string };

export function Segmented<T extends string>({ label, options, value, pending, disabled, onChange }: {
  label: string;
  options: readonly Segment<T>[];
  value?: T;
  pending?: { value: T; label: string };
  disabled?: boolean;
  onChange: (value: T) => void;
}) {
  return <>
    <div role="group" aria-label={label} aria-busy={pending ? true : undefined} className="ui-segmented">
      {options.map(option => <button key={option.value} type="button" aria-pressed={option.value === value}
        aria-disabled={pending ? true : undefined} disabled={disabled && !pending}
        data-pending={option.value === pending?.value ? true : undefined}
        onClick={() => {
          if (!disabled && !pending && option.value !== value) onChange(option.value);
        }}>
        {option.value === pending?.value && <LoaderCircle size={14} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />}
        {option.label}
      </button>)}
    </div>
    {pending && <span role="status" className="sr-only" aria-label={pending.label}>{pending.label}</span>}
  </>;
}
