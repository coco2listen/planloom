# 工单 13 同条件轨迹

使用同一 Apple M5 Pro、Mac17,9、macOS 27.2.1 (26B131)、交流供电、120 Hz 内置显示模式、Chromium 159.0.8154.6，锁定 Playwright 1.65.1。两个端点均使用相同真实 HTTP、SQLite 夹具、时间、视口、DPR、字体及截图关闭。每组 1 次暖机、5 次测量，常速和固定 4× CPU 分列。首开冷页的前置元数据来自 about:blank，实际到达业务页后等待字体就绪和页面可用。 [冻结环境](../environment-before.txt) · [首轮候选环境](environment-after.txt) · [最初两包哈希](jars.sha256)

首轮正式候选是 `f6508b53`。after 132 项通过（22 次暖机、110 个原始 gzip trace 与样本），各组参数匹配，逐组 5/5，未丢失帧分类。冻结前态采样期间有其他构建和无头测试。首轮冷启动、窄屏、统计、发布、待确认、作息等触发复测线索。独立复审发现的交互修复进入新的候选后，以同样脚本分别采候选和有波动的冻结组。 [冻结原始样本](../before/) · [首轮候选原始样本](after/) · [冻结逐次汇总](../before-summary.json) · [候选逐次汇总](after-summary.json) · [逐场景及共同步骤比较](initial-comparison.json)

## 指标与边界

- 按 `PipelineReporter` 保存活跃帧的呈现流水线耗时 p50/p95 和 Chromium 分支的呈现、部分呈现、丢弃、无更新。Chromium 的 GPU 提交至系统呈现可跨 VSync，多条流水线可并行并共享一帧号。在 120 Hz 上以 8.333 ms 为一帧。局部连续动作另保存同一页面 renderer 的相邻 `DrawFrame` 间隔和按源、图层、帧号合并的分类、连续完整掉帧。Draw 间隔仅在两个相邻序号均有 Draw 记录时采样，掉帧及部分呈现另外计算。流水线耗时和相邻绘制节奏在报告并列。 [Chrome 帧流水线](https://chromium.googlesource.com/chromium/src.git/+/main/docs/life_of_a_frame.md) · [Chrome DevTools FramesHandler](https://raw.githubusercontent.com/ChromeDevTools/devtools-frontend/main/front_end/models/trace/handlers/FramesHandler.ts) · [汇总脚本](../summarize.py) · [绘制节奏脚本](cadence.py)
- `EventTiming` 分列等待、处理、呈现和总时长。没有交互记录的冷开组单独保留空值。脚本计时另外记录输入至 DOM 可观察反馈及其两个 rAF，回执、自然网络和换 PID 分段均保留。作息接管分段含多次模拟位移，适用局部输入门槛时用单个输入到呈现。布局与绘制次数、耗时、长任务、受影响节点、窗口变动和滚动位置可从逐样本汇总、差异记录及原 trace 反查。 [Chrome DevTools Performance](https://developer.chrome.com/docs/devtools/performance/reference/) · [采集脚本](../capture.spec.ts)
- 归档旧版列表没有撤销，单列其普通反向操作。丢回执旧版以读回后原键重放收敛，候选可自动核实。等到待核实按钮或正式计划到达的同名分段存在不同终点。整段和分叉步骤保留描述，按两端真正共同的输入和终点判定相对回归。重启耗时和网络回执另列。 [可比性记录](../README.md) · [初始比较](initial-comparison.json)
- 旧候选设置断线曾同时插入四个缓存提示，1440 下数据区向上 50 px，390 下 72 px。修复后两宽均为 0，定位和焦点保持，不靠动画复位。浏览器布局探针、实际页面截图和最终帧轨迹分别留证。 [真实断线位移红灯](../../acceptance/13/settings-red.log) · [断线 DOM 几何](settings-geometry-before.json) · [修复后的设置复验](../../acceptance/14/interaction-advisor-settings-candidate.log)

## 无并行构建的配对复测

`26a3b34a` 轮对前态 14 组和该候选全部 22 组重新采样。其余前态组沿用第三步冻结样本，在表中标注。常速冷开流水线 p95 26.376→26.333 ms，390 日期切换与筛选 23.109→20.718 ms、掉帧 0→0，统计 28.346→28.766 ms、掉帧持平。真实换 PID 的设置意外偏移 0.27858→0。中间候选的原始常速 55 份均可分析，4× 有一份丢回执因等待短暂手动入口超时，无稳定标记，原始失败保留。 [两端环境和时间窗](quiet/environment.txt) · [逐次及中位数表](quiet/metrics.md) · [常速原始对账](quiet/comparison-1x.json) · [4× 全量日志](quiet/after-4x.log) · [当时字节一致的采集源](quiet/capture.source.ts)

发布回执单独拆分。本轮候选和冻结各取得常速、4× 的 5 份。共同的 Enter→可见提交忙态及请求发出段，常速流水线 p95 20.018→12.477 ms，掉帧均为 0，`EventTiming` 总 p95 26.54→28.02 ms。4× 同段 20.493→28.232 ms，原生输入总 p95 28.755→28.99 ms，候选多了核对规划空间的真实 HTTP。两端收到网络失败后，冻结版需要读取和重放，候选自动核实后进入正式计划。旧候选曾短暂提示读取并展示实际不可用的按钮，现有正式浏览器回归暂扣真正的结果请求复现后已修，修复快照覆盖成功后正式版本及 H1 焦点，失败和原请求未提交的分支有现有回归。 [拆段原始对账](publish-split/comparison.json) · [红灯](../../acceptance/13/publish-busy-red.log) · [修复包 16 项复验](../../acceptance/13/publish-busy-green.log)

4× 的作息相对变化重复触线，流水线 p95 为 27.864→34.305 ms，合并全掉帧比例中位数 12.2%→21.7%。主要在打开格子编辑、填入时间及打开滚轮这一组合段。五次 `selectionchange` 含子任务耗时中位数 0.13→26.88 ms，样式、布局和绘制差异很小。连续拖动本身的常速相邻 `DrawFrame` p95 约 8–10 ms，无连续完整掉帧；同步布局发生在松手打开、点击、输入及弹层内定位的离散事件中。`#document` 记录数量前态 30–35，候选 28–32，Paint 的根裁剪框保留原始记录。 [合并帧与长任务](quiet/after-cadence.json) · [冻结配对帧](quiet/before-cadence.json)

## 归因与修正

| 覆盖 | 观察与修正 | 验证范围 |
| --- | --- | --- |
| SC02–SC04 | 作息选区和焦点直接写入原会话存储，避免每个光标改变触发周矩阵重渲染。滚轮复用未变选项，键盘接管只开始最后一次吸附。 | 选区修正的 16 项浏览器回归通过。第二份诊断包 4× p95 28.230→28.922 ms，合并全掉帧中位数 12.50%→13.75%；打开滚轮 30.43%→30.43%，连续手势的失捕获和键盘接管两端中位数均为 0。两端各 5 份原始轨迹。 [选区复验](schedule-focus/browser.log) · [滚轮对账](schedule-wheel/paired/comparison.json) · [合并帧](schedule-wheel/paired/after-cadence.json) |
| SH02、DY01 | 4× 的前一天和后一天相对退化，实际记录到原候选额外的 React 提交。路由核实状态改在子树提交前更新，从查询缓存读取核实时间戳；仍真实请求 health 并验证 PID。 | 第一次试验全段流水线比原 quiet 轮下降了掉帧增量，合并帧仍有 +5.12 个百分点。两种切日步骤各有 5 次候选实测跌帧。 [首次配对](route-confirmation/paired/comparison.json) · [首次合并帧](route-confirmation/paired/after-cadence.json) |
| DY05、EX01 | 正常发布进入 20 项正式计划的 4× 任务，在完成 GET 后开始；标题聚焦及同地址 history 清理发生在尾段。列表、轨道和可用时段重复构建对应时区格式化器，修正为复用同选项。 | 前一候选两轮 10／10 最大任务内发生新标题聚焦，聚焦后的任务还运行 13.6–15.3 ms。保留原一次性聚焦状态语义。 [普通发布阶段对账](route-confirmation/paired/comparison.json) · [原始任务](route-confirmation/paired/after-cadence.json) |
| DY06 | 版本历史首开有过 4× 单轮退化。原始两出两进共两次 GET，界面源码不变，负载不同的复采方向相反。 | 早轮合并掉帧 20.8%→20.8%；`26a3b34a` quiet 4.3%→14.9%；新诊断包 18.18%→0 的中位数，未在同一分段重复。原轨迹保留。 [新配对](route-confirmation/paired/comparison.json) · [原 quiet](quiet/comparison.json) |

`f132cf96` 从清理 Maven 构建目录开始打包。该包的 4× 重点复采中，窄屏组合 p95 41.468→45.041 ms，合并全掉帧 23.53%→23.68%；常规发布、计时与复盘的组合 p95 45.760→45.345 ms，合并全掉帧 33.33%→25.40%。打开常规正式计划的长任务从前一候选五次约 59–61 ms，变为两次 50.3–50.7 ms，冻结前态有一次 50.4 ms。作息组合流水线 p95 28.582→28.430 ms，合并全掉帧 13.10%→15.19%，较前一轮只差 0.09 个百分点触线，列入最终批复核。 [重点复采与环境](clean-focused/comparison.json) · [前态合并帧](clean-focused/before-cadence.json) · [候选合并帧](clean-focused/after-cadence.json)

`46d1b45d` 的一次增量发行包额外携带一个未引用的旧 JS 资源，服务欢迎页引用的 JS、CSS 和其他 ZIP 条目与当轮通过 `npm run verify` 的 JAR 一致。该历史差异留存双哈希。最终 `44e2912e` 于独立复核修正路由同一健康回执的判断后清理重建。 [旧轮哈希](verify-and-release-busy.sha256) · [最终候选打包日志](../../acceptance/13/release-final-path-build.log)

## 最终候选 `44e2912e`

最终 JAR SHA-256 `37e76768d652aad6ed6ad1eaec1c661961d1f9cc3658b794172b9dcc6faedc51`。11 个场景、22 组各有 5 份，132 个运行含暖机悉数通过。没有缺失标记、丢失轨迹事件或夹具参数不匹配。合计另采发布分段两端 20 份。所有样本与对照可回查实际入参、渲染帧、网络回执、长任务子事件、样式、布局、绘制和偏移节点。 [最终环境](final/environment.txt) · [最终各组表](final/metrics.md) · [逐次指标及对照](final/comparison.json) · [合并完整掉帧](final/cadence-comparison.json) · [原始轨迹](final/after/) · [共同段样本](final-publish-split/comparison.json)

- 常速绝对指标通过。120 Hz 的两帧预算为 16.667 ms，作息相邻绘制 p95 9.689 ms，所有常速样本最长连续完整掉帧低于两帧，作息为 0。具有可用 `EventTiming` 的场景最大分组总 p95 为 35.591 ms，常速没有大于 50 ms 的主线程任务。作息离散打开及输入仍有少量同步布局，连续滚轮失捕获和键盘接管阶段没有脚本内同步布局。最终报告的 22 组候选意外偏移分数均为 0。 [各次画帧、同步布局和长任务](final/after-cadence.json) · [逐次 DOM、读取和 PID](final/after-summary.json)
- 丢回执共同段仅从 Enter 到忙态呈现，实际 POST 到达单列。常速流水线 p95 19.542→12.440 ms，原生输入总 p95 20.646→20.897 ms。4× 为 26.994→27.251 ms 和 29.705→29.652 ms。两档的完整掉帧均为 0。候选自动核实到正式计划常速受控端到端 p95 为 83.4 ms；对应冻结版仍需手动读取和同键重放，两个终点分开记录。 [各步比较](final-publish-split/comparison.json) · [各步合并帧](final-publish-split/cadence-comparison.json)
- 最终首轮的相对信号按同一候选追加两端五次。常速主要为真实重启后的读回、统计及版本历史，窄屏完整掉帧为 0、流水线 p95 23.109→27.381 ms。4× 窄屏组合合并全掉帧 23.53%→29.41%，设置滚动 0→33.33%，作息组合 12.20%→14.29%，版本历史 0→10.00%。4× 绝对耗时单列诊断，复现的相对退化按规格阻断。 [首轮信号与每次取样](final/comparison.json) · [合并帧样本与分母](final/cadence-comparison.json) · [相对规则](../../../spec.md#验收与性能)

## 最终相对门槛复测

`44e2912e` 原包的八个场景／倍率各追加两端 5 份，共 80 份有效轨迹。一个前态历史常速短样本从两份额外取样中补齐，旧短样本、原汇总及替换索引保留。独立 profile、120 Hz、交流供电和前台条件与前批一致。 [常速逐次数据](final-repeat/1x/comparison-reconciled.json) · [常速合并帧](final-repeat/1x/cadence-comparison-reconciled.json) · [4× 逐次数据](final-repeat/4x/comparison.json) · [4× 合并帧](final-repeat/4x/cadence-comparison.json) · [短样本替换](final-repeat/1x/replacement.json)

| 可比操作 | 首轮前态→候选 | 追加前态→候选 | 结果 |
| --- | --- | --- | --- |
| 常速换 PID 读回，完整掉帧中位数 | 7.14%→10.71% | 6.82%→13.33% | 超出 +2 个百分点。追加合并总量 15/214→16/137（7.01%→11.68%）。断线显示增加约 4 个百分点，恢复段活跃帧减少。恢复段流水线 p95 20.685→31.298 ms、20.532→26.234 ms；独立重启耗时中位数约 2.31 s 持平。无 >50 ms 任务及意外偏移，稳定数据区保持位置。 |
| 4× 窄屏切日与筛选，完整掉帧中位数 | 23.53%→29.41% | 15.15%→18.75% | 超出 +2 个百分点。打开目标筛选 33.33%→44.44%、28.57%→33.33%，是可重复增量。追加切日前后的流水线 p95 已在相对预算内。 |
| 4× 作息矩阵，拖选至打开编辑器流水线 p95 | 41.319→48.763 ms | 38.542→44.547 ms | 共同操作段超过 10% 和 4 ms。追加的作息整组 p95 25.578→27.785 ms，全掉帧 10.13%→10.81%，单独的滚轮键盘接管中位数为 0。 |
| 4× 设置，轮滚接管流水线 p95 | 26.058→41.594 ms | 20.710→26.184 ms | 共同操作段超过 10% 和 4 ms。整组在追加轮恢复到 28.626→28.596 ms，全掉帧 11.11%→12.50%。滚动锚点和候选意外偏移均为 0。 |
| 4× 版本历史，重开流水线 p95 | 18.962→27.993 ms | 19.936→27.182 ms | 共同操作段超过 10% 和 4 ms。追加整组 p95 34.109→28.863 ms，全掉帧 18.18%→11.11%，首次打开的退化未重现。 |

常速窄屏的流水线 p95 20.712→20.818 ms、全掉帧 0→0，版本历史首轮的全掉帧中位数退化未重现。统计的原始掉帧 14.286%→22.222%，合并同一计划帧的不同 Chromium 分支后，两端追加样本均为 0 次完整掉帧。原始分类、同一帧中的部分呈现及各次实际分母在两个汇总中保留。 [两种分类的重算脚本](compare-cadence.py) · [常速原始数据](final-repeat/1x/comparison-reconciled.json) · [最终首轮数据](final/after-summary.json)

相对性能门槛未通过。两个整组和三个共同操作段的重复信号均保留，工单 13、14 保持待收口。精确候选的常规回归、独立复验和实机覆盖在对应验收页登记。 [工单 13](../../../issues/13-browser-and-performance.md) · [工单 14](../../../issues/14-independent-review.md)

### 设置滚轮的原生事件与呈现归属

`settings-user-scroll:input` 在脚本移动指针和发出滚轮动作前写入。用该标记所在 renderer 主线程的 `EventDispatch`（`args.data.type == "wheel"`）确定原生滚轮时间，再按 `PipelineReporter.args.frame_reporter` 中的 `surface_frame_trace_id` 和 `display_trace_id` 关联 `Graphics.Pipeline` 的提交和聚合。在首轮候选第 3 份样本中，页面图层 4 的序号 384 于帧开始后 0.088 ms 提交，0.407 ms 时对应 surface 已进入首次显示聚合。相同 surface 的 45.700 ms 报告关联的后续显示聚合包含两个不同的 surface。首轮五份候选最慢分支均在原生滚轮分发前 0.3–1.1 ms 起帧。匹配实际提交和呈现的流水线 p95 中位数为首轮 25.868→28.229 ms、追加 20.716→20.644 ms。原始报告及两轮样本均保留。 [滚轮原样本](final/after/settings-anchor-4x-3.json.gz) · [实际呈现归并脚本](compare-presentations.py) · [追加两端原样本](final-repeat/4x/)

首轮候选五份与滚轮分发同任务的 `ProxyMain::BeginMainFrame` 为 28.5–29.6 ms。滚轮回调退出后至后续指针事件间约 22 ms 没有更细轨迹。追加轮该任务为 4.81–5.33 ms；原生 `scroll` 回调为前态 1.80–2.57 ms、候选 1.35–2.48 ms。两端的 `scroll` 回调都记录了同步布局。设置页随后把接管后的分类判断改为使用观察器保存的文档区块坐标，原显式锚定仍按实时几何判定。复采时核对滚轮和分类焦点、锚定和位移，及新的 `scroll` 回调是否仍有同步布局。 [前态第 3 份轨迹](final-repeat/4x/before/settings-anchor-4x-3.json.gz) · [候选第 3 份轨迹](final-repeat/4x/after/settings-anchor-4x-3.json.gz)

### 第五步候选的作息拖动常速等待

第五步第 3 轮候选五份都在拖动开始 44–46 ms 出现一帧完整掉帧，松手在约 60 ms 之后。以同一 `mousemove` 的 `y=540` 定位 renderer 主线程 `ProxyMain::BeginMainFrame`。Chrome trace 的 `dur` 与 `tdur` 分别记录经过时间和线程运行时间。候选五份的任务为 18.568–20.511 ms 经过时间、1.141–1.681 ms 线程运行时间。前态第 4、5 份在同一步出现 24.396、19.679 ms 的等待，线程运行分别为 1.189、1.180 ms，前态前三份的任务经过时间为 0.359–0.624 ms。候选的 `mousemove` 返回到绘制之间有 17.820–19.799 ms 经过时间，线程运行 0.573–1.051 ms。此前冻结候选 `44e2912e` 五份在同一步均短于 1 ms。这一轮确认旧版也会出现同一处等待，并将原因范围收窄到 renderer 主线程没有运行的区间。原始掉帧样本保持计入。 [第五步第 3 轮前态](step15-current/1x/before/) · [第五步第 3 轮候选](step15-current/1x/after/) · [原冻结候选](final/after/)

发行演练批的两端再各复采五次，同一鼠标位置两边均为 5/5 复现。前态为 17.628–19.762 ms 经过时间、1.071–1.202 ms 线程运行时间，候选为 18.357–20.111 ms、1.188–1.414 ms。十份均有恰好一帧完整掉帧。作息全程完整掉帧中位数两端均为 2.083%，矩阵共同步骤为 11.111%→12.500%，在相对预算内。 [演练批对照](step15-release-candidate/1x/cadence-comparison.json) · [演练批两端轨迹](step15-release-candidate/1x/)

## 复现

从原工作树执行。以下命令复现归档的前台采集，会打开 Chrome for Testing 窗口。先预留桌面和空闲采样时段。每端 1 次暖机和 5 次原始样本，输出路径可改为新目录以保留本轮。以下 JAR 是验收时的同包文件，环境清单中有提交、JDK、包哈希和采集选项。

```sh
perf="$PWD/.scratch/site-experience-motion/assets/performance/acceptance-13"
jar=/Users/silas/workspace/planloom-site-experience-integration/dist/Planloom-0.0.1/server.jar
export PLANLOOM_TRACE_HEADED=1
zsh "$perf/collect-final.zsh" "$jar" 44e2912eade831ae0c81bc73ea9ad6d2e7dd873f "$perf/final-reproduce"
zsh "$perf/collect-publish-split.zsh" "$jar" "$perf/publish-reproduce"
PLANLOOM_TRACE_FILTER='disconnect-readback|narrow-date-filter|stats-switch|version-reopen' PLANLOOM_TRACE_RATES=1 \
  zsh "$perf/collect-focused.zsh" "$jar" "$perf/repeat-reproduce/1x"
PLANLOOM_TRACE_FILTER='narrow-date-filter|settings-anchor|schedule-motion|version-reopen' PLANLOOM_TRACE_RATES=4 \
  zsh "$perf/collect-focused.zsh" "$jar" "$perf/repeat-reproduce/4x"
```
