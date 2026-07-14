const path = require('path');
const { HOME, safeReadJSON, safeReadFile, safeListDir } = require('./utils');
const { detectProject, decodeClaudeProjectDir } = require('./project-detector');

const CLAUDE_DIR = path.join(HOME, '.claude');

function scan() {
  const result = {
    toolName: 'Claude Code',
    toolType: 'CLI',
    toolDescription: 'Anthropic 命令行 AI 编程助手',
    models: [],
    plugins: [],
    references: [],
    configs: [],
    projects: []
  };

  const settings = safeReadJSON(path.join(CLAUDE_DIR, 'settings.json'));

  // Models from env vars
  if (settings && settings.env) {
    const modelKeys = ['ANTHROPIC_DEFAULT_HAIKU_MODEL', 'ANTHROPIC_DEFAULT_OPUS_MODEL', 'ANTHROPIC_DEFAULT_SONNET_MODEL', 'ANTHROPIC_MODEL'];
    const seen = new Set();
    for (const key of modelKeys) {
      if (settings.env[key] && !seen.has(settings.env[key])) {
        seen.add(settings.env[key]);
        result.models.push({ name: settings.env[key] });
      }
    }
    if (settings.env.ANTHROPIC_BASE_URL) {
      result.configs.push({ configKey: 'ANTHROPIC_BASE_URL', configValue: settings.env.ANTHROPIC_BASE_URL, description: '自定义 API 端点' });
    }
    if (settings.env.ANTHROPIC_AUTH_TOKEN) {
      result.configs.push({ configKey: 'ANTHROPIC_AUTH_TOKEN', configValue: '(configured)', description: 'API 认证令牌（已脱敏，不保存明文）' });
    }
  }

  // Plugins
  if (settings && settings.enabledPlugins) {
    const pluginDetails = safeReadJSON(path.join(CLAUDE_DIR, 'plugins', 'installed_plugins.json'));
    for (const [name, enabled] of Object.entries(settings.enabledPlugins)) {
      if (!enabled) continue;
      const detail = pluginDetails ? pluginDetails[name] : null;
      let description = detail ? `版本 ${detail.version}` : '';
      let usageNotes = name.split('@')[0];
      // Try to read plugin package.json / README for better description
      if (detail && detail.installPath) {
        const pkgJson = safeReadJSON(path.join(detail.installPath, 'package.json'));
        if (pkgJson && pkgJson.description) {
          description = pkgJson.description;
        }
        // Fall back to README/CLAUDE.md for description and usage
        const readme = safeReadFile(path.join(detail.installPath, 'README.md'));
        const claudeMd = safeReadFile(path.join(detail.installPath, 'CLAUDE.md'));
        const docContent = readme || claudeMd;
        if (docContent) {
          const lines = docContent.split('\n');
          // Find first substantial line for description
          const descLine = lines.find(l => {
            const t = l.trim();
            return t.length > 15 && !t.startsWith('#') && !t.startsWith('<') && !t.startsWith('[') && !t.startsWith('>') && !t.startsWith('|');
          });
          if (descLine && description === (detail ? `版本 ${detail.version}` : '')) {
            description = descLine.trim().substring(0, 200);
          }
          // Find first heading for usage context
          const headingLine = lines.find(l => l.trim().startsWith('# ') && l.trim().length > 5);
          if (headingLine) {
            usageNotes = headingLine.trim().replace(/^#\s+/, '');
          }
        }
      }
      // Chinese description override
      const CHINESE_PLUGINS = {
        'agent-skills': '生产级工程技能集 — 为 AI 编程 Agent 提供专业的前端、后端、数据库、测试等开发技能模块，让 Agent 遵循工程最佳实践',
        'superpowers': '开发方法论技能包 — 一套完整的 AI Agent 软件开发方法论，基于可组合的 Skills 和初始指令，确保 Agent 按规范流程工作',
      };
      const shortName = name.split('@')[0];
      if (CHINESE_PLUGINS[shortName]) {
        description = CHINESE_PLUGINS[shortName];
        usageNotes = `在 Claude Code 中自动激活，提供 ${shortName} 能力`;
      }
      result.plugins.push({ name, description, installCmd: '通过 Claude Code 插件市场安装', usageNotes });
    }
  }

  if (settings && settings.mcpServers) {
    for (const [name, config] of Object.entries(settings.mcpServers)) {
      result.plugins.push({ name: `MCP: ${name}`, description: `MCP 服务器 — ${config.command || ''}`, installCmd: JSON.stringify(config), usageNotes: '通过 MCP 协议自动调用' });
    }
  }

  if (settings && settings.permissions && settings.permissions.allow) {
    for (const perm of settings.permissions.allow) {
      result.references.push({ category: '权限', command: perm, description: '允许的工具权限' });
    }
  }

  if (settings && settings.theme) {
    result.configs.push({ configKey: 'theme', configValue: settings.theme, description: '界面主题' });
  }

  // Standard CLI references
  result.references.push(
    { category: 'CLI', command: 'claude', description: '在当前目录启动 Claude Code' },
    { category: 'CLI', command: 'claude --model <name>', description: '指定模型启动' },
    { category: 'CLI', command: 'claude --resume', description: '恢复上次会话' },
    { category: 'CLI', command: 'claude -p "<prompt>"', description: '单次提问模式' },
    { category: 'CLI', command: 'claude config', description: '打开配置面板' },
    { category: '快捷键', command: 'Ctrl+C', description: '中断当前操作' },
    { category: '快捷键', command: 'Ctrl+D', description: '退出会话' },
    { category: '快捷键', command: 'Ctrl+L', description: '清屏' },
    { category: '命令', command: '/help', description: '查看帮助' },
    { category: '命令', command: '/clear', description: '清除对话历史' },
    { category: '命令', command: '/config', description: '修改配置' },
    { category: '命令', command: '/compact', description: '压缩上下文' }
  );

  // CLAUDE.md
  const claudeMdFile = path.join(CLAUDE_DIR, 'CLAUDE.md');
  try {
    const stat = require('fs').statSync(claudeMdFile);
    result.configs.push({ configKey: 'CLAUDE.md', configValue: `${claudeMdFile} (${(stat.size / 1024).toFixed(1)} KB)`, description: '全局指令文件' });
  } catch {}

  // Detect projects from ~/.claude/projects/
  const projectsDir = path.join(CLAUDE_DIR, 'projects');
  const projectDirs = safeListDir(projectsDir).filter(d => d.startsWith('D--') || d.startsWith('C--'));
  const seenPaths = new Set();

  for (const dirName of projectDirs) {
    try {
      const realPath = decodeClaudeProjectDir(dirName);
      if (!realPath || seenPaths.has(realPath.toLowerCase())) continue;
      seenPaths.add(realPath.toLowerCase());
      const project = detectProject(realPath);
      if (project.exists) {
        project.name = project.name || dirName.split('--').pop().replace(/-/g, ' ');
        result.projects.push(project);
      }
    } catch {}
  }

  // Also discover sibling projects in common dev parent dirs
  // (e.g. D:\Programs\ai-tools-tracker is a sibling of D:\Programs\CC Switch)
  const SKIP_NAMES = new Set([
    'flutter', 'flutter_tools', 'dart', 'node_modules', 'vendor', '.git',
    'dist', 'build', 'out', 'target', '__pycache__',
    'windows', 'linux', 'macos', 'android', 'ios', 'web', 'test', 'tests',
    'bin', 'lib', 'include', 'share', 'etc', 'tmp', 'temp', 'logs', 'data',
  ]);
  const parentDirs = new Set();
  for (const proj of result.projects) {
    const parent = path.dirname(proj.path);
    if (parent && parent !== proj.path && !parentDirs.has(parent.toLowerCase())) {
      parentDirs.add(parent.toLowerCase());
      try {
        const siblings = safeListDir(parent);
        for (const sib of siblings) {
          if (SKIP_NAMES.has(sib.toLowerCase())) continue;
          const sibPath = path.join(parent, sib);
          if (seenPaths.has(sibPath.toLowerCase())) continue;
          // Require CLAUDE.md/AGENTS.md, or package.json with description
          const aiMarkers = ['CLAUDE.md', 'AGENTS.md'];
          const hasAiMarker = aiMarkers.some(m => {
            try { return require('fs').existsSync(path.join(sibPath, m)); } catch { return false; }
          });
          const hasPkgJson = (() => {
            try { return require('fs').existsSync(path.join(sibPath, 'package.json')); } catch { return false; }
          })();
          if (hasAiMarker || hasPkgJson) {
            seenPaths.add(sibPath.toLowerCase());
            const project = detectProject(sibPath);
            if (project.exists) {
              result.projects.push(project);
            }
          }
        }
      } catch {}
    }
  }

  return result;
}

module.exports = { scan };
