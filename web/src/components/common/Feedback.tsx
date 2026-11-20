import type { ReactNode } from 'react';

export function Feedback({ error, retry, children }: {
  error?: unknown;
  retry?: () => void;
  children?: ReactNode;
}) {
  if (!error && !children) return null;
  return (
    <div className="feedback" role={error ? 'alert' : 'status'}>
      <div>{error instanceof Error && <p>{error.message}</p>}{children}</div>
      {retry && <button type="button" className="button-secondary" onClick={retry}>重新读取</button>}
    </div>
  );
}
