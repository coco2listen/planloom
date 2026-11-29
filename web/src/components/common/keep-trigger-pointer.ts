import type { RefObject } from 'react';

export function ignoreTriggerPointerOutside(...triggers: RefObject<HTMLElement | null>[]) {
  return (event: CustomEvent<{ originalEvent: PointerEvent }>) => {
    // 浮层退场时仍可能收到重新打开它的那次指针事件。
    const target = event.detail.originalEvent.target;
    if (target instanceof Node && triggers.some(trigger => trigger.current?.contains(target))) event.preventDefault();
  };
}
