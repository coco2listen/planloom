# 06: 本地服务用分段控件切换启动方式

**What to build:** 用户在「手动启动 | 登录后自动启动」之间点一下就能切换，切换的是 macOS 下次登录时 launchd 是否自动拉起本地服务。切换中在控件上转圈，结果待核实显示可点击徽章，切换失败直接弹窗。启动配置异常时，先确认再重写。顺带实现公共组件 `Segmented`。详见 [spec](../spec.md)「各区块的交互 · 本地服务」「设计文件」。

**Blocked by:** 05

**Status:** resolved

- [x] 公共组件层新增 `Segmented`：支持未选中、不可用、切换中三种状态，可以用键盘操作。
- [x] 运行状态行带「刷新」；非受管进程只显示徽章；服务详情用 `DetailList` 展开，日志目录可复制。
- [x] 启动方式：
  - 用 `Segmented` 切换，点击即写入，请求带 `expectedMode`；
  - 切换中：目标项转圈；
  - 结果待核实：可点击徽章「待核实」，弹窗动作「重新检查」；
  - 切换失败：读回原方式，弹窗标题区分 `PERMISSION_DENIED`、`WRITE_FAILED`、`LAUNCHCTL_FAILED`、`TIMEOUT` 四种原因，动作「重试」；
  - 409 `LAUNCH_MODE_CHANGED`：弹窗「启动方式已在别处更改」，不带动作。
- [x] 启动配置异常：
  - `UNRECOGNIZED`：不选中任何一项，显示可点击徽章「无法识别」；用户选择后先用公共确认框确认，再重写配置；
  - `UNKNOWN`：控件不可用，显示可点击徽章「无法确认」，弹窗动作「刷新」。
- [x] 删除「更改启动方式」按钮、单选卡片和常驻说明。
- [x] Playwright 流程快照覆盖：切换成功、结果待核实、失败后读回、`UNRECOGNIZED` 确认后重写、`UNKNOWN` 不可用。沿用 `runtime-settings.spec.ts` 的写法。

## Answer

- 本地服务依次显示运行状态、启动方式和服务详情。分段控件支持键盘操作，当前选择以服务端确认值为准。服务详情默认收起，复制日志目录时使用绝对路径。首次引导保留本地服务检查。
- Playwright 在隔离的打包服务上验证了真实 plist 切换、同一服务 PID、响应丢失、真实权限失败、真实 409、恢复确认、长路径复制和两档视口零横向溢出。读取失败或读到 `UNKNOWN` 时保留待核实。四类失败原因有对应标题，诊断弹窗关闭后恢复焦点。见[切换](../../../web/tests/expected/runtime-settings-success.json)、[待核实](../../../web/tests/expected/runtime-settings-uncertain.json)、[权限失败](../../../web/tests/expected/runtime-settings-switch.json)、[失败原因](../../../web/tests/expected/runtime-settings-failure-reasons.json)、[冲突与恢复](../../../web/tests/expected/runtime-settings-recovery.json)、[`UNKNOWN`](../../../web/tests/expected/runtime-settings-unknown.json)和[服务详情](../../../web/tests/expected/runtime-settings-details.json)。
- Web 构建、Vitest、本地集成安装器构建以及 JDK 25 的 `mvn verify` 均通过。打包服务的本地服务、设置分区、设置交互、首次引导和数据库可用性回归共 19 项，均以 `--update-snapshots=none` 通过。见[接口对账](../../planloom-clarify/assets/api-coverage/s5-06-runtime-settings.md)。
