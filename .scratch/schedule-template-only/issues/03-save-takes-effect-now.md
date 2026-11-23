# 03: 模板保存一律从保存时刻生效

**What to build:** 用户保存基础模板后立即生效，不再被询问今天剩余时间；今天已有例外时例外仍优先。见 [spec](../spec.md) 用户故事 6–8。

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] 保存模板的请求不再接受今天剩余时间，带该字段返回 400；相应枚举删除
- [ ] 作息页去掉「今天剩余时间」确认弹窗与「今天剩余时间仍按旧作息」提示
- [ ] 旧数据中尚未生效的「保持旧作息」模板版本仍按生效时刻切换，日界重算与停用标签检查不变
- [ ] 所有测试与调用方的请求数据去掉该字段；服务端契约测试与受影响的浏览器测试期望已检查并更新

## Comments

### 后端验证

- `ScheduleContractTest` 的 HTTP 期望覆盖带 `todayRemaining` 的请求返回 `400 VALIDATION_FAILED`，新请求从保存时刻生效、保留已过去的时段，且当天作息例外继续优先。
- 测试用既有模板版本行复原旧版延迟生效数据，确认有效作息按切换时刻解析、修改日界后重算切换时刻、待生效版本仍阻止停用其引用的活动标签。
- JDK 25 下执行 `./mvnw -Dtest=ScheduleContractTest,WelcomeContractTest,ExecutionContractTest verify`，21 个测试通过。
