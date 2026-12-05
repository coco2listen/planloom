import type { RefObject } from 'react';

export function ignoreTriggerPointerOutside(...triggers: RefObject<HTMLElement | null>[]) {
  return (event: CustomEvent<{ originalEvent: PointerEvent }>) => {
    const target = event.detail.originalEvent.target;
    if (target instanceof Node && triggers.some(trigger => trigger.current?.contains(target))) event.preventDefault();
  };
}
