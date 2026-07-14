# AI Tools Tracker (ToolTracker)

本地优先的 AI 编程工具管理器：扫描本机已安装的 Cursor / Claude Code / Codex，汇总模型、插件与项目关联，并记录使用历史。

> 预览图使用**虚构示例数据**（`demo-api` / `todo-app` / `blog-cms`），不包含任何真实个人项目。

![Demo preview](docs/preview.svg)

## 功能

- **一键扫描**：读取本机 Cursor / Claude Code / Codex 配置与项目痕迹
- **项目管理**：查看各项目关联了哪些 AI 工具
- **工具档案**：模型、插件、快捷键、CLI 命令集中查看
- **使用历史**：手动记录「在哪个项目、用什么工具、做了什么」
- **全局搜索**：跨项目 / 工具快速检索
- **纯本地**：数据存在本机 SQLite（`sql.js`），默认不上传云端

## 架构

```mermaid
flowchart LR
  A[本机配置目录] --> B[Scanners]
  B --> C[Express API]
  C --> D[SQLite / sql.js]
  C --> E[Web UI]
  B --- B1[Cursor]
  B --- B2[Claude Code]
  B --- B3[Codex]
```

## 快速开始

**环境**：Node.js 18+

```bash
git clone https://github.com/xlgs22/ai-tools-tracker.git
cd ai-tools-tracker
npm install
npm start
```

浏览器打开：http://localhost:3456

### Windows 静默启动（不占任务栏 CMD）

| 操作 | 文件 |
|------|------|
| 启动 | 双击 `start.vbs`（或 `start.bat`） |
| 停止 | 双击 `stop.bat` |

## 隐私说明（请先读）

本工具会**只读扫描**本机常见配置目录，例如：

- `~/.cursor`
- `~/.claude`
- `~/.codex`
- Windows 下 Cursor 用户设置目录

并可能把**项目路径、项目名、插件名、模型名**写入本地数据库 `data/tracker.db`。

承诺与限制：

- 数据默认保存在本机，应用本身不向作者或第三方上报
- **请勿**把你的 `data/`、`*.db`、扫描导出 JSON 提交到公开仓库（仓库已默认忽略）
- 扫描结果可能包含你不愿公开的工作目录名；截图 / Issue / PR 前请自行打码或使用虚构名称
- Claude Code 扫描若发现 Token，界面侧仅保留脱敏前缀展示，仍建议勿截图配置页

## 开源仓库刻意不包含的内容

- 真实本机扫描结果 / 项目列表
- 运行时数据库
- 日志文件

首次启动会在本地自动创建空库；点「扫描」后才会出现你自己机器上的数据。

## 技术栈

- Node.js + Express
- sql.js（SQLite，无原生编译依赖）
- 原生前端（HTML / CSS / JS）

## 贡献

欢迎提 Issue / PR：新扫描器、UI 改进、文档、多语言等。

贡献前请确认：

1. 不提交个人 `data/`、截图中的真实项目名/路径
2. 示例一律使用虚构名称（如 `demo-api`）
3. 说明测试环境（Windows / macOS / Linux）

## License

[MIT](LICENSE)
