const path = require('path');
const { HOME, safeReadFile, safeListDir } = require('./utils');
const { detectProject } = require('./project-detector');

const CODEX_DIR = path.join(HOME, '.codex');

function parseTomlSections(content) {
  const sections = {};
  const lines = content.split('\n');
  let currentSection = '';
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const sectionMatch = trimmed.match(/^\[([^\]]+)\]\s*$/);
    if (sectionMatch) {
      currentSection = sectionMatch[1];
      if (!sections[currentSection]) sections[currentSection] = {};
      continue;
    }
    const kvMatch = trimmed.match(/^(\S+)\s*=\s*(.+)$/);
    if (kvMatch && currentSection) {
      const val = kvMatch[2].replace(/^["']|["']$/g, '');
      sections[currentSection][kvMatch[1]] = val;
    }
  }
  return sections;
}

function scan() {
  const result = {
    toolName: 'Codex',
    toolType: 'CLI',
    toolDescription: 'OpenAI Codex CLI 编程助手',
    models: [],
    plugins: [],
    references: [],
    configs: [],
    projects: []
  };

  const configToml = safeReadFile(path.join(CODEX_DIR, 'config.toml'));
  if (!configToml) return result;

  const sections = parseTomlSections(configToml);
  const model = sections[''] || {};

  if (model.model) {
    result.models.push({ name: model.model });
    if (model.model_reasoning_effort) {
      result.configs.push({ configKey: 'model_reasoning_effort', configValue: model.model_reasoning_effort, description: '推理努力程度' });
    }
  }
  if (model.sandbox_mode) result.configs.push({ configKey: 'sandbox_mode', configValue: model.sandbox_mode, description: '沙箱模式' });
  if (model.approval_policy) result.configs.push({ configKey: 'approval_policy', configValue: model.approval_policy, description: '批准策略' });

  // Known Codex plugin descriptions
  const KNOWN_PLUGINS = {
    'browser': '浏览器自动化 — 可打开网页、截图、提取内容、填写表单',
    'chrome': 'Chrome 浏览器集成 — 控制 Chrome 进行网页操作',
    'computer-use': '计算机操控 — 模拟鼠标键盘操作桌面应用',
    'build-web-apps': 'Web 应用构建 — 快速生成完整的前后端 Web 应用',
    'build-web-data-visualization': '数据可视化 — 将数据转换为交互式图表和仪表盘',
    'canva': 'Canva 设计集成 — 通过 Canva API 创建和编辑设计',
    'cloudflare': 'Cloudflare 集成 — 部署 Worker、管理 R2/D1/KV 等资源',
    'cloudinary': 'Cloudinary 媒体管理 — 上传、优化、转换图片和视频',
    'codex-security': '安全扫描 — 对代码和配置进行安全审计',
    'expo': 'Expo 移动开发 — 用 React Native 构建跨平台移动应用',
    'mcp': 'MCP 协议支持 — 连接外部 MCP 服务器扩展能力',
    'supabase': 'Supabase 后端集成 — 数据库、认证、存储一体化',
    'firecrawl': '网页抓取 — 将网站内容转换为 LLM 可用的 Markdown',
    'vercel': 'Vercel 部署 — 一键部署前端应用到 Vercel 平台',
    'github': 'GitHub 集成 — 管理仓库、Issues、PR、Actions',
    'postgres': 'PostgreSQL 数据库 — 直接管理和查询 PostgreSQL',
    'sqlite': 'SQLite 数据库 — 本地数据库管理和查询',
    'slack': 'Slack 集成 — 发送消息、管理频道和用户',
    'notion': 'Notion 集成 — 读写 Notion 页面和数据库',
    'linear': 'Linear 项目管理 — 管理 Issues 和项目进度',
    'figma': 'Figma 设计集成 — 读取设计稿、导出资源',
    'playwright': 'Playwright 测试 — 端到端自动化测试框架',
    'puppeteer': 'Puppeteer 浏览器控制 — Headless Chrome 自动化',
    'docker': 'Docker 容器管理 — 构建、运行和管理容器',
    'lighthouse': 'Lighthouse 审计 — 网页性能、可访问性、SEO 评分',
    'sentry': 'Sentry 错误追踪 — 查看和分析应用错误日志',
    'stripe': 'Stripe 支付集成 — 管理支付、订阅和账单',
    'resend': 'Resend 邮件发送 — 通过 API 发送事务邮件',
    'openai': 'OpenAI API 集成 — 调用 GPT-4、DALL-E 等模型',
    'anthropic': 'Anthropic API 集成 — 调用 Claude 系列模型',
    'google-maps': 'Google Maps 集成 — 地图、地理编码、路线规划',
    'twilio': 'Twilio 通信 — 发送短信、语音通话、视频',
  };

  // Plugins
  for (const [key, val] of Object.entries(sections)) {
    if (key.startsWith('plugins.')) {
      let pluginName = key.replace('plugins.', '');
      // Strip TOML quoted key syntax: "name" or 'name'
      pluginName = pluginName.replace(/^["']/, '').replace(/["']$/, '');
      const enabled = val.enabled === 'true';
      const shortName = pluginName.split('@')[0];
      const known = KNOWN_PLUGINS[shortName];
      result.plugins.push({
        name: pluginName,
        description: known || (enabled ? '已启用' : '已禁用'),
        installCmd: `在 Codex 配置中启用: [plugins."${pluginName}"] enabled = true`,
        usageNotes: known ? shortName : pluginName.split('@')[0]
      });
    }
  }

  // MCP Servers
  for (const [key, val] of Object.entries(sections)) {
    if (key.startsWith('mcp_servers.') && !key.endsWith('.env') && !key.includes('.env.')) {
      const serverName = key.replace('mcp_servers.', '');
      result.plugins.push({ name: `MCP: ${serverName}`, description: val.command || '', installCmd: '已在 config.toml 配置', usageNotes: '通过 MCP 协议调用' });
    }
  }

  // Projects from config.toml
  const seenPaths = new Set();
  for (const [key, val] of Object.entries(sections)) {
    if (key.startsWith('projects.')) {
      const projectPath = key.replace('projects.', '').replace(/^['"]|['"]$/g, '');
      if (!projectPath || seenPaths.has(projectPath.toLowerCase())) continue;
      seenPaths.add(projectPath.toLowerCase());

      const project = detectProject(projectPath);
      if (project.exists) {
        result.projects.push(project);
      }

      result.configs.push({ configKey: `project:${projectPath}`, configValue: val.trust_level || 'unknown', description: '受信任项目' });
    }
  }

  // Skills directory
  const skillsDir = path.join(CODEX_DIR, 'skills');
  const skills = safeListDir(skillsDir).filter(f => !f.startsWith('.'));
  for (const skill of skills) {
    result.plugins.push({ name: `Skill: ${skill}`, description: '自定义技能目录', installCmd: `位于 ${path.join(skillsDir, skill)}`, usageNotes: skill });
  }

  // Standard CLI references
  result.references.push(
    { category: 'CLI', command: 'codex', description: '在当前目录启动 Codex' },
    { category: 'CLI', command: 'codex --model <name>', description: '指定模型' },
    { category: 'CLI', command: 'codex --resume', description: '恢复上次会话' },
    { category: 'CLI', command: 'codex -p "<prompt>"', description: '单次提问' },
    { category: 'CLI', command: 'codex config', description: '打开配置' },
    { category: '命令', command: '/help', description: '帮助' },
    { category: '命令', command: '/clear', description: '清屏' },
    { category: '命令', command: '/compact', description: '压缩上下文' }
  );

  // Version
  const versionFile = safeReadFile(path.join(CODEX_DIR, 'version.json'));
  if (versionFile) {
    try {
      const v = JSON.parse(versionFile);
      if (v.latest_version) {
        result.toolDescription = `OpenAI Codex CLI v${v.latest_version}`;
        result.configs.push({ configKey: 'version', configValue: v.latest_version, description: 'Codex 版本' });
      }
    } catch {}
  }

  return result;
}

module.exports = { scan };
