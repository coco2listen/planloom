# 02: 检查工具接入（只报告）、Spring Boot 4.1.3 与 ECJ 基线

**What to build:** 后端开发者运行 `mvn verify` 时能看到 Spotless（阿里巴巴官方 Eclipse 格式化配置，120 列、4 空格）、p3c-pmd 与 `javac -Xlint:all` 的报告，但此阶段不阻断构建。p3c 规则集排除“接口方法不加修饰符”这一条，以保留 Service 接口方法的 `public`。VS Code 用户拉取仓库后得到共享的 `.vscode/settings.json`：格式化配置路径、JDT 检查设置（方法引用产生的 “Null type safety” 误报调低级别，空值分析模式保持 `automatic`）与 import 排除规则，个人偏好不入库。用同版本 ECJ 加 Maven 依赖路径、按 VS Code 相同设置在命令行复现 Problems 列表，按文件与类别统计并记录为基线，同时验证“5K+ 问题主要来自生成代码目录”的推测。Spring Boot 升级到 4.1.3 补丁版。

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] `mvn verify` 输出三类检查报告且构建不因其失败
- [ ] Spring Boot 为 4.1.3，后端全量测试通过
- [ ] ECJ 复现命令可重复执行，基线统计（按文件、按类别）记录在本工单 `## Comments` 中
- [ ] `.vscode/settings.json` 只包含共享配置，VS Code 中方法引用的空值误报不再出现
