# 08: 移除后端代码生成和契约校验

**What to build:** 后端构建不再运行 openapi-generator，生成模型包与 `Result<T>` 映射配置随之删除；Contract Test 删除契约校验与 `openapi-request-validator-mockmvc` 依赖，其余 HTTP 行为断言保留。契约文件不再被后端编译、启动或测试读取，也不再复制到 classpath。

**Blocked by:** 03, 05, 06, 07

**Status:** ready-for-agent

- [ ] 后端构建配置中不存在 openapi-generator 与契约资源复制
- [ ] 临时移走契约文件后 `mvn verify` 通过，验证后恢复
- [ ] Contract Test 行为断言基线无差异
