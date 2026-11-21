# 主 Skill 负向用例的原生会话证据

执行 `node local/evals/skill-rollout.ts`。沿用自然语言用例原文、完整世界和固定业务时钟。PT 19 同原用例一样先由 Web 确认当天复盘。两个主 Skill 均复制到隔离会话工作目录，MCP 只连接对应隔离实例。Codex 授权文件须为 `0600`，仅复制到隔离的 `CODEX_HOME`。

Codex CLI 0.169.0 的原生会话记录同时提供三类证据。

- `developer` 消息包含 Skill 清单的名称、描述和相对根目录路径。该条目证明会话可以发现该 Skill。
- 显式 `$goal-planning` 对照在 `response_item/message/user` 中有独立的 `<skill>` 正文。系统提供的当前 Skill 清单和用户提到 Skill 名称是不同事件。
- 通过终端读取 Plan Tomorrow 或 Review Scheduler 的对照，在 `response_item/custom_tool_call_output` 中返回对应正文。它与 `<skill>` 注入出现在不同字段。

正文标记从当前版本的 `SKILL.md` 原文提取，跳过头部元数据和标题。读取原生 `sessions` 内与 `thread.started` 同 ID 的 rollout，逐例确认原始请求、会话完成以及两个主 Skill 的可发现性。负向用例允许只读业务调用。固定期望记录 Skill 正文标记与写入尝试，原生记录、公开转录和授权副本均随隔离目录清理，只保留去敏投影。原有业务快照继续核对实际答复和业务状态。

该观测覆盖 Codex 0.169.0 原生会话中记录的正文注入和工具返回，包括普通读取与显式选用。结论限于已记录的内容，无法观察模型推理或只依据名称及描述做出的判断。
