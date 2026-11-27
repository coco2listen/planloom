# 工单 15 性能复核

冻结前态为 `94a5f253`。第一轮复核沿用原采集脚本和 `44e2912e` 的正式候选 JAR，两端各暖机一次、实测五次。常速换 PID 整段完整掉帧率中位数为 4.76% → 7.69%，再次超过 2 个百分点。 [环境和哈希](step15-baseline-1x/environment.txt) · [逐样本](step15-baseline-1x/comparison.json) · [完整掉帧](step15-baseline-1x/cadence-comparison.json)

## DOM 状态观测与 Chromium 报告

`PLANLOOM_TRACE_OBSERVE_CONNECTION=1` 使用相同停服、重启、浏览器和夹具，以 `MutationObserver` 记录导航连接控件 DOM 的实际状态变化。该分支在采集前安装观察器，省去 Playwright 可见性轮询。首次试验观察单个按钮，冻结版本在恢复时会重挂导航，已中止该批。修订后观察器可辨认替换后的同一控件，两端各取得五份原始样本。

修订的观察器对照组，旧候选仍为 4.76% → 7.69%。断线阶段为 5.56% → 10.00%，恢复阶段为 4.55% → 0%。在候选五份原始轨迹中，四份有一个完整掉帧发生在断线 DOM 标记后的 0–5 ms。停服后首次健康检查之前，两端均见约 0.48 s 处的完整掉帧报告。完整样本还包含健康检查之前的等待和冻结前态恢复时额外的呈现。 [首次试验日志](step15-observed-controls-1x/before.log) · [修订后环境](step15-observed-controls-r2-1x/environment.txt) · [修订后逐次](step15-observed-controls-r2-1x/cadence-comparison.json)

设置滚轮、作息松手和版本历史重开的原始 p95 包含同一次显示提交的多个 Chromium 报告分支。两端按实际 `DrawFrame` 序号与提交和呈现时刻配对后，六组前后数据均仍在原 p95 门槛内。原始报告和完整掉帧继续单列。 [实际绘制归因与复算](presentation-attribution.md) · [Chromium 帧流水线示例](https://chromium.googlesource.com/chromium/src/+/main/docs/life_of_a_frame.md#example-3)

## 增量候选

新 PID 已用于放行的引导及规划空间回执不再随全局恢复一起重发。设置滚轮接管后复用布局位置，作息矩阵局部渲染受影响的列，目标列表的归档入口复用已准入规划空间。写入仍携带服务 PID，归档写入前仍读取实际规划空间。

早期增量包 `15a7a8b2…` 使用相同 DOM 观察器采到常速换 PID 整组 7.14% → 7.69%、断线段 5.88% → 5.88%。恢复段完整掉帧中位数仍为 8.00% → 12.50%，逐次掉帧为 2/1/2/2/0 → 0/1/1/1/0，实际绘制 p95 为 19.700 → 19.225 ms。全组实际绘制 p95 为 20.371 → 20.782 ms。最终候选另以原方法重采。 [原始样本](step15-candidate-1x-r1/) · [完整掉帧](step15-candidate-1x-r1/cadence-comparison.json) · [实际绘制](step15-candidate-1x-r1/drawn-comparison.json)

`47e6a4bc…` 新配对使用了原采集方法。4× 窄屏整组完整掉帧中位数为 18.18% → 19.35%，打开筛选为 35.71% → 30.77%。候选五份的规划空间 GET 均由 2 次降至 1 次。应用筛选段为 16.67% → 20.00%，单轮触线，之前两轮两端中位数相同。该段实际绘制 p95 为 18.693 → 19.588 ms。

同包常速作息矩阵整组完整掉帧为 0% → 2.17%，拖选单段为 0% → 12.50%。候选五份各一次完整掉帧均发生在拖动触发捕获之后约 44–46 ms 处，松手约在其后 58–61 ms。两份冻结样本同一组鼠标坐标也出现相同间隙。候选对应任务耗时 18.57–20.51 ms，记录的线程 CPU 时间 1.14–1.68 ms，余量主要为离 CPU 等待。松手任务两端分别为 7.90–8.82 ms 和 7.93–8.14 ms。后续候选撤下该轮矩阵重构，保留已复审的作息实现并重采。 [1× 数据](step15-current/1x/cadence-comparison.json) · [4× 数据](step15-current/4x/cadence-comparison.json) · [4× 窄屏实际绘制](step15-current/4x/draw-narrow-date-filter.json)

撤下矩阵重构后的常速样本，前后各五份均为拖选中一次完整掉帧，整组中位数两端均为 2.08%，相邻绘制与输入见逐次数据。换 PID 的原脚本整组仍为 7.32% → 10.71%，实际绘制 p95 为 20.806 → 20.772 ms；后续候选复用已核实的规划空间回执更新设置页缓存，省去第二次规划空间 GET。该批 1× 原脚本采集两端各 6/6，后处理时脚本发生在途编辑并报 `unmatched "`，已对同一批原始轨迹用现有 `cadence.py` 和 `compare-cadence.py` 重算汇总。 [原轨迹与汇总](step15-release-candidate/1x/)

## 实际状态与正常入口

换 PID 按候选先采、冻结后采的顺序复测。双方先读完四区与在途动画，再启动原重启路径；以真实连接属性变更结束等待。在每端五份有效样本中，整段完整掉帧率中位数 6.67% → 4.17%，断线段 9.52% → 5.56%，恢复段 4.35% → 0%。实际绘制 p95 19.985 → 20.750 ms。候选五次均只获取一次规划空间，上一增量包五次均两次。原脚本的超限数据保留。 [运行环境](step15-reversed/1x/environment.txt) · [完整掉帧](step15-reversed/1x/cadence-comparison.json) · [实际绘制](step15-reversed/1x/draw-disconnect-readback.json)

4× 原组合在三轮新采样的整组完整掉帧中位数增量分别为 +1.17、+0.61、+2.62 个百分点。常规站内导航补采先进入目标列表并等待首条可见，分别记录打开筛选和应用筛选直到读回；同轮设置把鼠标移入和滚轮拆段。首次补采的窄屏整组为 23.08% → 22.58%，设置整组 10.00% → 0%，设置滚轮实际绘制 p95 26.064 → 20.548 ms，版本历史重开的另一配对为 18.954 → 20.589 ms。保留下一天及进入目标页子段的短窗掉帧。 [反序复采](step15-reversed/4x/) · [正常入口原轨迹](step15-real-entry-4x/) · [正常入口重复采样](step15-real-entry-repeat-4x/)

交换顺序后的窄屏正常入口重复批，整段为 17.86% → 24.14%，实际绘制 p95 20.812 → 20.720 ms。打开筛选两端完整掉帧逐次为 3/3/3/3/3 → 4/4/3/3/4。两端的日期子段中位数均为 0，候选有四次分散的完整掉帧。最初的正常入口批在 `next-day` 中观测到候选在按键任务内部发出 `/api/health`（样本 1，输入标记后 11.84 ms）。下一候选将导航专用健康核实安排在新页面首次呈现后，继续验证同份健康回执的 PID、状态和当前地址。 [重复批完整掉帧](step15-real-entry-repeat-4x/cadence-comparison.json) · [重复批实际绘制](step15-real-entry-repeat-4x/draw-narrow-date-filter.json)

## 放行提交

`199a3c44` 的正序和反序配对均通过。4× 窄屏全程完整掉帧分别为 24.14% → 20.69%、25.00% → 23.33%。候选两轮的「后一天」均为零次完整掉帧，整段实际绘制 p95 分别为 20.588 → 20.797 ms 和 20.654 → 20.682 ms。应用筛选在一轮下降、另一轮中位比例上升；两轮的实际绘制均在预算内。提交前核对生产源码差异、两个新快照与采样包记录。 [正序整组](step15-render-first/4x/cadence-comparison.json) · [反序整组](step15-render-first-repeat-4x/cadence-comparison.json) · [反序实际绘制](step15-render-first-repeat-4x/draw-narrow-date-filter.json) · [包与源摘要](step15-render-first/candidate.sha256)

复现时从主工作树执行。先为 Chrome for Testing 预留前台窗口和空闲采样时段，保留两端各一次暖机和五次有效测量。

```sh
perf="$PWD/.scratch/site-experience-motion/assets/performance/acceptance-13"
jar="$perf/step15-render-first/server.jar"
export PLANLOOM_TRACE_HEADED=1
PLANLOOM_TRACE_DIRECT_INPUT_BOUNDARIES=1 PLANLOOM_TRACE_FILTER=narrow-date-filter PLANLOOM_TRACE_RATES=4 \
  zsh "$perf/collect-focused.zsh" "$jar" "$perf/reproduce-narrow"
PLANLOOM_TRACE_ORDER='after before' PLANLOOM_TRACE_DIRECT_INPUT_BOUNDARIES=1 \
  PLANLOOM_TRACE_FILTER=narrow-date-filter PLANLOOM_TRACE_RATES=4 \
  zsh "$perf/collect-focused.zsh" "$jar" "$perf/reproduce-narrow-reversed"
```
