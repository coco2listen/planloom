import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // #55 从打包服务、Web 和 MCP 验证业务，产品 Skill 直接交付。
    exclude: [
      ...configDefaults.exclude,
      'test/eval-evidence.test.mjs',
      'test/goal-planning-journey.test.mjs',
      'test/goal-planning-progress.test.mjs',
    ],
  },
});
