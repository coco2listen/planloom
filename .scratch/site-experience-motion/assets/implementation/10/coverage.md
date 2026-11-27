# 10 设置调整和服务恢复验收

项目 worktree `planloom-site-experience-10`。采用 JDK 25 打包 JAR，仓库固定 Chromium、固定业务时钟、隔离 `PLANLOOM_HOME` 和 SQLite。设置场景使用真实浏览器交互、真实服务与隔离安装器。临时扣留请求用于控制响应顺序，真正换 PID 和规划空间未伪造。真实客户端新会话、Finder 及物理触屏由其他阶段验证。

## 工单覆盖

| 责任 | 证据和状态 | 适用边界 |
| --- | --- | --- |
| SH04 和 SE07 | `workspace-recovery.spec.ts` 在 390×844 从阶段成果证明输入文字和链接，通过键盘得到 `[6,8]`。同 PID 断线、数据库降级及同空间新 PID 初始 welcome 读回均保留原 DOM、输入、焦点和选区。待核实期间禁保存并播报，相关业务 GET 为 0，核实后真实 GET 成功，根溢出 0。`workspace-availability.spec.ts` 测同 PID 数据库恢复、数据设置待处理与两种顶栏状态。`shell-narrow-layout.spec.ts` 测历史新入口降级时进数据设置，避免把旧缓存当作本次已正常打开的页面。 | 已显示的业务上下文才续留。主动换入口需核对其健康状态，额外的健康请求开销可纳入 13 的正式轨迹。连接恢复后不会替用户提交旧输入。 |
| SH04 和 SE07 跨空间 | 隔离真实新 JVM 与新 SQLite 同端口，原页 GET/HEAD 暂扣；旧任务表单仍显示已连接时键盘提交。旧包为 201，独立读取新库得到旧草稿任务。新包按原 PID 头返回 409 `SERVICE_PROCESS_CHANGED`，新库无任务。释放读回后可进入新空间任务并打开空白表单。`schedule-direct-edit.spec.ts` 和 `execution-in-progress.spec.ts` 核对原空间的隔离续稿。 | 数据库路径用于区分受支持的空间切换，任意外部用文件覆盖同一路径不构成受支持的空间切换。 |
| SC05 | `schedule-visual.spec.ts` 涵盖恢复内置标签同名冲突，修改颜色同时保留外部并发改名，按标签 ID 回到改名后的编辑按钮，停用引用阻断定位星期六格子并可打开受引用业务日。写入回填按版本保留较新标签。 | 活动标签沿用已有原键重试和读回。 |
| SC06 | `schedule-preferences.spec.ts` 提交不同设置组、校验、两组冲突、只保存仍适用的局部字段、按原键区分复习间隔是否已提交、另一组不补写及读回失败后已确认值仍可见。已提交的组通过只读原回执收敛，未提交的原键原体才可手动重试。 | 物理触点及减动态的开关呈现由 12、13 验证。 |
| SE01 和 B09 | `settings-sections.spec.ts` 覆盖四区、别名深链、加载/错误/重试和键盘焦点。B09 测 735→390 延迟上方 AI 区后数据标题位移 0、根溢出 0，滚轮可滚回、键盘 Home 归零、指针可重新聚焦数据。`welcome.spec.ts` 覆盖设置返回引导。 | 原始 B09 JSON 复测数据标题保持 589 px、滚轮后 829 px，整页高度与 `scrollY` 各比原记录多 2 px，未更新原快照。新 Expect Test 以实际相对位移和接管判定。 |
| SE02 | `business-day-settings.spec.ts` 覆盖立即、待生效、取消与替换、受影响日期、整点兼容、版本/断线读回。真实外端同值时原回执为空，确认键/载荷原样重试得到 409，保持原草稿及重试焦点。真实 HTTP 三组校验原键、异体 422 及 MCP 渠道 403。 | 日界变更既有授权与生效规则保留。 |
| SE03 和 SE04 | `integrations.spec.ts`、`integration-claude.spec.ts` 真实隔离项目、发布夹具和安装器，两个客户端单项/全部/重装、旧目录响应抑制、未知与失败、保留项目现有配置、待信任的 UI 与实际产物分离。 | 隔离夹具的 CLI 行为与配置有证据，真实原生客户端项目加载在 11/13。 |
| SE05 | `runtime-settings.spec.ts` 的启动方式与运行状态独立、键盘变更、未知/无法识别、权限错误/启动器失败/超时、日志复制、读回不盲写。 | Runtime 浏览器用例的故障用隔离注入，真实受管进程用生产 profile 的临时 launchd 作业另测。 |
| SE06 | `settings-visual.spec.ts` 数据徽章、路径校验、无效/非空、完整删除路径、取消与失败重启入口。Java `PlanningSpaceStartupTest` 跑隔离迁移、旧文件保留及清理失败，`workspace_startup.py` 另用打包生产 profile 和真实临时 launchd 作业。 | 不操作任何真实安装或用户规划空间。 |
| WE01、LO01、LO03 联验 | 引导的设置项按安装读回进度、同客户端 MCP/Skill 配对、旧记录及数据降级；临时受管进程和真实隔离项目安装器。 | Finder、原生客户端实际打开项目及发行组合归 11/13。 |

## 红绿证据

- `workspace-red-replay.log` 保留阶段内草稿因同 PID 数据库降级离页、真实新 PID 时原 DOM 卸载的前态。具体状态在 `workspace-red-replay/` 的实际 JSON。
- `business-red.log` 记录外端同值误把原草稿关闭。`prefs-red.log` 记录已提交复习间隔仍重复发送和未提交时缺少原回执。`tag-focus-red.log` 记录版本与颜色正确但焦点回浮层容器。
- 旧 PID 在真实新 SQLite 写入的独立红灯和两次通过证据由主 agent 归档到 `pre-health/`。仓库内版本再验证失败原因、保留原输入和新空间空白输入。
- `guard-runtime.log` 的 30 项全过。设置、AI 真实安装器、启动方式、数据恢复和欢迎入口均在 `guard-candidate.jar` 运行。同包已通过 `mvn test`；最新包与 `mvn verify` 见交付记录。

## 复跑

```sh
npm run build -w web
export JAVA_HOME="$(/usr/libexec/java_home -v 25)"
export PATH="$JAVA_HOME/bin:$PATH"
mvn -f server/pom.xml -DskipTests clean package
export PLANLOOM_TEST_JAR="$PWD/server/target/planloom-0.0.1.jar"
node_modules/.bin/playwright test --config=web/playwright.config.ts --update-snapshots=none \
  'workspace-recovery.spec.ts$' 'workspace-availability.spec.ts$' 'shell-narrow-layout.spec.ts$' \
  'business-day-settings.spec.ts$' 'schedule-preferences.spec.ts$' 'settings-sections.spec.ts$' \
  'schedule-visual.spec.ts$' 'request-protection.spec.ts$' 'settings-visual.spec.ts$' \
  'runtime-settings.spec.ts$' 'integrations.spec.ts$' 'integration-claude.spec.ts$' 'welcome.spec.ts$'
python3 server/src/test/runtime/workspace_startup.py "$JAVA_HOME/bin/java" "$PLANLOOM_TEST_JAR"
```

## 最终记录

- 分支 `coco8talk/site-experience-10`，合入点 `db920602`，相较于行为候选构建仅再同步 Java Javadoc 和可选的 OpenAPI 检查脚本。`anchor-candidate.jar` 的 SHA256 为 `ae38555b0a811a9dd3837efb997238c0ad762b378c9a5aea3a51d54e14fc228d`。Vite、TypeScript、清理后的 Maven 打包通过。
- 最终行为包 29 项全部通过，含同空间恢复、跨空间安全、数据设置、旧入口、锚点、活动标签和偏好。专门的 3 项再次确认跨空间旧 PID 拒绝、两张原顶栏 PNG、历史数据区焦点，三个均通过。`anchor-focused.log`、`anchor-sensitive.log`。
- 相邻发布、计时、作息、归档、执行编辑及 06 正式计划项回执用 `guard-candidate.jar` 共 40/40，`guard-cross.log`。最终行为包进一步调整设置历史入口的锚点恢复、异常时的设置链接与标签和偏好浮层的返回焦点。
- 项目运行方式、AI 集成、设置视觉和欢迎引导 30/30，`guard-runtime.log`。真实临时 launchd 作业的打包生产 profile 快照通过，含建库、升级中断/恢复、受管和非受管重启及搬迁，`managed-process.log`。共享运行环境下启动耗时仅作单次观测。
- JUnit 总计 73/73，其中规划空间启动 14/14。首次 `verify` 唯一阻断为 06 接口 Javadoc，根分支 `a1ea9199` 已补齐并实测 Spotless 与 p3c，10 已同步。OpenAPI 一致性检查通过，185 operations、513 schemas、51 MCP tools，`openapi-check.log`。
- 原 B09 完整历史快照仍因文档高度与滚动坐标多 2 px 有 diff，标题与相对滚动结果一致。见 `settings-anchor-final-raw`，不更新原始记录。较高并发下 04 套件一度采到 360 px 统计首帧溢出 1016 px，29 项复测为 0，09 已另行复现和跟进统计图表。10 的核心验收不依赖该偶发结果。
- 最终行为包关联 08 的目标、阶段成果证明、任务及子任务编辑 16/16，含真实换进程保稿和焦点、放弃后的清理。见 `anchor-editing.log`。
