# 06: 透明 logo 进入前端

**What to build:** 品牌标识和浏览器标签页图标使用用户提供的透明底 logo，在暖白和白色背景上都自然融合。

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] 把 `.scratch/welcome-redesign/assets/` 中的 `logo-source.png`、`logo-mark-{64,128,256,512}.png`、`favicon-{32,48}.png` 放入前端静态资源，命名遵守 `docs/engineering/code-structure.md`
- [ ] `Brand` 组件与 favicon 改用新图，提供合适的替代文本；旧 logo 资源若不再被引用则删除
- [ ] 受影响的视觉或 aria 快照经检查后更新；仓库级验证通过
