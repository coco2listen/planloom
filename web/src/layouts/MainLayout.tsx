import { Link, Navigate, Outlet, useLocation, useRouter } from '@tanstack/react-router';
import { CalendarClock, MoonStar, Settings2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useGetHealth, getGetHealthQueryKey } from '../api/generated/endpoints';
import { queryClient } from '../app/providers';
import { initializationLost } from '../lib/http';
import { Brand } from '../components/common/Brand';
import { Feedback } from '../components/common/Feedback';

export function MainLayout() {
  const { pathname } = useLocation();
  const router = useRouter();
  const health = useGetHealth({ query: { refetchInterval: 3000 } });
  const [admitted, setAdmitted] = useState(false);
  const [lost, setLost] = useState(false);
  const setupRoute = pathname === '/setup';
  const initialized = health.data?.data.data.initialized;

  useEffect(() => {
    const onLost = () => { if (admitted && !setupRoute) setLost(true); };
    initializationLost.addEventListener('lost', onLost);
    return () => initializationLost.removeEventListener('lost', onLost);
  }, [admitted, setupRoute]);

  useEffect(() => {
    if (setupRoute) {
      setLost(false);
      setAdmitted(false);
    } else if (initialized) {
      setAdmitted(true);
    } else if (initialized === false && admitted) {
      setLost(true);
    }
  }, [initialized, admitted, setupRoute]);

  if (setupRoute) return <Outlet />;
  if (lost || (initialized === false && admitted)) {
    return (
      <main className="setup-frame">
        <h1 className="page-title">规划空间未初始化</h1>
        <p>请先初始化或接入已有的规划空间。</p>
        <Link className="button-primary" to="/setup">前往初始化</Link>
      </main>
    );
  }
  if (initialized === false) return <Navigate to="/setup" replace />;
  if (!health.data && !admitted) {
    return <main className="setup-frame">{health.isPending ? '正在连接 Planloom…' : <Feedback error={health.error} retry={() => void health.refetch()} />}</main>;
  }

  const connection = health.isError ? '连接中断' : health.data?.data.data.status === 'DEGRADED' ? '服务异常' : '已连接';
  function refresh() {
    void queryClient.invalidateQueries({ queryKey: getGetHealthQueryKey() });
    void queryClient.refetchQueries({ type: 'active', stale: true });
    void router.invalidate();
  }

  return (
    <>
      <header className="topbar">
        <a className="brand-link" href="/day" aria-label="Planloom 首页"><Brand /></a>
        <nav aria-label="主导航">
          <a href="/day" aria-current={pathname.startsWith('/day') ? 'page' : undefined}><CalendarClock size={16} aria-hidden="true" />日计划</a>
          <Link to="/schedule" search={{}}><MoonStar size={16} aria-hidden="true" />作息</Link>
        </nav>
        <div className="topbar-actions">
          <button className="connection" onClick={refresh} aria-label={connection + '，刷新状态'}>
            <span className={connection === '已连接' ? 'online' : ''} aria-hidden="true" />{connection}
          </button>
          <Link to="/settings" search={{}}><Settings2 size={16} aria-hidden="true" />设置</Link>
        </div>
      </header>
      {health.isError && <div className="page-frame"><Feedback error={health.error}>连接中断，保留上次读取的内容。</Feedback></div>}
      <Outlet />
    </>
  );
}
