# Planloom 0.1.0 发布说明

Planloom 是在 macOS 上运行的个人规划工具。此版本提供目标与任务管理、作息、日计划、执行记录、复盘和统计，并支持通过 Codex 的 Planloom MCP 和 Skill 协助规划。

## 安装

准备 JDK 25 和 Node.js 24（最低 `24.22.1`）。解开发行归档，在终端运行发行目录内的 `./安装\ Planloom.command`，再以 `"$HOME/.local/bin/planloom" start` 启动服务。默认访问 `http://127.0.0.1:18080`。首次启动自动创建规划空间。完整安装和使用步骤见发行目录内的 `README.md`。

## 从已有版本升级

先查看「设置 → 数据存储」的规划空间位置，停止服务，单独备份整个规划空间。安装新版本后，首次启动会将支持的旧库升级至发行包支持的结构版本。若提示「数据库包含 V1 旧周模板」，升级已暂停。请用原版本读取旧安排，或在设置里另选空目录新建规划空间并保留原库。确认服务正常，并抽查当前任务、计划和执行记录。需要回退时，使用旧程序和与之兼容的升级前备份。已有 AI 集成可以在设置页重新安装，再用新的项目会话核对连接。

复盘随执行事实更新。旧版复盘的确认时刻仍可按原日期查阅。旧版独立记录的估计进度、执行位置和问题仍可按原执行记录查阅。

此版本移除了 HTML 只读快照功能。升级会保留已有文件，包含规划空间中的 `snapshot/planloom-snapshot.html`。

## 旧客户端兼容性

首次引导已退役。旧客户端应移除对 `GET /api/welcome` 和 `POST /api/welcome/complete` 的调用。使用计划项写入结果接口的客户端需处理 `data: null`；处理 HTTP 错误时也应识别 `METHOD_NOT_ALLOWED` 和 `UNSUPPORTED_MEDIA_TYPE`。这些差异已经存在于本次整理所基于的开发版本。Web、MCP 与本地安装器随同一发行包提供。

Web 客户端用 `POST /api/tasks/root` 创建根任务，请求包含至少一个目标的 `attributions`。原 `POST /api/tasks/independent` 已退役。MCP 创建根任务和替换根任务归属也须保留至少一个目标。批量创建时，根任务须明确提交 `attribution`，子任务沿用根任务的归属。

旧客户端应停止调用 `POST /api/days/{businessDate}/review/confirmation`。继续使用 `GET /api/days/{businessDate}/review` 或 MCP 的 `get_day_review` 读取回顾。旧客户端也应移除对响应中 `confirmation` 和 `pendingChecks` 的依赖。有旧确认记录时，响应提供 `historicalConfirmedAt`。执行更新请求应移除 `estimatedProgress`、`executionPosition` 和 `issue`，新内容可以写入执行备注。
