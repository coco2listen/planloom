import { Navigate } from '@tanstack/react-router';
import { useGetBusinessDaySettings } from '../../../api/generated/endpoints';
import { errorMessage } from '../components/DayDialog';

export function CurrentDayPage() {
  const settings = useGetBusinessDaySettings({
    query: { select: (response) => response.data.data, staleTime: 0 },
  });
  if (settings.isFetching && !settings.isFetchedAfterMount) return <p className="page-frame" role="status">正在读取业务日期…</p>;
  if (settings.isError) return <div className="page-frame" role="alert">{errorMessage(settings.error)}
    <button type="button" onClick={() => void settings.refetch()}>重新读取</button></div>;
  if (!settings.data) return null;
  return <Navigate to="/day/$date" params={{ date: settings.data.currentBusinessDay.businessDate }} replace />;
}
