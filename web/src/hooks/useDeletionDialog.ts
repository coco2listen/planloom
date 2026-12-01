import { useRef, useState } from 'react';
import { ProblemError, TransportError } from '../lib/http';

const stalePreviewCodes = ['PREVIEW_OUTDATED', 'VERSION_CONFLICT', 'DELETION_BLOCKED'];

export function deletionNeedsPreview(error: unknown, codes = stalePreviewCodes) {
  return error instanceof ProblemError && codes.includes(error.problem.code);
}

export function deletionPreviewError(error: unknown) {
  return error instanceof TransportError ? new Error('未能获取删除预览。请重试预览。', { cause: error }) : error;
}

export function useDeletionDialog<Preview>(load: (signal: AbortSignal) => Promise<Preview>, {
  beforePreview, previewFailed, previewReady,
}: {
  beforePreview: () => void;
  previewFailed: (error: unknown) => void;
  previewReady?: () => void;
}) {
  const loading = useRef<AbortController>(undefined);
  const sent = useRef(false);
  const [preview, setPreview] = useState<Preview>();
  const [preparing, setPreparing] = useState(false);
  const [sending, setSending] = useState(false);

  function abortPreview() {
    loading.current?.abort();
  }

  async function prepare() {
    abortPreview();
    const controller = new AbortController();
    loading.current = controller;
    setPreparing(true);
    beforePreview();
    setPreview(undefined);
    try {
      const next = await load(controller.signal);
      if (controller.signal.aborted) return;
      setPreview(next);
      previewReady?.();
    } catch (error) {
      if (!controller.signal.aborted) previewFailed(error);
    } finally {
      if (!controller.signal.aborted) setPreparing(false);
    }
  }

  async function send(write: () => Promise<void>) {
    if (sent.current) return;
    sent.current = true;
    setSending(true);
    try {
      await write();
    } finally {
      sent.current = false;
      setSending(false);
    }
  }

  return { abortPreview, prepare, preparing, preview, send, sending, sent, setPreparing, setPreview };
}
