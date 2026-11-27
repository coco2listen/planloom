import { defineConfig } from '@playwright/test'
import projectConfig from '../../../../web/playwright.config'

export default defineConfig({
  ...projectConfig,
  testDir: '.',
  testMatch: '*.spec.ts',
  workers: 1,
  snapshotPathTemplate: '{testDir}/{arg}{ext}',
})
