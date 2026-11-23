import { useId, type ComponentProps } from 'react';
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from '../ui/input-group';
import { Label } from '../ui/label';

export function NumberUnitField({ label, unit, error, inline, ...input }: ComponentProps<typeof InputGroupInput> & {
  label: string;
  unit: string;
  error?: string;
  inline?: boolean;
}) {
  const id = useId();
  const errorId = id + '-error';
  return <div className="ui-unit-field" data-inline={inline || undefined}>
    <Label htmlFor={id}>{label}</Label>
    <InputGroup>
      <InputGroupInput {...input} id={id} type="number" aria-invalid={!!error}
        required step={1} aria-describedby={error ? errorId : undefined} />
      <InputGroupAddon align="inline-end"><InputGroupText>{unit}</InputGroupText></InputGroupAddon>
    </InputGroup>
    {error && <p role="alert" id={errorId}>{error}</p>}
  </div>;
}
