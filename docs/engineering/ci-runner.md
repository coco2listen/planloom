# 自托管 CI 与发布 Runner

## 角色

| Runner | 用户 | 用途 | 生命周期 |
| --- | --- | --- | --- |
| `planloom-macos-01` | `silas` | `dev` PR 的常规验证 | 按需启动，用完停止 |
| `planloom-release-<shortsha>` | `planloomci` | `main` 发布 PR 的正式安装冒烟与完整视觉 | 按候选提交注册，两个作业完成后停止并注销 |

两个 Runner 都不安装 `launchd` 服务，不随开机启动。发布 Runner 不是常驻基础设施；只有实际验证某个 `main` 候选时才启动。

## 专用发布用户

- 标准用户 `planloomci`（UID 502），不属于 `admin`，home 为 `/Users/planloomci`。
- FileVault 已开启；首次登录或重启后先由管理员解锁磁盘，再通过 Fast User Switching 登录 `planloomci`。登录后可以切回 `silas`，但不要注销该会话。
- 工具链：
  - JDK 25：`/Users/planloomci/toolchain/jdk-25`
  - Node 24.22.3：`/Users/planloomci/toolchain/node-24.22.3`
  - Python 3.12：`/Users/planloomci/.local/bin/python3`（uv 独立安装）
  - Maven：`/opt/homebrew/bin/mvn`，缓存 `/Users/planloomci/.m2`
  - npm 缓存：`/Users/planloomci/.npm`
  - Playwright：`/Users/planloomci/Library/Caches/ms-playwright`
  - Runner 发行文件：`/Users/planloomci/planloom-ci/runner`
- 字体使用系统 PingFang SC，三个字重均需 `downloaded=true`。

预检命令：

```bash
# 以 planloomci 的 GUI 会话运行
launchctl print "gui/$(id -u)" >/dev/null
python3 -V                      # 3.12.x
node -v                         # v24.22.3
javac -version                  # 25
mvn -version | head -3
swift .github/scripts/ci-visual-font.swift
bash scripts/verify.sh --preflight
```

## 候选提交绑定

`verify-visual` 的 `runs-on` 含 `planloom-candidate-<github.sha>`，其中 `github.sha` 是 GitHub 为 `main` PR 计算的合并提交，不是 `dev` 的 head。注册前必须从已排队的作业读取精确标签，不要自行猜测：

```bash
gh api "/repos/coco2listen/planloom/actions/runs/<run-id>/jobs" \
  --jq '.jobs[] | select(.name=="macOS 完整视觉与仓库验证") | .labels'
```

从输出中取出 `planloom-candidate-<sha>`，注册一个按需 Runner，保留默认标签并追加：

- `planloom-release`
- `planloom-visual-macos`
- 精确的 `planloom-candidate-<sha>`

该 Runner 同时匹配 `main` 的 `verify` 作业和 `verify-visual` 作业，串行执行两者。若 `main` 或 `dev` 在排队后移动，取消/重新运行作业并重新读取标签，不要复用旧标签。

## 启动与注销

以 `planloomci` 的 GUI 会话启动；可以从该用户的终端运行，也可以由管理员从 `silas` 会话执行：

```bash
# 方式一：在 planloomci 的终端
/Users/planloomci/planloom-ci/control/start.sh

# 方式二：由管理员在已登录 planloomci 的机器上执行
sudo launchctl asuser 502 sudo -u planloomci \
  /Users/planloomci/planloom-ci/control/start.sh
```

停止：

```bash
/Users/planloomci/planloom-ci/control/stop.sh
```

两个 `main` 作业都成功后，停止 Runner 并注销本次候选标签：

```bash
/Users/planloomci/planloom-ci/control/stop.sh
cd /Users/planloomci/planloom-ci/runner
./config.sh remove --token "$(gh api \
  "/repos/coco2listen/planloom/actions/runners/<runner-id>/remove-token" \
  -X POST --jq .token)"
```

注册令牌只用于一次性注册，不写入文件、不提交仓库。

## 发布环境清理与端口

`verify` 在 `base_ref == main` 时先运行 `.github/scripts/reset-release-user.sh`。脚本：

- 只允许 `planloomci` 执行，拒绝 root 和 `silas`；
- 校验 `HOME` 为 `/Users/planloomci`，拒绝符号链接逃逸；
- 停止该用户的 `com.planloom.local` launchd 作业；
- 只清理固定白名单：`Library/Application Support/Planloom`、`Library/Logs/Planloom`、`Planloom`、`.local/bin/planloom`、`Library/LaunchAgents/com.planloom.local.plist`；
- 检查 `PLANLOOM_RELEASE_PORT`（默认 18089）未被监听。

发布安装冒烟使用 18089，不使用个人实例的 18080。`verify-release.mjs` 和安装器都读取 `PLANLOOM_RELEASE_PORT`；默认值仍是 18080，因此本地普通安装行为不变。每次发布候选前由清理脚本保证专用用户是干净环境；个人 `silas` 的 `~/Planloom` 和 `~/Library/Application Support/Planloom` 不参与。

## 安全边界

- `planloomci` 是标准用户，不能执行管理员操作；不得加入 `admin`，不得配置免密码 sudo。
- 不复制 `silas` 的 SSH、GitHub CLI、Maven `settings.xml`、npm 凭据或 OrbStack 配置；只复制工具链和包缓存。
- 启动脚本剔除 `SSH_AUTH_SOCK` / `SSH_AGENT_PID`；发布用户不能访问 `/Users/silas`，也不能访问其 OrbStack Docker Socket。
- Runner 只接受同仓库、来自 `dev` 的 `main` PR；保留 `contents: read`、`persist-credentials: false`。
- 不修改 `verify-visual` 的触发条件、视觉快照或两项检查的合并要求。

## 失败处理

- `launchctl: Operation not permitted`：`planloomci` 没有活动 GUI 会话；重新登录并保持会话。
- `python3` 为 3.14：确认 `/Users/planloomci/.local/bin/python3` 指向 3.12，且 `.local/bin` 在 PATH 前部。
- `PingFang` 缺失：在 `planloomci` 会话运行 `swift .github/scripts/ci-visual-font.swift --download`，然后重跑预检。
- 端口 18089 被占用：停止占用进程；不要改用 18080，以免与个人实例冲突。
- 候选标签不匹配：读取当前排队作业的标签，注销旧 Runner 后重新注册；不要手工猜测 SHA。
