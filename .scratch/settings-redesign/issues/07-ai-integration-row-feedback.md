# 07: AI 集成的状态徽章与弹窗

**What to build:** 用户输入项目目录后，回车或失焦即自动检查。安装时只有正在执行的那一行显示进度，结果写回这一行的状态徽章，再用一条 Toast 汇总。安装失败直接弹出公共报错弹窗；名称冲突、目录未受信任等常驻状态用可点击的 `StatusPill` 表示，点击后弹窗。以 `settings.figcraft` 为准，[对照页](https://claude.ai/artifact/VLcLFAFLJGfmwP9R99Ekrj)只作历史参考。详见 [spec](../spec.md)「各区块的交互 · AI 集成」。

**Blocked by:** 05

**Status:** resolved

- [x] 目录检查：
  - 回车或失焦时自动检查；输入时隐藏上次的徽章，检查中在输入框内转圈，结果显示在输入框内；
  - 检查中或目录无效时，客户端列表保留，但不能操作。
- [x] 「全部安装」放在区块标题行。删除以下内容：
  - 「检查目录」按钮；
  - 常驻说明；
  - 「安装范围」行；
  - 蓝色的结果汇总框；
  - 顶部的未受信任横幅。
- [x] 安装串行：正在执行的行按钮转圈，其他行的安装按钮和「全部安装」不可用，「详情」仍可展开；结果改写该行的 `StatusPill`，再用 Toast 汇总。
- [x] 安装失败：直接弹出 `AlertDialog` 报错变体，对象列表列出失败的客户端和子项，动作「重试」只重试失败的部分；多个客户端失败只弹一个；之后该行保留「部分失败」可点击徽章。
- [x] 以下常驻状态用可点击的 `StatusPill` 表示，弹窗动作都是「重新检查」：
  - 「有冲突」：对象列表是冲突的名称和它指向的路径；
  - 「待信任」：对象列表是目录路径；
  - 「无法确认」「待核实」。
- [x] 「兼容性未验证」改为短标记，悬停时显示全称；客户端详情用 `DetailList` 展开。
- [x] Playwright 流程快照覆盖：
  - 自动检查；
  - 目录无效时的禁用；
  - 单行安装的进度和结果回写；
  - 安装失败弹窗，名称冲突、目录未受信任两种徽章及其弹窗。

## Answer

- 项目目录在回车或失焦后检查。输入未确认、检查中或目录无效时保留上一次的客户端列表和详情，并停用安装。重复回车可以显式读回，回车后的失焦和过期响应不会重复请求或覆盖当前目录。见[目录检查快照](../../../web/tests/expected/integration-directory-check.json)。
- 「全部安装」移到区块标题。安装按客户端串行提交，当前行保留按钮并显示进度，详情可展开。状态按回执更新，成功项用一条 Toast 汇总，Codex 待信任时以「已写入」描述 MCP。失败合并到公共弹窗，重试仅提交同一目录的明确失败子项。见[行安装](../../../web/tests/expected/integration-single-install.json)和[失败重试](../../../web/tests/expected/integration-install-retry.json)快照。
- 「部分失败」「有冲突」「待信任目录」「无法确认」「结果待核实」可点击。冲突弹窗列出名称和目标，待信任弹窗列出项目目录。「未验证」悬停和聚焦时显示全称，详情用 `DetailList`。真实安装夹具确认既有 Codex 配置逐字节保留、敏感配置不会出现在响应和页面中，以及复制返回实际 Skill 路径。见[真实冲突](../../../web/tests/expected/integration-browser.json)和[信任读回](../../../web/tests/expected/integration-project-page.json)快照。
- 合并 #06 后，JDK 25 打包服务与本地安装器通过 26 项 Chromium 流程（`--workers=4 --update-snapshots=none`），覆盖 7 项集成契约与页面流程、设置区块、本地服务、首次引导、目标空态和设置视觉回归。待信任弹窗在 1440×900 和 1366×768 下的横向溢出均为 0。Web 构建、Vitest、`21st review`、Redocly lint 和 OpenAPI 契约检查通过。

## 最终评审复核

A4 的失败对象列表仅显示客户端、子项和路径。原因可从展开的子项详情查看。重试仅提交原目录中明确失败的子项。见[合并失败快照](../../../web/tests/expected/integration-install-retry.json)和[单项失败快照](../../../web/tests/expected/integration-browser.json)。
