# Planloom

Planloom 是在 macOS 上运行的个人规划工具。你可以在浏览器中管理目标、任务和作息，记录执行时段并查看复盘，也可以通过 MCP 和 Skill 让 Codex 或 Claude Code 协助规划。

## 从源码运行

在 macOS 上准备 Git、JDK 25、Node.js 24（最低 `24.22.1`）和 Maven，在仓库根目录执行以下命令。

```sh
export JAVA_HOME="$(/usr/libexec/java_home -v 25)"
export PATH="$JAVA_HOME/bin:$PATH"
npm ci
npm run build -w web
mvn -f server/pom.xml -DskipTests package
java --enable-native-access=ALL-UNNAMED -jar server/target/planloom-0.1.0.jar
```

在浏览器打开 `http://127.0.0.1:18080`，首页显示当前业务日期的日计划。默认数据库为 `~/Planloom/planloom.db`。在运行服务的终端按 `Ctrl+C` 停止服务。更新时先停服并备份数据库，再用 Git 更新源码，重新执行构建和启动命令。

需要计时到点提醒时，安装 Xcode 命令行工具，在仓库根目录构建并注册通知助手，然后打开它并允许「Planloom」发送通知。

```sh
./local/notification/build.sh
open "local/notification/build/Planloom Notifications.app"
```

可运行 `./local/notification/verify.sh` 发送一条验证通知，并从 macOS 通知中心读回。权限为 `0` 表示尚未决定，请打开上面的应用完成授权。权限为 `1` 时，请在「系统设置 → 通知 → Planloom」打开「允许通知」。权限为 `2` 表示已允许。在通知设置中启用桌面和通知中心展示，分别用于显示横幅和保留通知记录。

## 接入 MCP

保持 Planloom 服务运行，在仓库根目录构建并取得命令的绝对路径。

```sh
npm run build -w local
planloom_node="$(node -p 'process.execPath')"
planloom_mcp="$(pwd -P)/local/dist/planloom-mcp.js"
```

按客户端选用一组注册命令。Codex 和 Claude Code 都会按用户配置启动本地 stdio MCP。

| 客户端 | 注册 | 查看配置 |
| --- | --- | --- |
| Codex | `codex mcp add planloom -- "$planloom_node" "$planloom_mcp"` | `codex mcp list` |
| Claude Code | `claude mcp add --transport stdio --scope user planloom -- "$planloom_node" "$planloom_mcp"` | `claude mcp list` |

MCP 默认通过 `http://127.0.0.1:18080` 连接服务，并自动附带 `X-Planloom-Request: 1`。如果通过 `SERVER_PORT` 修改了服务端口，在注册时也为 MCP 子进程传入相同的端口。Codex 在服务器名后使用 `--env SERVER_PORT=18081`，Claude Code 在 `--transport` 前使用 `--env SERVER_PORT=18081`。开启新会话后调用 `get_health`，看到 `UP` 即可开始使用。

如需通过客户端界面或配置文件注册，使用 stdio 类型，将上面得到的 Node.js 路径作为命令，将 `planloom-mcp.js` 路径作为唯一参数。[Codex MCP 文档](https://learn.chatgpt.com/docs/extend/mcp?surface=cli) · [Claude Code MCP 文档](https://code.claude.com/docs/en/mcp)

## 接入 Skill

将仓库的三个 Skill 目录链接到客户端的用户级 Skill 目录。从仓库根目录执行，并按客户端选用 `$HOME/.agents/skills`（Codex）或 `$HOME/.claude/skills`（Claude Code）。

```sh
planloom_repo="$(pwd -P)"
planloom_skills="$HOME/.agents/skills"
mkdir -p "$planloom_skills"
for planloom_skill in goal-planning routine-setup plan-tomorrow; do
  ln -sh "$planloom_repo/skills/$planloom_skill" "$planloom_skills/$planloom_skill"
done
```

只在某个项目使用时，可以将 `planloom_skills` 设为该项目下的 `.agents/skills`（Codex）或 `.claude/skills`（Claude Code）。两种方式都链接整个 Skill 目录，保留其中的参考文件。[Codex Skill 文档](https://learn.chatgpt.com/docs/build-skills) · [Claude Code Skill 文档](https://code.claude.com/docs/en/skills)

在新会话中，可以请客户端使用 `routine-setup` 梳理一周作息、用 `goal-planning` 拆解目标，或用 `plan-tomorrow` 预览下一业务日的安排。

业务范围与规则见 [Planloom 产品需求](docs/product/requirements.md)。
