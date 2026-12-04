# Planloom 0.1.0 发布说明

Planloom 是在 macOS 上运行的个人规划工具。此版本提供目标与任务管理、作息、日计划、执行记录、复盘和统计，并支持通过 Codex 或 Claude Code 的 Planloom MCP 和 Skill 协助规划。

## 安装

准备 JDK 25 和 Node.js 24（最低 `24.22.1`）。解开发行归档，在终端运行发行目录内的 `./安装\ Planloom.command`，再以 `"$HOME/.local/bin/planloom" start` 启动服务。默认访问 `http://127.0.0.1:18080`。首次启动自动创建规划空间。完整安装和使用步骤见发行目录内的 `README.md`。

## 从已有版本升级

先查看「设置 → 数据存储」的规划空间位置，停止服务，单独备份整个规划空间。安装新版本后，首次启动会将支持的旧库升级至发行包支持的结构版本。若提示「数据库包含 V1 旧周模板」，升级已暂停。请用原版本读取旧安排，或在设置里另选空目录新建规划空间并保留原库。确认服务正常，并抽查目标、任务及其归属、学习与复习、规则、正式计划历史及执行记录。旧版保存的实际投入按发生时的目标归属解释。需要回退时，停止服务并另存升级后的规划空间，再恢复旧程序和与之兼容的升级前备份。已有 AI 集成的项目应在设置页「重新安装」，再用新的项目会话调用 `get_health` 核对连接。

复盘随执行事实更新。旧版复盘的确认时刻仍可按原日期查阅。旧版独立记录的估计进度、执行位置和问题仍可按原执行记录查阅。

此版本将服务、Web、MCP、AI 集成安装器及三项 Skill 作为一套发行。安装器通过随包清单安装 Goal Planning、Routine Setup 和 Plan Tomorrow。Codex 与 Claude Code 使用各自的项目级入口。

此版本移除了 HTML 只读快照功能。升级会保留已有文件，包含规划空间中的 `snapshot/planloom-snapshot.html`。

## 旧客户端兼容性

首次引导已退役。旧客户端应移除对 `GET /api/welcome` 和 `POST /api/welcome/complete` 的调用。客户端处理 HTTP 错误时也应识别 `METHOD_NOT_ALLOWED` 和 `UNSUPPORTED_MEDIA_TYPE`。

客户端应移除 `Idempotency-Key` 和对旧写入回执接口（如 `/api/days/{businessDate}/plan-items/result`）的调用。MCP 工具的严格输入校验会拒绝旧 `requestId`。原计划回执工具 `get_create_day_plan_result`、`read_plan_item_change_result` 和 `read_day_plan_replan_result` 已退役。MCP 用 `NOT_EXECUTED` 标记明确未进入业务执行的写入，用 `RESULT_UNVERIFIED` 报告可能已执行的未明结果，例如请求发出后断连。Web 在结果待核实时保留输入。先用当前状态、正式计划版本或操作历史核实业务事实。若仍无法确认且用户选择继续，按最新状态和既有保护条件发起独立写入。成功响应中的 `Operation-Id` 仍可关联审计记录。

日计划草稿接口 `GET /api/days/{businessDate}/draft`、`PUT /api/days/{businessDate}/draft` 和 `POST /api/drafts/{draftId}/publish` 已退役。次日方案经用户确认后通过 `POST /api/days/{businessDate}/plan` 保存正式首版，Web 展示正式计划及版本历史。

Web 客户端用 `POST /api/tasks/root` 创建根任务，请求包含至少一个目标的 `attributions`。原 `POST /api/tasks/independent` 已退役。MCP 创建根任务和替换根任务归属也须保留至少一个目标。批量创建时，根任务须明确提交 `attribution`，子任务沿用根任务的归属。

旧客户端应停止调用 `POST /api/days/{businessDate}/review/confirmation`。继续使用 `GET /api/days/{businessDate}/review` 或 MCP 的 `get_day_review` 读取回顾。旧客户端也应移除对响应中 `confirmation` 和 `pendingChecks` 的依赖。有旧确认记录时，响应提供 `historicalConfirmedAt`。执行更新请求应移除 `estimatedProgress`、`executionPosition` 和 `issue`，新内容可以写入执行备注。
