import { useId, type ComponentProps } from 'react';
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from '../ui/input-group';
import { Label } from '../ui/label';

export function NumberUnitField({ label, unit, error, inline, ...input }: ComponentProps<typeof InputGroupInput> & {
  label: string; unit: string; error?: string; inline?: boolean;
}) {
  const id = useId(), errorId = id + '-error';
  return <div className={`ui-unit-field grid items-center min-w-0 gap-[var(--spacing-control-gap)] ${inline ? 'grid-cols-[max-content_minmax(0,112px)] gap-x-[var(--spacing-ui-2)]' : ''}`} data-inline={inline || undefined}>
    <Label htmlFor={id} className="text-[var(--text-ui-label)] leading-[var(--leading-ui-label)]">{label}</Label>
    <InputGroup className="min-h-[var(--spacing-ui-control)] border border-[var(--color-ui-border-default)] rounded-[var(--radius-ui-md)] bg-[var(--color-ui-surface)] focus-within:border-[var(--color-ui-accent-default)] has-[[aria-invalid=true]]:border-[var(--color-ui-danger-strong)]">
      <InputGroupInput {...input} id={id} type="number" aria-invalid={!!error} required step={1}
        className="min-w-0 border-0 px-[var(--spacing-ui-2)] bg-transparent [appearance:textfield] focus-visible:outline-none"
        aria-describedby={error ? errorId : undefined} />
      <InputGroupAddon align="inline-end" className="text-[var(--color-ui-tertiary)] whitespace-nowrap text-[var(--text-ui-caption)]">
        <InputGroupText className="text-[var(--color-ui-tertiary)] whitespace-nowrap text-[var(--text-ui-caption)]">{unit}</InputGroupText>
      </InputGroupAddon>
    </InputGroup>
    {error && <p role="alert" id={errorId} className="col-span-full text-[var(--color-ui-danger-strong)] text-[var(--text-ui-caption)] leading-[var(--leading-ui-caption)]">{error}</p>}
  </div>;
}
