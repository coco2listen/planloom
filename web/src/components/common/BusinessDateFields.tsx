import { useId } from 'react';
import { useListTimeZones } from '../../api/generated/endpoints';

const wholeHours = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0') + ':00');

export function BusinessDateFields({ zoneId, boundaryTime, onZone, onBoundary, disabled }: {
  zoneId: string;
  boundaryTime: string;
  onZone: (value: string) => void;
  onBoundary: (value: string) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const zones = useListTimeZones();

  return (
    <div className="field-pair">
      <label className="field">
        <span>业务时区</span>
        <input aria-label="业务时区" required value={zoneId} list={id} onChange={(event) => onZone(event.target.value)} disabled={disabled} />
        <datalist id={id}>
          {zones.data?.data.data.items.map(({ zoneId: id, displayName }) => <option key={id} value={id}>{displayName}</option>)}
        </datalist>
      </label>
      <label className="field">
        <span>日界</span>
        <select aria-label="日界" value={boundaryTime} onChange={(event) => onBoundary(event.target.value)} disabled={disabled}>
          {!wholeHours.includes(boundaryTime) && <option disabled value={boundaryTime}>{boundaryTime}</option>}
          {wholeHours.map((hour) => <option key={hour}>{hour}</option>)}
        </select>
      </label>
    </div>
  );
}
