# 07: 清理 `.scratch/welcome-redesign/`

**What to build:** 引导页重构的临时设计目录在其内容都已进入正式位置后删除，工作区只留下正式设计、文档与代码。

**Blocked by:** 01, 04, 05, 06

**Status:** ready-for-agent

用户已于本 spec 拆票时授权：满足下列核对条件后，直接删除整个 `.scratch/welcome-redesign/`，无需再次确认。目标只限这个目录；不碰 `.scratch/welcome-hub/` 和工作区其他改动。

- [ ] 核对：`docs/design/frontend/features/welcome.figcraft` 存在且能用 FigCraft 打开渲染；设计索引条目存在
- [ ] 核对：前端静态资源中已有新 logo 与 favicon，且没有任何代码、文档或测试仍引用 `.scratch/welcome-redesign/` 下的路径（全仓搜索）
- [ ] 删除前把目录的完整文件清单追加到本文件 `## Comments`，然后删除整个目录
- [ ] 删除后再次全仓搜索该路径，确认没有失效引用
