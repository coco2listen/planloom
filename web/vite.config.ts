import tailwind from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const backend = new URL(process.env.PLANLOOM_DEV_API ?? 'http://127.0.0.1:18080');

export default defineConfig({
  resolve: { tsconfigPaths: true },
  // 本地服务停止后，已打开的页面仍需切换到从未访问过的业务路由。
  plugins: [tanstackRouter({ target: 'react', autoCodeSplitting: false }), react(), tailwind()],
  server: {
    host: '127.0.0.1',
    proxy: {
      '/api': {
        target: backend.origin,
        changeOrigin: true,
        configure(proxy) {
          proxy.on('proxyReq', (outgoing, incoming) => {
            const { host, origin } = incoming.headers;
            if (host && /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host) && origin === `http://${host}`) {
              outgoing.setHeader('Origin', backend.origin);
            }
          });
        },
      },
    },
  },
  test: { include: ['src/**/*.test.{ts,tsx}'] },
});
