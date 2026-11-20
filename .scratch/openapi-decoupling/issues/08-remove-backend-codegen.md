# 08: 移除后端代码生成和契约校验

**What to build:** 后端构建不再运行 openapi-generator，生成模型包与 `Result<T>` 映射配置随之删除；Contract Test 删除契约校验与 `openapi-request-validator-mockmvc` 依赖，其余 HTTP 行为断言保留。契约文件不再被后端编译、启动或测试读取，也不再复制到 classpath。

**Blocked by:** 03, 05, 06, 07

**Status:** resolved

- [x] 后端构建配置中不存在 openapi-generator 与契约资源复制
- [x] 临时移走契约文件后 `mvn verify` 通过，验证后恢复
- [x] Contract Test 行为断言基线无差异

## Comments

2026-11-20 验收通过。

- Maven 已移除 `openapi-generator-maven-plugin`、`Result<T>` 生成映射、契约资源复制和 `openapi-request-validator-mockmvc`。保留处理可空字段三态的 `jackson-databind-nullable`。
- 改动前临时移走 `docs/contracts/openapi.yaml` 后，生成阶段报 `Unable to read location`。改动后在文件仍缺席的工作树内用 JDK 25 运行 `mvn -B -o clean verify`，13 个测试全部通过。Spotless 与 p3c 按工单 02 的配置报告存量问题，工单 11 启用门禁。
- 新构建的 JAR 不含 `openapi.yaml` 与 `com.planloom.generated`，并在契约缺席时通过 `setup_http.py` 的真实进程 HTTP 快照。验证后恢复契约文件并核对内容无差异。
- 四套 Contract Test 共 12 项 HTTP 测试全部通过，外部快照文件与内联预期均无改动。测试只删去契约校验及其初始化和适配代码，保留原来的请求和观察项。
