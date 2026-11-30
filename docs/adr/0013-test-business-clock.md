# 业务当前时刻来自注入的 `Clock`，测试时钟由隔离目录中的文件控制

Skill 与 MCP 评估要求「今天」「明天」、过去日期冻结、到期复习与不完整周期统计可重复，因此后端所有业务当前时刻都来自注入的 `java.time.Clock` bean；只在测试隔离环境中，评估器经 `PLANLOOM_HOME` 下的 `test-clock.json` 把时钟设为固定时刻或从指定时刻起走时，并按步骤显式推进。决定见 [MCP 与 Skill 评估种子数据](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-clarify/issues/53-mcp-eval-seed-data.md) 第一轮 Q2、第二轮 Q4。

- 每次请求只读取一次业务当前时刻并复用（ticket 15 Q19「统一的当前时刻」）；`MetaObjectHandler` 的时间填充、数据库默认值与依赖当前时间的后台业务任务都从同一 `Clock` 采样，不得绕过。
- 文件格式为 `{"mode":"FIXED","instant":…}` 或 `{"mode":"RUNNING","from":…}`；评估器写临时文件后 `rename` 原子替换。`RUNNING` 配置未变化时沿用原运行锚点；切换只允许向前，回拨检查以当前有效业务时刻为准；读取、校验与切换线程安全；文件无效时在业务处理前失败，归为驱动或环境错误，不静默回退到系统时钟。
- 只有设置 `PLANLOOM_HOME` 且使用测试 profile 时才读取该文件；安装版发现该文件或相关变量即拒绝启动。
- 业务时钟不接管雪花 ID（MyBatis-Plus `DefaultIdentifierGenerator` 仍取墙上时间）、评估超时、网络超时与重试等待。

## Considered Options

- 测试 profile 注册 `POST /__test/clock`：契约外多出端点，Redocly、请求防护与 MCP 令牌校验都要为它开例外。
- 每推进一步重启服务并换起点：每步多花数秒，且无法在 Codex 两轮对话之间推进时钟。
- 冻结时钟、不支持走时：运行中计时恒为 0，`created_at` 相同导致排序不确定。
- 不控制时钟、种子按真实日期相对生成：跨日界、月初与周一时结果漂移，不可重复。
