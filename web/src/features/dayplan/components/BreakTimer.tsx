import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { displayTime } from '../../../lib/business-time';
import { stopTimerAction } from '../../execution/components/ExecutionDetails';
import { errorMessage, type DayForm } from './DayDialog';
import { getDayPlan, playBreakTimerChime } from '../api/dayplan';
import type { BreakCommand, BreakRound, BreakState } from '../hooks/break-timer.worker';

const sessionKey = 'planloom.break-timer';
const duration = 10 * 60_000;

function previousRound(): BreakRound | null {
  const navigation = window.navigation.activation?.navigationType;
  if (navigation === 'traverse') return null;
  const [end, key] = (sessionStorage.getItem(sessionKey) ?? '').split('.');
  const endsAt = Number(end);
  return key && Number.isSafeInteger(endsAt) && (endsAt > Date.now() || navigation === 'reload')
    ? { key, endsAt } : null;
}

const BreakContext = createContext<{
  seconds: number; ready: boolean; error: string; start: () => void; end: () => void;
} | null>(null);

export function BreakTimerProvider({ children }: { children: ReactNode }) {
  const port = useRef<MessagePort | null>(null);
  const [round, setRound] = useState<BreakRound | null>();
  const [now, setNow] = useState(Date.now);
  const [error, setError] = useState('');

  function send(command: BreakCommand) {
    port.current?.postMessage(command);
  }

  useEffect(() => {
    const changes = new BroadcastChannel(sessionKey);
    changes.onmessage = ({ data: { round: data, storageError } }: MessageEvent<BreakState>) => {
      if (storageError) setError('未能保存休息计时状态。');
      if (data) sessionStorage.setItem(sessionKey, data.endsAt + '.' + data.key);
      else sessionStorage.removeItem(sessionKey);
      setRound(data);
      setNow(Date.now());
    };
    const worker = new SharedWorker(new URL('../hooks/break-timer.worker.ts', import.meta.url), { type: 'module' });
    port.current = worker.port;
    worker.port.onmessage = ({ data: key }: MessageEvent<string>) => {
      if (sessionStorage.getItem(sessionKey)?.endsWith('.' + key)) sessionStorage.removeItem(sessionKey);
      void playBreakTimerChime()
        .catch(() => setError('休息已结束，未能确认提示音已播放。'));
    };
    send({ type: 'join', previous: previousRound() });
    return () => {
      worker.port.close();
      changes.close();
      port.current = null;
    };
  }, []);

  useEffect(() => {
    if (!round) return;
    const tick = () => {
      const time = Date.now();
      setNow(time);
      if (time >= round.endsAt) send({ type: 'expire', key: round.key });
    };
    tick();
    const due = window.setTimeout(tick, Math.max(0, round.endsAt - Date.now()));
    const interval = window.setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearTimeout(due);
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [round]);

  const seconds = round ? Math.max(0, Math.ceil((round.endsAt - now) / 1000)) : 0;
  function start() {
    setError('');
    const key = crypto.randomUUID();
    send({ type: 'start', round: { endsAt: Date.now() + duration, key } });
  }
  function end() {
    if (!round) return;
    send({ type: 'finish', key: round.key });
  }
  return <BreakContext.Provider value={{ seconds, ready: round !== undefined, error, start, end }}>
    {children}
  </BreakContext.Provider>;
}

export function BreakTimer({ date, zone, disabled, openForm, renderAction }: {
  date: string; zone: string; disabled: boolean; openForm: (form: DayForm) => void;
  renderAction: (action: { disabled: boolean; label: string; onClick: () => void; active: boolean }) => ReactNode;
}) {
  const { seconds, ready, error, start, end } = useContext(BreakContext)!;
  const reading = useRef<AbortController | null>(null);
  const [checking, setChecking] = useState(false);
  const [readError, setReadError] = useState('');
  useEffect(() => () => reading.current?.abort(), []);

  async function requestStart() {
    if (reading.current) return;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const controller = new AbortController();
    reading.current = controller;
    setChecking(true);
    setReadError('');
    try {
      const { runningTimer } = (await getDayPlan(date, controller.signal)).data.data;
      if (controller.signal.aborted) return;
      if (runningTimer) {
        const fromOtherDay = runningTimer.businessDate !== date;
        const startedText = !fromOtherDay ? displayTime(runningTimer.startedAt, zone) : '';
        openForm({
          ...stopTimerAction(runningTimer, true),
          title: '暂停当前任务并开始休息？',
          content: <div className="flex flex-col gap-1 text-sm">
            <p className="font-medium text-[#1F2124]">「{runningTimer.ownerName}」正在计时中</p>
            <p className="text-[#4B5563]">
              {fromOtherDay ? `来自 ${runningTimer.businessDate}` : `当日 ${date}`}
              {startedText ? ` · ${startedText} 起运行` : ''}
            </p>
          </div>,
          submitLabel: '暂停并开始休息',
          afterSave: start,
          restoreFocus: () => trigger?.focus({ preventScroll: true }),
        });
      } else start();
    } catch (cause) {
      if (!controller.signal.aborted) setReadError(errorMessage(cause));
    } finally {
      reading.current = null;
      if (!controller.signal.aborted) setChecking(false);
    }
  }

  const minutes = String(Math.floor(seconds / 60)).padStart(2, '0');
  const remainder = String(seconds % 60).padStart(2, '0');
  return <>
    {renderAction({
      disabled: !ready || (!seconds && (disabled || checking)),
      label: seconds ? `剩余 ${minutes}:${remainder}` : '休息 10 分钟',
      onClick: seconds ? end : () => void requestStart(),
      active: seconds > 0,
    })}
    {(readError || error) && <span role="alert">{readError || error}</span>}
  </>;
}
