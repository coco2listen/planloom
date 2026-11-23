# 06: 本地服务用分段控件切换启动方式

**What to build:** 用户在「手动启动 | 登录后自动启动」之间点一下就能切换，切换的是 macOS 下次登录时 launchd 是否自动拉起本地服务。切换的过程和结果都显示在该行下方。启动配置异常时，先确认再重写。顺带实现公共组件 `Segmented`。详见 [spec](../spec.md)「各区块的交互 · 本地服务」「设计文件」。

**Blocked by:** 05

**Status:** ready-for-agent

- [ ] 公共组件层新增 `Segmented`：支持未选中、不可用、切换中三种状态，可以用键盘操作。
- [ ] 运行状态行带「刷新」；服务详情用 `Detail List` 展开，日志目录可复制。
- [ ] 启动方式：
  - 用 `Segmented` 切换，点击即写入，请求带 `expectedMode`；
  - 切换中、结果待核实、切换失败都用 `Inline Notice` 显示；
  - 切换失败时读回原方式，并区分权限不足、写入失败、launchctl 失败、超时四种原因。
- [ ] 启动配置异常：
  - `UNRECOGNIZED`：不选中任何一项，用户选择后先用公共确认框确认，再重写配置；
  - `UNKNOWN`：控件不可用。
- [ ] 删除「更改启动方式」按钮、单选卡片和常驻说明。
- [ ] Playwright 流程快照覆盖：切换成功、结果待核实、失败后读回、`UNRECOGNIZED` 确认后重写、`UNKNOWN` 不可用。沿用 `runtime-settings.spec.ts` 的写法。
