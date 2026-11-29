import { useBlocker } from '@tanstack/react-router';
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

export function useScheduleLeaveConfirmation(dirty: boolean) {
  return useBlocker({
    shouldBlockFn: ({ current, next }) => dirty && current.pathname !== next.pathname,
    enableBeforeUnload: false,
    disabled: !dirty,
    withResolver: true,
  });
}

export function ScheduleLeaveConfirmation({ blocker, discard }: {
  blocker: ReturnType<typeof useScheduleLeaveConfirmation>;
  discard: () => void;
}) {
  const blocked = blocker.status === 'blocked';
  return <DesignAlert title="有未保存的改动" open={blocked} action="放弃并离开" confirm={() => {
    if (!blocked) return;
    discard();
    blocker.proceed();
  }} cancel="留下" onCancel={blocked ? blocker.reset : undefined} danger>
    离开后，未保存的作息改动将丢失。
  </DesignAlert>;
}
