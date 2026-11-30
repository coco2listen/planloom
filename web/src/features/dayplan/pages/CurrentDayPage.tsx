import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { useServiceUnavailable } from '../../../app/service-health';
import { Navigate } from '@tanstack/react-router';
import { useGetBusinessDaySettings } from '../../settings/api/settings';
import { ProblemError } from '../../../lib/http';

export function CurrentDayPage() {
  const settings = useGetBusinessDaySettings({
    select: (response) => response.data.data,
    staleTime: 0,
  });
  const disconnected = useServiceUnavailable();
  if (disconnected) return settings.data
    ? <Navigate to="/day/$date" params={{ date: settings.data.currentBusinessDay.businessDate }} replace />
    : <main className="page-frame"><ConnectionReadStatus time={0} /></main>;
  if (settings.isFetching && !settings.isFetchedAfterMount) return <main className="page-frame"><p role="status">正在读取业务日期…</p></main>;
  if (settings.isError) return <main className="page-frame"><div role="alert">
    <p>业务日期读取失败。{settings.error instanceof ProblemError && settings.error.message}</p>
    <button type="button" className="button-secondary" onClick={() => void settings.refetch()}>重新读取</button>
  </div></main>;
  if (!settings.data) return null;
  return <Navigate to="/day/$date" params={{ date: settings.data.currentBusinessDay.businessDate }} replace />;
}
