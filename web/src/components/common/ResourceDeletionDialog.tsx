import { useMutation } from '@tanstack/react-query';
import { useRef, useState, type RefObject } from 'react';
import { useServiceUnavailable } from '../../app/service-health';
import { Feedback } from './Feedback';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle, DialogTrigger } from '../ui/dialog';
import { request } from '../../lib/http';

export function ResourceDeletionDialog({ target, control, onDeleted }: {
  target: { kind: 'goal' | 'phase' | 'task'; id: string; name: string };
  control?: { open: boolean; close: () => void; trigger: RefObject<HTMLButtonElement | null> };
  onDeleted: () => void;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const disconnected = useServiceUnavailable();
  const label = { goal: '目标', phase: '阶段', task: '任务' }[target.kind];
  const deletion = useMutation({
    mutationFn: () => request(`/api/${target.kind}s/${target.id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setOpen(false);
      control?.close();
      onDeleted();
    },
  });

  function change(next: boolean) {
    if (deletion.isPending) return;
    if (next) deletion.reset();
    else {
      deletion.reset();
      control?.close();
    }
    setOpen(next);
  }

  return <Dialog open={control?.open ?? open} onOpenChange={change}>
    {!control && <DialogTrigger asChild><Button variant="outline" type="button" ref={trigger}>删除{label}</Button></DialogTrigger>}
    <DialogContent className="ui-theme ui-dialog" overlayClassName="ui-dialog-scrim" showCloseButton={false}
      onCloseAutoFocus={event => {
        event.preventDefault();
        (control?.trigger ?? trigger).current?.focus({ preventScroll: true });
      }}>
      <DialogTitle>删除{label}？</DialogTitle>
      <DialogDescription>「{target.name}」将永久删除。</DialogDescription>
      <Feedback error={deletion.error} />
      <DialogFooter>
        <Button variant="outline" type="button" disabled={deletion.isPending} onClick={() => change(false)}>取消</Button>
        <Button variant="destructive" type="button" disabled={disconnected || deletion.isPending}
          onClick={() => deletion.mutate()}>{deletion.isPending ? '正在删除…' : '确认删除'}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
