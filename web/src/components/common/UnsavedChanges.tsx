import { useBlocker } from '@tanstack/react-router';
import { DesignAlert } from './DesignFeedback';

export function useUnsavedChanges(dirty: boolean) {
  return useBlocker({
    shouldBlockFn: ({ current, next }) => dirty && current.pathname !== next.pathname,
    enableBeforeUnload: dirty,
    disabled: !dirty,
    withResolver: true,
  });
}

export function UnsavedChanges({ blocker, discard }: {
  blocker: ReturnType<typeof useUnsavedChanges>;
  discard: () => void;
}) {
  const blocked = blocker.status === 'blocked';
  return <DesignAlert title="有未保存的改动" open={blocked} action="放弃并离开" confirm={() => {
    if (!blocked) return;
    discard();
    blocker.proceed();
  }} cancel="留下" onCancel={blocked ? blocker.reset : undefined} danger />;
}
