# 11: 格式化、警告修复与门禁正式启用

**What to build:** 后端代码按阿里巴巴格式化配置统一格式：单行不超过 120 列，长调用与长签名按完整实参换行，Service 接口方法之间空行分隔，通配符导入改为显式导入。弃用 API 换成替代写法（`HttpStatus.UNPROCESSABLE_CONTENT`、`JsonNode.asString()`）；“可能为 null”的警告逐条确认，真实风险修代码，确定不为 null 的改写为编译器能识别的写法；`-Xlint:all` 与 p3c 报出的其余问题修复。最后把 Spotless check 与 p3c-pmd check 改为不通过即阻断 `verify`。

**Blocked by:** 02, 10

**Status:** ready-for-agent

- [ ] `mvn verify` 在门禁阻断模式下通过，无 `-Xlint` 警告
- [ ] 用 02 的 ECJ 命令复查，结果中只剩逐条说明了原因的条目，与基线的对比记录在本工单 `## Comments` 中
- [ ] 后端全量测试通过，Contract Test 基线无差异
