import {
  DesignAlert, DesignLoading, DesignConnectionBanner as ScheduleConnectionBanner,
  DesignToast as ScheduleToast, useDesignToast as useScheduleToast,
} from '../../../components/common/DesignFeedback';

export { ScheduleConnectionBanner, ScheduleToast, useScheduleToast };

export function ScheduleReadState({ pending, fetching, error, retry }: {
  pending: boolean;
  fetching: boolean;
  error?: unknown;
  retry: () => void;
}) {
  if (pending || (error && fetching)) return <DesignLoading />;
  if (!error) return null;

  return <DesignAlert title="读取失败" action="重试" confirm={retry} showIcon>
    请确认服务连接后重试。
  </DesignAlert>;
}
