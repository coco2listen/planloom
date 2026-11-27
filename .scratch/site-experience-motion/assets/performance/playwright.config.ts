import { defineConfig } from '@playwright/test'
import project from '../../../../web/playwright.config'

export default defineConfig({
  ...project,
  testDir: '.',
  testMatch: 'capture.spec.ts',
  workers: 1,
  snapshotPathTemplate: '{testDir}/{arg}{ext}',
  timeout: 90_000,
  use: {
    ...project.use,
    trace: 'off',
    headless: process.env.PLANLOOM_TRACE_HEADED !== '1',
    colorScheme: 'light',
    reducedMotion: 'no-preference',
    launchOptions: { args: ['--window-position=0,0', '--window-size=1512,982'] },
  },
})
