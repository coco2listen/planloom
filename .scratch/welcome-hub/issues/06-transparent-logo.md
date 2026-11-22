# 06: 透明 logo 进入前端

**What to build:** 品牌标识和浏览器标签页图标使用用户提供的透明底 logo，在暖白和白色背景上都自然融合。

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] 把 `logo-source.png`、`logo-mark-{64,128,256,512}.png`、`favicon-{32,48}.png` 放入前端静态资源，命名遵守 `docs/engineering/code-structure.md`。设计阶段的原始 PNG 见提交 `a35bf7c4`。见[前端静态资源](../../../web/public/)
- [x] `Brand` 组件与 favicon 改用新图，提供合适的替代文本；旧 logo 资源若不再被引用则删除
- [x] 受影响的视觉或 aria 快照经检查后更新；仓库级验证通过

## Comments

- 在 `web/public/` 保留七张 PNG 的原名。逐个比对原文件，确认字节一致且包含透明像素。打包 JAR 的静态目录包含这七张图。
- `Brand` 移除了旧内联 SVG。28 px 图文版通过相邻的品牌文字提供名称，64 px 独立图标通过 `alt` 提供品牌名称，供单页首次引导使用。在 Chromium 中检查了两种版式在主题暖白 `#F8F7F6` 和白色 `#FFFFFF` 上的渲染。
- 在现有 Playwright 打包测试中增加 favicon Expect Test，验证 HTML 声明的两种图标可读取为 PNG，且解码尺寸符合声明。旧包因缺少图标声明而失败，新包匹配期望。
- 现有首次引导 aria 快照和已运行的视觉基线均匹配。`npm run verify` 通过 3 项打包冒烟和 160 项 Chromium 回归，1 项目标与任务删除弹窗的严格视觉用例按仓库默认配置跳过。并行验证期间，最后阶段的 `snapshot-lifecycle` 等待服务启动时超时。待并发减少后，使用同一 JAR 和 JDK 25 原样重跑末阶段，两项 `launchd` 测试和 `workspace_startup.py` 均通过。
