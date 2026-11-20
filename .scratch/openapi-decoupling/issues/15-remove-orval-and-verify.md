# 15: 移除 Orval，验证代码不再依赖契约

**What to build:** 前端删除 Orval 依赖、配置与生成目录，`dev` 与 `build` 不再先执行代码生成。随后做一次整体验证：临时移走契约文件，前后端全量构建与测试都通过，证明代码与契约完全解耦；验证后恢复契约文件。

**Blocked by:** 08, 13, 14

**Status:** ready-for-agent

- [ ] web 依赖与脚本中不再出现 Orval
- [ ] 契约文件移走状态下，后端 `mvn verify` 与前端构建、类型检查、Vitest、Playwright 全部通过，命令输出记录在本工单 `## Comments` 中
- [ ] 契约文件已恢复
