import { defineConfig } from '@playwright/test'
import project from '../../../../../web/playwright.config'

export default defineConfig({ ...project, testDir: '.', testMatch: 'settings-geometry.spec.ts', workers: 1 })
