import { ChevronDown } from 'lucide-react';
import { useId } from 'react';
import { formatUtcOffset } from '../../lib/business-time';
import { Input } from '../ui/input';
import { useListTimeZones } from '../../features/settings/api/settings';

const wholeHours = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0') + ':00');

export function BusinessDateFields({ zoneId, boundaryTime, onZone, onBoundary, disabled, invalidZone, invalidBoundary }: {
  zoneId: string;
  boundaryTime: string;
  onZone: (value: string) => void;
  onBoundary: (value: string) => void;
  disabled?: boolean;
  invalidZone?: boolean;
  invalidBoundary?: boolean;
}) {
  const id = useId();
  const zones = useListTimeZones();
  const items = zones.data?.data.data.items ?? [];
  const offset = items.find((item) => item.zoneId === zoneId)?.offsetMinutes;

  return (
    <div className="field-pair">
      <label className="field">
        <span>业务时区</span>
        <div className="business-zone-input">
          <Input aria-label="业务时区" aria-invalid={invalidZone} required value={zoneId} list={id}
            onChange={(event) => onZone(event.target.value)} disabled={disabled} />
          {offset !== undefined && <span className="business-zone-offset" aria-hidden="true">{zoneId}（{formatUtcOffset(offset)}）</span>}
          <ChevronDown className="business-field-chevron" size={14} aria-hidden="true" />
        </div>
        <datalist id={id}>
          {items.map(({ zoneId: id, displayName, offsetMinutes }) =>
            <option key={id} value={id}>{displayName} · {formatUtcOffset(offsetMinutes)}</option>)}
        </datalist>
      </label>
      <label className="field">
        <span>日界</span>
        <div className="business-boundary-select"><select aria-label="日界" aria-invalid={invalidBoundary} value={boundaryTime} onChange={(event) => onBoundary(event.target.value)} disabled={disabled}>
          {!wholeHours.includes(boundaryTime) && <option disabled value={boundaryTime}>{boundaryTime}</option>}
          {wholeHours.map((hour) => <option key={hour}>{hour}</option>)}
        </select><ChevronDown className="business-field-chevron" size={14} aria-hidden="true" /></div>
      </label>
    </div>
  );
}
