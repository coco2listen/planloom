# 第二步隔离 Chromium 观察

使用 [第一步环境](../chromium/README.md) 的 `main@94a5f253` JAR，SHA-256 为 `a6baa4bdc2e4b143a56a01af9e5b29e033472db942a9751463d2b6d2dcf57db7`。按项目 Chromium 配置加载隔离 SQLite 和测试时钟，每用例独立服务。原 B01–B03 保留。以下快照的「通过」表示复现与记录相同，包含当前缺陷。未来的目标行为见[规格](../../spec.md)与[工单](../../delivery.md)。

| 编号 | 观察范围 | 证据 |
| --- | --- | --- |
| B04 | 390×844 键盘归档后回原列表、普通反向入口、任务删除结果四秒后的路由和焦点。第一轮另在 1440×900 重放目标归档/撤销。 | [快照](archive-delete-focus.json) · [脚本](archive-delete-focus.spec.ts) |
| B05 | 1440×900 让 JAR 完成发布、开始、停止，再丢弃浏览器回执。观察首次读回、同请求重放、业务事实与焦点。`planVersion: 0` 是 API 原始索引，在界面称第 1 版。 | [快照](lost-receipts.json) · [脚本](lost-receipts.spec.ts) |
| B06 | 390×844 逐页量连接与设置按钮的几何、临时启用现有紧凑导航前后对比。抽样 1440 的任务删除预览结构及尺寸。 | [快照](shell-layout.json) · [脚本](shell-layout.spec.ts) |
| B07 | 新规划空间已配置作息，用旧 `aiSkipped: true` 请求完成引导，记录状态、Problem code 和文案。 | [快照](welcome-readiness.json) · [脚本](welcome-readiness.spec.ts) |
| B08 | 默认和 reduce 下滚轮的原生丢指针捕获、键盘接管后旧指针释放及 Escape。延迟 JAR 写入观察作息忙图标和两个自有 thumb 的计算样式。 | [手势](motion.json) · [减动态样式](reduced-states.json) · [脚本](motion.spec.ts) |
| B09 | 1440×900 依次延迟统计和业务日期时区请求，记录周期、目标请求、图表和下方锚点。设置数据区经 735→390 与上方读回后仍可由用户滚轮接管。 | [统计](stats-pending-geometry.json) · [设置](settings-async-anchor.json) · [脚本](visual.spec.ts) |
| B10 | 默认和 reduce 下，延迟目标待确认变更的真实成功回执、Tab 离开及读回抢焦。版本历史挂起时连续打开退出，晚到请求与焦点保持。 | [审核](focus-during-confirmation.json) · [版本历史](version-history-interruption.json) · [脚本](interaction.spec.ts) |
| B11 | 另开启原任务删除严格视觉用例，结果仍为失败，两视口均 520×268 对 520×284。附当时的浏览器像素、画板及差异，源码和原参考均未改动。 | [结果](formal-visual/result.json) · [1440 实际](formal-visual/1440-actual.png) · [参考](formal-visual/1440-reference.png) · [差异](formal-visual/1440-diff.png) · [像素计数](formal-visual/1440-pixels.json) · [1366 实际](formal-visual/1366-actual.png) · [参考](formal-visual/1366-reference.png) · [差异](formal-visual/1366-diff.png) · [像素计数](formal-visual/1366-pixels.json) |

## 复现

先按[第一步说明](../chromium/README.md#复现)准备 JDK、Node、锁文件依赖、Chromium 和打包 JAR。随后在仓库根目录运行以下命令。严格视觉命令的基线退出码为 1，单独运行并保留生成的差异。

```sh
export JAVA_HOME="$(/usr/libexec/java_home -v 25)"
export PATH="$JAVA_HOME/bin:$PATH"
export PLANLOOM_TEST_JAR="$PWD/server/target/planloom-0.0.1.jar"
audit_dir="$(mktemp -d "${TMPDIR:-/tmp}/planloom-experience-spec.XXXXXXXX")"
export PLANLOOM_HOME="$audit_dir/app"
mkdir "$PLANLOOM_HOME"

node_modules/.bin/playwright test \
  --config=.scratch/site-experience-motion/assets/spec-chromium/playwright.config.ts \
  --output="$audit_dir/observations" --update-snapshots=none

PLANLOOM_ENFORCE_FORMAL_VISUAL=1 node_modules/.bin/playwright test \
  --config=web/playwright.config.ts --output="$audit_dir/formal" --update-snapshots=none \
  'permanent-goal-task.spec.ts$' --grep '任务删除弹窗对照双视口正式画板'
```

默认选择性回归的 163 通过与 1 跳过沿用[第一步记录](../chromium/regression-results.json)，第二步锁定快照重跑，10 项观察全部通过，严格视觉用例单独重跑仍失败。未运行真实性能前后轨迹、真实触屏、VoiceOver、Finder、正式安装到真实 AI 客户端。
