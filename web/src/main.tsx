import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from '@tanstack/react-router';
import { QueryClientProvider } from '@tanstack/react-query';
import { BreakTimerProvider } from './features/dayplan/components/BreakTimer';
import { router } from './app/router';
import { queryClient } from './app/providers';
import './styles/main.css';

// Portal 下的控件也按本次输入方式开合，键盘接管时立即结束过渡。
function trackInput(event: Event) {
  if (!event.isTrusted) return;
  const input = event.type === 'keydown' ? 'keyboard' : 'pointer';
  if (document.documentElement.dataset.input !== input) document.documentElement.dataset.input = input;
}
window.addEventListener('pointerdown', trackInput, true);
window.addEventListener('pointermove', trackInput, true);
window.addEventListener('keydown', trackInput, true);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BreakTimerProvider>
        <RouterProvider router={router} />
      </BreakTimerProvider>
    </QueryClientProvider>
  </StrictMode>,
);
