# 09: Controller 统一使用 `@Operation` 注解样式

**What to build:** 所有 Controller 按约定样式改写：类上声明 `/api` 前缀；方法依次为 `@Operation(summary, description)`、只写路径的专用映射注解、需要时的 `@ResponseStatus`；每个参数单独一行，参数上的校验与绑定注解保持不变；方法签名后空一行再写方法体。`summary` 与 `description` 取自契约文档对应 operation 的同名字段，没有 `description` 的只写 `summary`。只引入并锁定 `swagger-annotations`，不引入 springdoc。HTTP 行为不变，包括请求与响应的媒体类型。

**Blocked by:** 08

**Status:** ready-for-agent

- [ ] 所有 Controller 方法符合样式，不再出现 `@RequestMapping(method = ...)` 与 `produces`/`consumes`
- [ ] 每个方法的 `@Operation` 文案与契约文档一致
- [ ] Contract Test 全部通过，基线无差异
