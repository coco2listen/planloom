# 活跃呈现与 Chromium 流水线归因

冻结前态 `94a5f253` 与候选 `44e2912e` 的原始轨迹不变。`PipelineReporter` 的生命周期包含开始于不同 VSync 的主线程和合成线程工作。同一次渲染器提交可以把两份工作合成一个可见画面。活跃呈现按同一渲染器线程、图层、`display_trace_id`、提交和呈现时刻归组，以提交后紧邻的真实 `DrawFrame` 和帧序号交叉匹配。旧的并行记录仍逐条保留，两个指标并列。脚本要求 Draw 与提交相隔最多 1 ms，匹配不上单列。下面列出的场景与分段均没有未匹配的提交。[Chromium 流水线示例 3](https://chromium.googlesource.com/chromium/src/+/main/docs/life_of_a_frame.md#example-3) · [离线分析脚本](compare-presentations.py)

| 操作 | 首轮 Reporter p95 | 首轮实际绘制 p95 | 追加 Reporter p95 | 追加实际绘制 p95 |
| --- | ---: | ---: | ---: | ---: |
| 4× 版本历史重开 | 18.962→27.993 ms | 18.925→19.847 ms | 19.936→27.182 ms | 19.138→19.137 ms |
| 4× 矩阵拖选至编辑 | 41.319→48.763 ms | 20.563→20.699 ms | 38.542→44.547 ms | 20.523→20.670 ms |
| 4× 设置滚轮接管 | 26.058→41.594 ms | 25.868→28.229 ms | 20.710→26.184 ms | 20.716→20.644 ms |
| 4× 窄屏打开目标筛选 | 53.719→65.888 ms | 20.809→20.754 ms | 47.883→48.580 ms | 20.440→20.413 ms |
| 常速换 PID 恢复读回 | 20.685→31.298 ms | 20.341→19.855 ms | 20.532→26.234 ms | 19.986→25.815 ms |

合并实际呈现后，历史、矩阵和设置滚轮的两个配对批次均在相对 p95 门槛内。常速换 PID 恢复在追加批仍有实际呈现退化，首批方向相反。窄屏与换 PID 整组的完整掉帧比例由独立的计划帧分类计算，实际提交的 p95 算法不改变该结论。

版本历史追加轮每次实际重开恰有一帧，两端均为 5 帧。前态含 7 项呈现 Reporter，候选 10 项。候选第 2 次的 395 与 396 关联同一个 `display_trace_id`，同在标记后 16.703 ms 提交、33.682 ms 呈现。较早 Reporter 为 27.519 ms，`DrawFrame` 396 对应的 Reporter 为 20.786 ms。追加轮原生输入总 p95 同时为 34.318→28.333 ms。 [追加原始轨迹](final-repeat/4x/after/version-reopen-4x-2.json.gz) · [首轮对账](final/version-reopen-display-presentations.json) · [追加对账](final-repeat/4x/version-reopen-display-presentations.json) · [原生输入](final-repeat/4x/comparison.json)

窄屏脚本把 `/goals` 冷启动和第一次目标筛选的真实点击都计入 `goal-filter-open`。两轮候选在点击前各有两次规划空间 GET，前态为 0。追加批 click 前完整掉帧 0/0/0/1/0→1/2/1/1/0，click 后 4/3/4/3/4→4/3/3/4/4。首轮则主要来自 click 后，4/5/5/4/5→8/7/8/8/8。首轮候选 click 返回后的第一个 `ProxyMain::BeginMainFrame` 消耗 26.819–34.517 ms 墙钟、22.312–28.022 ms 线程 CPU，前态为 4.336–5.688 ms 墙钟，追加两端为 3.123–4.356 ms 墙钟。在首轮候选，主要耗时位于 Chromium `AnimationFrame::Render` 开始到 `pointerout` 之间，已采集类别不足以归到具体应用函数。 [首轮候选典型轨迹](final/after/narrow-date-filter-4x-3.json.gz) · [追加候选典型轨迹](final-repeat/4x/after/narrow-date-filter-4x-3.json.gz) · [首轮对账](final/narrow-date-filter-display-presentations.json) · [追加对账](final-repeat/4x/narrow-date-filter-display-presentations.json)

从主工作树重算追加轮历史。首轮路径分别是 `quiet/before` 与 `final/after`。

```sh
perf=.scratch/site-experience-motion/assets/performance/acceptance-13
python3 "$perf/compare-presentations.py" \
  "$perf/final-repeat/4x/before" "$perf/final-repeat/4x/after" \
  version-reopen 4x scenario versions-reopen
```

[首轮矩阵](final/schedule-motion-display-presentations.json) · [追加矩阵](final-repeat/4x/schedule-motion-display-presentations.json) · [首轮设置](final/settings-anchor-display-presentations.json) · [追加设置](final-repeat/4x/settings-anchor-display-presentations.json) · [首轮常速换 PID](final/disconnect-readback-display-presentations.json) · [追加常速换 PID](final-repeat/1x/disconnect-readback-display-presentations.json)
