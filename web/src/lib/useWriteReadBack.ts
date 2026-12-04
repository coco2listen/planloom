import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useOnServiceRecovery } from '../app/service-health';
import { TransportError } from './http';

export function isUncertainWrite(error: unknown): boolean {
  return error instanceof TransportError && error.uncertain;
}

export function useWriteReadBack(readLatest: () => Promise<unknown>, { autoRead = false, initiallyRequired = false } = {}) {
  const readInFlight = useRef(false);
  const [required, setRequired] = useState(initiallyRequired);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<Error>();

  function clear() {
    setRequired(false);
    setError(undefined);
  }

  function requireFor(failure: unknown) {
    if (!isUncertainWrite(failure)) return;
    setRequired(true);
    setError(undefined);
  }

  async function read() {
    if (readInFlight.current) return;
    readInFlight.current = true;
    setReading(true);
    setError(undefined);
    try {
      await readLatest();
      setRequired(false);
    } catch (failure) {
      setError(new Error('读回失败。请恢复连接后重新读取。', { cause: failure }));
    } finally {
      readInFlight.current = false;
      setReading(false);
    }
  }

  const readNow = useEffectEvent(read);
  useEffect(() => { if (autoRead && required) void readNow(); }, [autoRead, required]);
  useOnServiceRecovery(() => { if (required) void read(); });

  return { required, reading, error, requireFor, read, clear };
}
