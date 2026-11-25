# 02: 复现并处理 `INVALID_SERVICE_RESPONSE`

**What to build:** 定位本轮 Goal Planning 遇到的 `INVALID_SERVICE_RESPONSE`。让用户能根据准确的错误与恢复条件继续。

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] 尽可能取得失败工具、脱敏响应、实际 MCP 入口及服务版本，在隔离实例建立可重复的复现。
- [ ] 根据证据区分通用响应校验失败、作息字段兼容性和写入响应不明。对已确认的根因修复后复跑原场景及相应回归。
- [ ] MCP stdio 和服务端证据表明，失败读取不会被解释为对象不存在或已核实。涉及写入时按能确认的结果准确反馈。
- [ ] 若原始证据不足，记录缺失项、影响及恢复条件。将原始事件的根因标为未验证，并分别记录可复现的同名错误及其回归结果。

原始需求 10。 [规格](../spec.md)
