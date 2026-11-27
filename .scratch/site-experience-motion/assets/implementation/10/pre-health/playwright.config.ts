import { defineConfig } from '@playwright/test'
import base from '../../../../../../web/playwright.config'

export default defineConfig({ ...base, testDir: '.', testMatch: '*.spec.ts', workers: 1,
  snapshotPathTemplate: '{testDir}/{arg}{ext}' })
