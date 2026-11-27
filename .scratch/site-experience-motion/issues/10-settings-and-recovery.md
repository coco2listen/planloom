# 10 从设置调整或服务恢复继续原操作

Status: resolved
Blocked by: 03, 04, 05

设置与运行状态旅程。[共用规格](../spec.md) · [依赖与覆盖](../delivery.md)

## 交付结果

在设置改业务日期、活动标签与偏好、AI 集成或本地运行配置。连接异常或数据库降级处理后回到原工作。

覆盖责任为 SH04、SC05、SC06、SE01、SE02、SE03、SE04、SE05、SE06、SE07。关联验收覆盖 WE01、LO01、LO03。

## 验收条件

- [x] 四区块与锚点可直达、回欢迎；重读保有意义位置，指针、滚轮和键盘接管滚动。业务日期写入、活动标签和偏好按不同字段恢复，部分成功只处理待核实组，保留仍适用的值及语义焦点。
- [x] 验证目录过期响应、项目级安装、受管配置保护、待信任与配置事实、部分成功／失败／未知逐项有动作。服务状态与启动方式各自准确，无法识别配置不被自动覆盖，失败/超时/日志定位及读回入口可用。
- [x] 数据页区分取消、非法目录、非空目录、保留旧目录、需显式输入路径删除、受管进程重启与迁移读回。业务页经历服务降级后校验原输入和焦点保留；换规划空间不提交旧草稿，经恢复可主动返回有效上下文。

- [x] 设置数据区保留跨 735 → 390 断点时的读回锚点，等上方迟到读取后位置不动；实际键盘、滚轮或触点操作可接管且反馈正确。[B09](../assets/spec-chromium/settings-async-anchor.json)

## 证据

[B02、B03、打包 launchd 验证](../assets/chromium/README.md)、[ADR 0008](../../../docs/adr/0008-local-service-launchd-and-request-protection.md)、[AI 重装规格](../../ai-integration-reinstall/spec.md)。

## Comments

第三步的 05 与 08 各在隔离打包 JAR 确认 `MainLayout` 的服务 PID 变化会更换 welcome query key。当前在新 welcome 首次读取期间替换 `Outlet`，从而卸载正在编辑的业务页。08 的红灯由实际 JVM 退出和启动获得，观测为 `differentPid: true`、`originalDialogStillMounted: false`。10 联验要覆盖同一空间服务重启仍保业务内容、未验证期间防写、空间确认后按新空间切换，核对 03、05、08 的草稿恢复不会用陈旧上下文写入。集成提交 `7f1bd321` 已统一按 PID 读取的规划空间响应形状，可复用该查询入口。

04 的既有测试区分降级时从浏览器历史重新打开未挂载的业务入口，该入口仍应转到 `settings?category=data`。10 的缓存保留适用于当前已显示业务内容，判断时请核对两条入口。B09 在源包已实测同一窄屏锚点读回前后均为 589 px，随后用户滚轮可接管，后续沿用同组观察。[锚点前态](../assets/spec-chromium/settings-async-anchor.json)。

第三步已分派独立 worktree。阶段成果证明的同进程断线、实际换 PID、挂起首个 welcome 请求的复现和数据均在 [08 补验](../assets/implementation/08/follow-up.md)。设置业务日期写入读回目前仅按值判断，需区分相同值由别人写入的情况。

另有实际换库窗口。挂起原页面的后台读取，原 Chromium 仍显示「已连接」。从旧表单提交后，`26c63212` 返回 201，旧任务进入新 SQLite。服务端切片 `193734d9` 在渠道及 CSRF 校验后拒绝旧 PID，作息模板保留自身版本冲突响应。相同的隔离换库探针在 10 的候选包返回 `409 SERVICE_PROCESS_CHANGED`，请求头匹配原 PID，新库仍为空。[原结果](../assets/implementation/10/pre-health/red.json) · [期望快照](../assets/implementation/10/pre-health/new-workspace-stale-health.json) · [打包浏览器复测](../assets/implementation/10/pre-health/planloom-stale-health-latest.log)。

## Answer

`db920602` 合入 `35ec08fb`。同规划空间的断线、降级与真实换 PID 保留当前表单、输入和选区，仅在校验通过后恢复写入。新空间的旧 PID 提交得到 409，入场后新任务表单为空。设置按组核实业务日期和作息偏好，部分成功只恢复未提交组，活动标签并发更新后焦点回原标签。735→390 延迟 AI 区读回时数据标题位移 0 px，滚轮、键盘和指针均可接管，根溢出 0。原 B09 绝对高度与滚动坐标各相差 2 px，标题仍为 589 px，原记录保留。两张既有连接状态图像通过。

最终行为包专项 29/29、关键重复 3/3、目标与任务交叉 16/16，相关守卫 40/40、设置/运行/AI/欢迎 30/30。集成清包与最终行为包 SHA-256 一致，专项 28/28。实际临时 launchd 通过，`mvn clean verify` 的 JUnit 73 项及 Spotless、p3c 通过。设置 API 设计一致性 185 operations 通过。[逐项验收](../assets/implementation/10/coverage.md) · [集成 Maven](../assets/implementation/10/planloom-integrated-10-maven.log) · [集成 Chromium](../assets/implementation/10/planloom-integrated-10.log)。
