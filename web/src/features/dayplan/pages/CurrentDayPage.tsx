import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { useServiceUnavailable } from '../../settings/api/health';
import { Navigate } from '@tanstack/react-router';
import { useGetBusinessDaySettings } from '../../settings/api/settings';
import { errorMessage } from '../components/DayDialog';

export function CurrentDayPage() {
  const settings = useGetBusinessDaySettings({
    select: (response) => response.data.data,
    staleTime: 0,
  });
  const disconnected = useServiceUnavailable();
  if (disconnected) return settings.data
    ? <Navigate to="/day/$date" params={{ date: settings.data.currentBusinessDay.businessDate }} replace />
    : <div className="page-frame"><ConnectionReadStatus time={0} /></div>;
  if (settings.isFetching && !settings.isFetchedAfterMount) return <p className="page-frame" role="status">正在读取业务日期…</p>;
  if (settings.isError) return <div className="page-frame" role="alert">{errorMessage(settings.error)}
    <button type="button" onClick={() => void settings.refetch()}>重新读取</button></div>;
  if (!settings.data) return null;
  return <Navigate to="/day/$date" params={{ date: settings.data.currentBusinessDay.businessDate }} replace />;
}
