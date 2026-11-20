# OpenPencil 字体探针（ticket 24 Q12）

2026-11-15 在本机验证 OpenPencil CLI 0.16.0 headless 导出中文文本的方式。只是探针记录，不是正式脚本；正式预加载脚本由「OpenPencil 复现核心页面并提取设计规范」ticket 编写。

- `ttc-extract.mjs <ttc> <index> <out.ttf>`：从系统 `PingFang.ttc` 拆出单个字形，PingFang SC Regular 为第 3 个字形。拆出的字体文件不提交（PingFang 不可再分发）。
- `preload.mjs`：用 `node --import preload.mjs <openpencil 入口> export ...` 运行，按环境变量 `OP_FONTS="family|style|path;..."` 调用内部 API `fontManager.markLoaded` 注册本地字体。内部模块路径由环境变量 `OP_CORE_TEXT` 在运行时传入（见脚本注释），不写死个人电脑路径；依赖未公开的 `dist` 结构，升级 OpenPencil 可能失效。
- `t2.html` / `pre2.png`：注册 PingFang SC Regular 后，PingFang 行（中文与拉丁字母）已渲染（已验证）。Medium、Semibold 等其他字重未验证。
- `t3.html` / `pre3-regular-digits.png`：补测 PingFang SC Regular 的中文、英文、数字及 `%`、`·`、`–`，全部渲染且无字体替换警告（已验证）。
- `out3.png`：不注册本地字体、改用在线下载 `Noto Sans SC` 的 3 次导出之一，第一行整行缺失且无警告，原因未确认。

其他事实：HTML 导入只去掉字体名外围的双引号，`font-family:'Inter'` 会把单引号留在字体名里，导致整行不画；`openpencil fonts` 检查前关闭在线字体，其报告不代表导出结果；缺失字体时不回退，整行不画。
