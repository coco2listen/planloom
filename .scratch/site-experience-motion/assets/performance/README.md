# 同条件性能采集

第三步保存 `main@94a5f253f599697163be4d1829959e9121fe52f1` 的前态。`planloom-main-94a5f253.jar` 的 SHA-256 为 `a6baa4bdc2e4b143a56a01af9e5b29e033472db942a9751463d2b6d2dcf57db7`，与第一、二步相同。JAR 和轨迹是原工作区的本地证据。后续用同一台设备、脚本和参数，将 `PLANLOOM_TEST_JAR` 指向候选打包 JAR，并输出到单独目录。

## 首个旅程试跑

在首个实施切片测量前，准备基线和切片候选的打包 JAR。暂停同机的构建和浏览器回归，运行现有采集脚本的试跑模式。它以窄屏用户的正常站内入口操作切日、目标列表和筛选，每端先暖机一次，再采一份常速轨迹。默认使用无头 Chromium，可以在后台验证采集方法。

```sh
perf_dir="$PWD/.scratch/site-experience-motion/assets/performance"
PLANLOOM_TRACE_HEADED=0 PLANLOOM_TRACE_BASELINE_JAR=/实际基线/server.jar \
  zsh "$perf_dir/acceptance-13/collect-focused.zsh" /实际候选/server.jar /新的试跑目录 --pilot
```

采集脚本会检查已在运行的采集、构建和测试，并保存负载、设备设置及包摘要。检查 `comparison.json` 中的 `comparable` 和 `issues`，确认两端实测样本、环境与夹具一致，实际页面日期与筛选结果一致，操作分段齐全，且计划帧归并得到实际呈现。`presentations.json` 另外记录实际提交与呈现配对。失败时先修正采集入口或等待条件再试跑。试跑通过只确认可比性，性能门槛用完整版配对样本判定。

正式配对需要前台参与时，先预留桌面，再显式设置 `PLANLOOM_TRACE_HEADED=1`。此选项会打开 Chrome for Testing 窗口，采集期间保持窗口前台并暂停其他测量或构建。将同一选项用于基线和候选，报告会区分无头试跑与前台样本。历史性能证据均来自前台采集。

## 环境与方法

- [环境清单](environment-before.txt)记录了硬件、macOS、AC 电源、120 Hz 显示模式和 Chromium revision。每份样本另记录可见/焦点状态、视口、DPR、页面字体栈、偏好、种子数量和实际参数。用锁定的 Chromium `headless: false`，单 worker，网络无节流，常速和固定 4× CPU，截图关闭。每组先实际执行一次暖机，再采五份。采集期间同机有其他工单的构建和 headless 回归任务，系统负载未锁定。若两端指标逼近门槛或出现非稳定差异，应用相同的空闲环境重新配对采样。
- 每个运行使用项目现有的隔离服务和 SQLite 夹具。冷页组新建无缓存 browser context，JAR 已就绪，服务进程启停时间另在换 PID 组记录。所有业务钟和种子在脚本固定。轨迹以 CDP 原始 trace JSON 格式压缩保存，Chrome DevTools Performance 可加载同格式。采集脚本的 `planloom:` 时间标记记录发出输入和可观测状态，包含脚本等待、业务网络和两个 `requestAnimationFrame`。输入延迟与呈现单独读取 Chromium `EventTiming`，不可用时不写零值。[Chrome DevTools Performance](https://developer.chrome.com/docs/devtools/performance/reference/) · [CDP Tracing](https://chromedevtools.github.io/devtools-protocol/tot/Tracing/)
- 汇总脚本只解析含时间标记的页面 renderer。以 `PipelineReporter` 给出活动帧的呈现流水线耗时和 Chromium 分类，按活动帧计算掉帧及部分呈现比例，另外记录没有待更新的帧和缺失配对。记录 `UpdateLayoutTree`、`Layout`、`Paint`、大于 50 ms 的主线程任务、`LayoutShift` 的 `had_recent_input` 及节点几何、浏览器 HTTP 事件。应用时间标记是端到端观察，后端等待与跨分叉耗时须对照标记和单独的网络事件。整体验收与性能门槛判定属于工单 13。

## 采集范围

| 场景 | 主要工单和覆盖 | 配对范围 |
| --- | --- | --- |
| `cold-day` | 04 · SH01、SH02 | 新 context 首次进入业务日，记录直到可操作和字体就绪 |
| `publish-timer-review` | 01 · DY05、DY08、EX01 | 20 项草稿发布、跨项切换、开始和停止、复盘确认 |
| `publish-lost-receipt` | 01 · DY05 | 同一 JAR 真提交后抛弃响应。后续按实际读回分支比较；前态额外重放单列 |
| `archive-undo` | 02 · GO06 | 29 项目标、28 项任务，归档和回列表。旧版列表无稳定撤销入口，普通反向路径单列 |
| `schedule-motion` | 03 · SC02–SC04 | 固定矩阵数据，点拖、原生丢捕获、键盘接管和 Escape |
| `disconnect-readback` | 03、10 · SC04、SH04、SE07 | 真实停止及换 PID，停机和启动时间单列 |
| `narrow-date-filter` | 04、06、08 · SH02、DY01、GO01 | 390 px 日期来回、长目标列表筛选，记录根溢出 |
| `stats-switch` | 09 · ST01、ST02 | 同一多日历史、目标范围、日和月图表 |
| `settings-anchor` | 10 · SE01、SH04 | 跨 735→390 断点，释放集成读回，再以滚轮接管 |
| `pending-confirm` | 08、12 · GO07、SH05 | Enter 到忙态、Tab 到设置、释放真实响应到结果 |
| `version-reopen` | 06、12 · DY06、SH05 | 挂起历史读取，退出、重开、释放并等待内容 |

## 前态结果

11 个场景、22 组、110 份前台实测轨迹均有活动帧分类。原始轨迹及样本清单在 `before/`，逐次数据、中位数和操作分段在 [before-summary.json](before-summary.json)。第一轮的 4× 换 PID 样本有一次因连接自动恢复而错过刷新按钮，版本历史有一次呈现帧数不足。保留首轮原始样本在 `superseded/`。换 PID 组修正为观察正常自动恢复，完整重采两种节流共 10 份。另重采对应版本历史样本，最终全部 22 组各有 5 份。重启耗时在 `observation.restartMs`，与恢复到界面的端到端时间一并保留。每份汇总也记录 Chromium 实际请求的帧间隔，以便处理自适应刷新率。

前态实测确认正常发布已自动回正式计划。丢失回执样本的两次写入均返回 201，重放 key 与 body 等同。归档返回列表没有稳定撤销入口，脚本将旧版可执行的普通反向操作独立标记。前态缺陷及两端操作的共同分段均保留。本次只采 before，性能退化和绝对门槛留到 13 判定。

## 复现

在仍持有原规格和证据的工作区运行。设置 `PLANLOOM_TRACE_RATES` 可选取节流组，`PLANLOOM_TRACE_RUNS` 包含第一轮暖机。用 `--grep` 可重采单一场景。以下前台复现命令打开 Chrome for Testing，并将新采集结果写入独立目录。

```sh
export JAVA_HOME="$(/usr/libexec/java_home -v 25)"
perf_dir="$PWD/.scratch/site-experience-motion/assets/performance"
trace_run=$(mktemp -d "${TMPDIR:-/tmp}/planloom-performance.XXXXXX")
export PLANLOOM_TEST_JAR="$perf_dir/planloom-main-94a5f253.jar"
export PLANLOOM_TRACE_DIR="$trace_run/before"
PLANLOOM_TRACE_HEADED=1 node_modules/.bin/playwright test --config="$perf_dir/playwright.config.ts" \
  --output="$trace_run/playwright" --update-snapshots=none
python3 "$perf_dir/summarize.py" "$PLANLOOM_TRACE_DIR" > "$trace_run/before-summary.json"
```
