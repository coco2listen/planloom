import { Coffee } from 'lucide-react';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '../../../components/ui/button';
import { stopTimerAction } from '../../execution/components/ExecutionDetails';
import { errorMessage, type DayForm } from './DayDialog';
import { getDayPlan, playBreakTimerChime } from '../api/dayplan';

const duration = 10 * 60_000;
// 同源各标签页共用一轮。会话 Cookie 随浏览器退出失效，端口区分本机服务实例。
const cookieName = 'planloom-break-' + location.port;
const readRound = () => document.cookie.split('; ').find(entry => entry.startsWith(cookieName + '='))?.slice(cookieName.length + 1) ?? '';
const deadline = (round: string) => Number(round.split('.')[0]);
const BreakContext = createContext<{
  seconds: number; error: string; start: () => void; end: () => void;
} | null>(null);

export function BreakTimerProvider({ children }: { children: ReactNode }) {
  const [round, setRound] = useState(() => {
    const saved = readRound();
    // 刷新可能跨过截止时刻。只有本标签页正在刷新这一轮时才补响。
    const reloadingRound = window.navigation.activation?.navigationType === 'reload'
      && sessionStorage.getItem(cookieName) === saved;
    return deadline(saved) > Date.now() || reloadingRound ? saved : '';
  });
  const [now, setNow] = useState(Date.now);
  const [error, setError] = useState('');
  useEffect(() => {
    const sync = (event: CookieChangeEvent) => {
      if ([...event.changed, ...event.deleted].some(cookie => cookie.name === cookieName)) {
        setNow(Date.now());
        setRound(readRound());
      }
    };
    cookieStore.addEventListener('change', sync);
    return () => cookieStore.removeEventListener('change', sync);
  }, []);

  function start() {
    const time = Date.now();
    const saved = readRound();
    const next = deadline(saved) > time ? saved : (time + duration) + '.' + crypto.randomUUID();
    document.cookie = cookieName + '=' + next + '; Path=/; SameSite=Strict';
    setError('');
    setNow(time);
    setRound(next);
  }

  function clear(expected: string) {
    if (expected !== readRound()) return false;
    document.cookie = cookieName + '=; Path=/; SameSite=Strict; Max-Age=0';
    setRound('');
    return true;
  }

  useEffect(() => {
    if (!round) {
      sessionStorage.removeItem(cookieName);
      return;
    }
    sessionStorage.setItem(cookieName, round);
    const tick = () => {
      const time = Date.now();
      setNow(time);
      if (time >= deadline(round) && clear(round)) {
        void playBreakTimerChime(round.split('.')[1]).catch(() => setError('休息已结束，未能确认提示音已播放。'));
      }
    };
    tick();
    const due = window.setTimeout(tick, Math.max(0, deadline(round) - Date.now()));
    const interval = window.setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearTimeout(due);
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [round]);

  const seconds = Math.max(0, Math.ceil((deadline(round) - now) / 1000));
  return <BreakContext.Provider value={{ seconds, error, start, end: () => clear(round) }}>
    {children}
  </BreakContext.Provider>;
}

export function BreakTimer({ date, disabled, openForm }: {
  date: string; disabled: boolean; openForm: (form: DayForm) => void;
}) {
  const { seconds, error, start, end } = useContext(BreakContext)!;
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
    <Button type="button" variant="outline" size="sm" disabled={!seconds && (disabled || checking)}
      onClick={seconds ? end : requestStart}
      aria-description={seconds ? '点击提前结束休息' : undefined}>
      <Coffee aria-hidden size={15} data-icon="inline-start" />
      {seconds ? `剩余 ${minutes}:${remainder}` : '休息 10 分钟'}
    </Button>
    {(readError || error) && <span role="alert">{readError || error}</span>}
  </>;
}
