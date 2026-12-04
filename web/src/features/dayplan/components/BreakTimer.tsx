import { Coffee } from 'lucide-react';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '../../../components/ui/button';
import { stopTimerAction } from '../../execution/components/ExecutionDetails';
import { errorMessage, type DayForm } from './DayDialog';
import { getDayPlan, playBreakTimerChime } from '../api/dayplan';
import type { BreakCommand, BreakRound, BreakState } from '../hooks/break-timer.worker';

const sessionKey = 'planloom.break-timer';
const chimeKey = 'planloom.break-timer-chime';
const duration = 10 * 60_000;

function previousRound(): BreakRound | null {
  // 重新载入或同一标签页直接导航时接续；Chromium 恢复退出前的会话属于历史遍历。
  const navigation = window.navigation.activation?.navigationType;
  if (navigation === 'traverse') return null;
  const [end, key] = (sessionStorage.getItem(sessionKey) ?? '').split('.');
  const endsAt = Number(end);
  return key && localStorage.getItem(chimeKey) === key && Number.isSafeInteger(endsAt) && (endsAt > Date.now() || navigation === 'reload')
    ? { key, endsAt } : null;
}

const BreakContext = createContext<{
  seconds: number; ready: boolean; error: string; start: () => void; end: () => void;
} | null>(null);

export function BreakTimerProvider({ children }: { children: ReactNode }) {
  const port = useRef<MessagePort | null>(null);
  const pendingStart = useRef<string | null>(null);
  const [round, setRound] = useState<BreakRound | null>();
  const [now, setNow] = useState(Date.now);
  const [error, setError] = useState('');

  function send(command: BreakCommand) {
    port.current?.postMessage(command);
  }

  useEffect(() => {
    const changes = new BroadcastChannel(sessionKey);
    changes.onmessage = ({ data: { round: data, started } }: MessageEvent<BreakState>) => {
      if (started && data?.key === pendingStart.current) {
        pendingStart.current = null;
        localStorage.setItem(chimeKey, data.key);
      }
      if (data) sessionStorage.setItem(sessionKey, data.endsAt + '.' + data.key);
      else sessionStorage.removeItem(sessionKey);
      setRound(data);
      setNow(Date.now());
    };
    const worker = new SharedWorker(new URL('../hooks/break-timer.worker.ts', import.meta.url), { type: 'module' });
    port.current = worker.port;
    worker.port.onmessage = ({ data: key }: MessageEvent<string>) => {
      if (sessionStorage.getItem(sessionKey)?.endsWith('.' + key)) sessionStorage.removeItem(sessionKey);
      // Worker 可能重建并接收旧标签页状态。只允许当前轮次领取一次提示音。
      void navigator.locks.request(chimeKey, () => {
        if (localStorage.getItem(chimeKey) !== key) return false;
        localStorage.removeItem(chimeKey);
        return true;
      }).then(allowed => allowed ? playBreakTimerChime() : undefined)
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
    pendingStart.current = key;
    send({ type: 'start', round: { endsAt: Date.now() + duration, key } });
  }
  function end() {
    if (!round) return;
    if (localStorage.getItem(chimeKey) === round.key) localStorage.removeItem(chimeKey);
    send({ type: 'finish', key: round.key });
  }
  return <BreakContext.Provider value={{ seconds, ready: round !== undefined, error, start, end }}>
    {children}
  </BreakContext.Provider>;
}

export function BreakTimer({ date, disabled, openForm }: {
  date: string; disabled: boolean; openForm: (form: DayForm) => void;
}) {
  const { seconds, ready, error, start, end } = useContext(BreakContext)!;
  const reading = useRef<AbortController | null>(null);
  const [checking, setChecking] = useState(false);
  const [readError, setReadError] = useState('');
  useEffect(() => () => reading.current?.abort(), []);

  async function requestStart() {
    if (reading.current) return;
    const controller = new AbortController();
    reading.current = controller;
    setChecking(true);
    setReadError('');
    try {
      // 其他日期或标签页也能开始任务计时，点击时读回全局正在计时的时段。
      const { runningTimer } = (await getDayPlan(date, controller.signal)).data.data;
      if (controller.signal.aborted) return;
      if (runningTimer) {
        openForm({
          ...stopTimerAction(runningTimer, true),
          title: '暂停当前任务并开始休息？', content: <p>{runningTimer.ownerName}</p>,
          submitLabel: '暂停并开始休息', afterSave: start,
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
    <Button type="button" variant="outline" size="sm" disabled={!ready || (!seconds && (disabled || checking))}
      onClick={seconds ? end : requestStart}
      aria-description={seconds ? '点击提前结束休息' : undefined}>
      <Coffee aria-hidden size={15} data-icon="inline-start" />
      {seconds ? `剩余 ${minutes}:${remainder}` : '休息 10 分钟'}
    </Button>
    {(readError || error) && <span role="alert">{readError || error}</span>}
  </>;
}
