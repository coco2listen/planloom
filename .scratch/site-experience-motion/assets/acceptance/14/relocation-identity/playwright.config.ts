import { defineConfig } from '/Users/silas/workspace/planloom-site-experience-integration/node_modules/@playwright/test/index.js'

export default defineConfig({
  testDir: '.',
  testMatch: 'same-process-cancellation.spec.ts',
  snapshotPathTemplate: '{testDir}/{arg}{ext}',
  workers: 1,
  timeout: 60_000,
  use: {
    browserName: 'chromium',
    headless: true,
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
    viewport: { width: 1440, height: 900 },
  },
})
