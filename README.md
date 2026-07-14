# ToolTracker · AI Tools Tracker

<p align="center">
  <img src="docs/screenshots/banner.png" alt="ToolTracker banner" width="100%"/>
</p>

<p align="center">
  <strong>本地优先的 AI 编程工具管理器</strong><br/>
  一键扫描 Cursor / Claude Code / Codex，看清「哪些项目用了哪些 AI 工具」
</p>

<p align="center">
  <a href="https://github.com/xlgs22/ai-tools-tracker/stargazers"><img src="https://img.shields.io/github/stars/xlgs22/ai-tools-tracker?style=flat-square" alt="stars"/></a>
  <a href="https://github.com/xlgs22/ai-tools-tracker/blob/main/LICENSE"><img src="https://img.shields.io/github/license/xlgs22/ai-tools-tracker?style=flat-square" alt="license"/></a>
  <img src="https://img.shields.io/badge/node-%3E%3D18-brightgreen?style=flat-square" alt="node"/>
  <img src="https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-blue?style=flat-square" alt="platform"/>
  <img src="https://img.shields.io/badge/data-local%20only-orange?style=flat-square" alt="privacy"/>
</p>

<p align="center">
  <a href="#-快速开始">快速开始</a> ·
  <a href="#-功能亮点">功能</a> ·
  <a href="#-界面预览">预览</a> ·
  <a href="#-隐私">隐私</a> ·
  <a href="#-english">English</a>
</p>

---

## 为什么需要它？

很多人同时用 **Cursor、Claude Code、Codex**。时间一久就会忘记：

- 这个项目上次是用哪个工具改的？
- 本机装了哪些模型 / 插件 / Skill？
- 最近一周 AI 辅助都在做什么？

**ToolTracker** 把这些信息收成一个本地仪表盘：扫描 → 整理 → 记录 → 搜索。  
数据只存在你自己的电脑上，**默认不上云、不账号登录**。

---

## ✨ 功能亮点

| 能力 | 说明 |
|------|------|
| 🔍 **一键扫描** | 读取本机 Cursor / Claude Code / Codex 配置与项目痕迹 |
| 📁 **项目视图** | 每个项目关联了哪些 AI 工具，一目了然 |
| 🧰 **工具档案** | 模型、插件、快捷键、CLI 命令集中管理 |
| 📝 **使用历史** | 快速记录「项目 × 工具 × 任务」 |
| 🔎 **全局搜索** | 跨项目、跨工具检索 |
| 🪟 **静默启动** | Windows 下可用 `start.vbs`，不占任务栏 CMD |
| 🔒 **本地优先** | SQLite（sql.js），零原生编译依赖 |

---

## 🖼 界面预览

> 预览使用**虚构示例数据**（`demo-api` / `todo-app` / `blog-cms` 等），**不包含**任何真实个人项目。

### 仪表盘
<img src="docs/screenshots/dashboard.svg" alt="Dashboard preview" width="100%"/>

### 工具管理
<img src="docs/screenshots/tools.svg" alt="Tools preview" width="100%"/>

### 使用历史
<img src="docs/screenshots/history.svg" alt="History preview" width="100%"/>

---

## 🚀 快速开始

**要求**：Node.js 18+

```bash
git clone https://github.com/xlgs22/ai-tools-tracker.git
cd ai-tools-tracker
npm install
npm start
```

浏览器打开：**http://localhost:3456**

### Windows 静默启动（推荐）

| 操作 | 方式 |
|------|------|
| 启动 | 双击 `start.vbs`（或 `start.bat`） |
| 停止 | 双击 `stop.bat` |

首次打开是空库；点界面上的 **扫描**，才会导入你本机工具与项目信息。

---

## 🏗 架构

```mermaid
flowchart LR
  subgraph Local["本机"]
    A1["~/.cursor"]
    A2["~/.claude"]
    A3["~/.codex"]
  end
  Local --> S["Scanners"]
  S --> API["Express API"]
  API --> DB[("SQLite / sql.js")]
  API --> UI["Web UI"]
```

技术栈：Node.js · Express · sql.js · 原生前端（无构建步骤）

---

## 🔒 隐私

本工具会**只读**扫描本机常见配置目录，并可能把项目名、路径、插件名写入本地 `data/tracker.db`。

- ✅ 默认本地存储，不向作者或第三方上报  
- ✅ 仓库**不包含**真实扫描结果与数据库  
- ⚠️ 发 Issue / PR / 截图前，请打码真实路径与项目名  
- ⚠️ Token 仅显示为 `(configured)`，仍请勿公开配置页截图  

本地数据目录已被 `.gitignore` 忽略，请勿手动提交 `data/`。

---

## 🤝 贡献

欢迎 PR：新扫描器（Windsurf / Cline / Trae…）、UI、文档、多语言。

提交前请确认：

1. 不包含个人 `data/` 或真实项目截图  
2. 文档示例只用虚构名称  
3. 注明测试系统（Windows / macOS / Linux）

---

## 📄 License

[MIT](LICENSE) — 可自由使用、修改、分发。

如果这个项目对你有用，欢迎 ⭐ Star，让更多人发现它。

---

## 🇬🇧 English

**ToolTracker** is a **local-first** dashboard for AI coding tools.

- Scan **Cursor / Claude Code / Codex** configs on your machine  
- See which tools are linked to which projects  
- Keep a lightweight usage history  
- No cloud account — data stays in local SQLite  

```bash
npm install && npm start
# → http://localhost:3456
```

UI previews above use **fictional** sample projects only (`demo-api`, `todo-app`, `blog-cms`).  
MIT licensed. Contributions welcome.
