# 01: 整理 Maven 配置与版本声明

**What to build:** 维护者可以直接审阅依赖、插件及其版本，并从干净工作目录构建 S1 后端。

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] 按已确认的 POM 样例展开 XML 子元素并统一缩进。
- [x] 显式依赖、插件和注解处理器版本由 properties 集中管理，共用版本只声明一次。项目版本使用 revision，Spring Boot 父 POM 版本保留字面值，BOM 托管的依赖继续继承版本。
- [x] 对照调整前后的有效 POM，核对解析出的版本和生成配置。保留现阶段业务 Controller 仍使用的生成接口。
- [x] 从干净产物执行模型生成、编译和现有后端测试并记录结果。

## Comments

对照排版样例展开了 POM。使用 JDK 25 分别在原 POM 和保留生成接口、仅迁移版本与排版的 POM 上执行 Maven help:effective-pom 与 clean test。有效 POM 的差异仅为新增的版本 properties；依赖、插件、注解处理器和生成配置解析相同，两次均通过 11 个测试。
