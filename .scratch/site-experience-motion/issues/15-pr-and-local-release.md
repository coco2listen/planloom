# 15 提交、PR 与本地正式发行

Status: resolved
Blocked by: 14

## 当前结论

[PR #19](https://github.com/coco2listen/planloom/pull/19) 已通过 macOS 仓库验证并合并到 `main@e3504f038c6c8be505078d2a2d91fd2a9237e627`。验证覆盖 73 项 JUnit、317 项 Chromium、4 项打包冒烟，1 项按配置跳过。正式版本 `0.0.1-local.e3504f03` 已安装到既有 macOS 应用目录。 [最终 CI 作业](https://github.com/coco2listen/planloom/actions/runs/45850877904/job/140021076111) · [发行目录与摘要](../assets/acceptance/15/formal-release.sha256)

正式服务的 `launchd`、CLI 和 Web 健康 PID 均为 80148，健康 `UP`。SQLite 保持 V9、完整性通过，真实任务详情与独立备份一致，旧库无可抽读的有效目标。Chrome 158 实访日计划、目标、任务、统计和设置，四个业务页面根溢出均为 0。验完后恢复手动停止且卸载的状态。 [正式读回](../assets/acceptance/15/production-e3504f03/production.json) · [浏览器读回](../assets/acceptance/15/production-e3504f03/production-browser.json) · [验证终日志](../assets/acceptance/15/production-e3504f03/verify-final.log)

隔离的 V9 安装、升级和回退已通过，可用主线基点 `0.0.1-local.94a5f253` 切回程序并继续使用同一 V9 库。正式包已实测 Chrome 项目安装、Inspector 的 51 项工具及 Codex 原生批准与拒绝。VoiceOver 实际播报、实体触点、Finder 原脚本直双击及已登录 Claude Code 的原生批准保留待验证。 [发行手册及备份](../assets/acceptance/15/README.md) · [正式包 AI 及原生证据](../assets/acceptance/15/final-native-e3504f03/release-chain.json) · [实机缺口](../assets/acceptance/13/native.md)

交付。[共用规格](../spec.md) · [依赖与覆盖](../delivery.md)

## 交付结果

在一条集成分支上用一次 PR 交付体验与动效，按用户授权完成后续合并、本地正式发行及发布后读回。

覆盖责任为 见关联验收。关联验收覆盖 全部行。

## 验收条件

- [x] 用 PR 技能呈现规格、前后视觉、性能和严谨的验收缺口，核对项目规范、提交范围及版本化预期。核对待决项和已获得的合并/发行授权。
- [x] 按项目发行脚本构建并核对产物、安装/升级、launchd 进程身份、同一规划空间与客户端交接，记录版本、摘要、健康和真实读回；以独立备份或隔离演练保护真实数据。对无法执行的实机步骤保留明确状态和复测条件。

## 证据

[正式验收](13-browser-and-performance.md)、[独立复审](14-independent-review.md)、[ADR 0008](../../../docs/adr/0008-local-service-launchd-and-request-protection.md)、[ADR 0009](../../../docs/adr/0009-skill-and-mcp-distribution.md)。

## Comments

### 放行候选 `199a3c44` 与基线 `94a5f253`

放行提交 `199a3c44a16c9d48ccdb74fbe1fb57b84a968c84` 用于创建同仓 [PR #19](https://github.com/coco2listen/planloom/pull/19)，并添加 `verify-macos`。验证通过后按分支惯例合并，再从合并提交构建正式包。 [GitHub 验证](https://github.com/coco2listen/planloom/actions/runs/45850877904)

正式目标的只读预检发现实际库已是 V9，完整性通过、无待处理搬迁，服务为手动且已卸载。旧安装只能识别 V8。隔离演练分别验证 V8 → V9 → V8 和仍保留同一库的 V9 → V9 → V9。正式回退版使用预先构建和实测的 `0.0.1-local.94a5f253`。 [只读预检](../assets/acceptance/15/production-preflight.json) · [V9 回退演练](../assets/acceptance/15/rollback-v9-main-rehearsal/isolated-upgrade.json)
