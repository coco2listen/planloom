import { Input } from '../../../components/ui/input';

export function ScheduleTimeInput({ label, focusKey, value, onChange }: {
  label: string;
  focusKey: string;
  value: string;
  onChange: (value: string) => void;
  overlayContainer?: HTMLElement | null;
}) {
  return (
    <Input
      type="time"
      autoComplete="off"
      className="h-8 w-[108px] text-center tabular-nums"
      aria-label={label}
      data-editor-focus={focusKey}
      value={value}
      onChange={event => onChange(event.currentTarget.value)}
    />
  );
}
