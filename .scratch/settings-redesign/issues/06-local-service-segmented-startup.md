# 06: 本地服务用分段控件切换启动方式

**What to build:** 用户在「手动启动 | 登录后自动启动」之间点一下就能切换，切换的是 macOS 下次登录时 launchd 是否自动拉起本地服务。切换中在控件上转圈，结果待核实显示可点击徽章，切换失败直接弹窗。启动配置异常时，先确认再重写。顺带实现公共组件 `Segmented`。详见 [spec](../spec.md)「各区块的交互 · 本地服务」「设计文件」。

**Blocked by:** 05

**Status:** ready-for-agent

- [ ] 公共组件层新增 `Segmented`：支持未选中、不可用、切换中三种状态，可以用键盘操作。
- [ ] 运行状态行带「刷新」；非受管进程只显示徽章；服务详情用 `DetailList` 展开，日志目录可复制。
- [ ] 启动方式：
  - 用 `Segmented` 切换，点击即写入，请求带 `expectedMode`；
  - 切换中：目标项转圈；
  - 结果待核实：可点击徽章「待核实」，弹窗动作「重新检查」；
  - 切换失败：读回原方式，弹窗标题区分 `PERMISSION_DENIED`、`WRITE_FAILED`、`LAUNCHCTL_FAILED`、`TIMEOUT` 四种原因，动作「重试」；
  - 409 `LAUNCH_MODE_CHANGED`：弹窗「启动方式已在别处更改」，不带动作。
- [ ] 启动配置异常：
  - `UNRECOGNIZED`：不选中任何一项，显示可点击徽章「无法识别」；用户选择后先用公共确认框确认，再重写配置；
  - `UNKNOWN`：控件不可用，显示可点击徽章「无法确认」，弹窗动作「刷新」。
- [ ] 删除「更改启动方式」按钮、单选卡片和常驻说明。
- [ ] Playwright 流程快照覆盖：切换成功、结果待核实、失败后读回、`UNRECOGNIZED` 确认后重写、`UNKNOWN` 不可用。沿用 `runtime-settings.spec.ts` 的写法。
