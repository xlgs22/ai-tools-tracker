const path = require('path');
const { HOME, safeReadJSON, safeReadFile, safeListDir } = require('./utils');
const { detectProject, decodeCursorProjectDir } = require('./project-detector');

const CURSOR_DIR = path.join(HOME, '.cursor');

function scan() {
  const result = {
    toolName: 'Cursor',
    toolType: 'IDE Plugin',
    toolDescription: '基于 VS Code 的 AI 编辑器',
    models: [],
    plugins: [],
    references: [],
    configs: [],
    projects: []
  };

  // Extensions
  const extDir = path.join(CURSOR_DIR, 'extensions');
  const extItems = safeListDir(extDir).filter(f => f !== 'extensions.json');
  const EXT_CN = {
    'ms-ceintl.vscode-language-pack-zh-hans': 'VS Code 简体中文语言包 — 将编辑器界面汉化为简体中文',
  };
  for (const item of extItems) {
    const name = item.replace(/-\d+\.\d+\.\d+.*$/, '');
    const cnDesc = EXT_CN[name];
    result.plugins.push({
      name: `扩展: ${name}`,
      description: cnDesc || item,
      installCmd: '通过 Cursor 扩展市场安装',
      usageNotes: cnDesc ? '简体中文本地化' : name
    });
  }

  // Built-in skills with Chinese descriptions
  const SKILL_DESCRIPTIONS = {
    'automate': '创建和管理 Cursor 自动化任务，可定时执行 Agent 操作，如定时代码审查、自动部署等',
    'babysit': '自动维护 PR，分类评审评论、解决合并冲突、修复 CI 失败问题，保持 PR 处于可合并状态',
    'canvas': '创建实时 React 应用面板，用于数据分析、安全审计、架构审查等需要可视化布局的场景',
    'create-hook': '创建 Cursor Hooks，在 Agent 事件前后自动触发自定义脚本，实现自动化工作流',
    'create-rule': '创建 Cursor 代码规则，定义项目级编码规范和最佳实践',
    'create-skill': '创建自定义 Skill，将常用操作封装为可复用的技能模块',
    'create-subagent': '创建自定义子 Agent，专注处理特定领域任务如数据分析、SQL 查询等',
    'loop': '定时循环执行提示词或 Skill，如每 5 分钟运行一次代码检查',
    'migrate-to-skills': '将旧版 Cursor 配置迁移到新版 Skills 系统',
    'onboard': '新用户/项目引导，帮助快速配置开发环境和项目设置',
    'review': '代码审查，检查代码质量、安全性和可维护性，按团队规范评审 PR',
    'review-bugbot': 'Bug 自动修复机器人，分析问题并自动生成修复方案',
    'review-security': '安全审查，检测代码中的安全漏洞和潜在风险',
    'sdk': 'Cursor SDK 开发工具，用于扩展和定制 Cursor 功能',
    'shell': 'Shell 命令执行和管理，在 Agent 中运行终端命令',
  };
  const skillsDir = path.join(CURSOR_DIR, 'skills-cursor');
  const skills = safeListDir(skillsDir).filter(f => !f.startsWith('.') && f !== 'sync-manifest.json');
  for (const skill of skills) {
    const usageNotes = `在 Cursor 中输入 /${skill} 触发`;
    let description = SKILL_DESCRIPTIONS[skill] || 'Cursor 内置技能';
    // Fallback: try to read SKILL.md if no hardcoded description
    if (!SKILL_DESCRIPTIONS[skill]) {
      const skillMdPath = path.join(skillsDir, skill, 'SKILL.md');
      const skillMd = safeReadFile(skillMdPath);
      if (skillMd) {
        const descMatch = skillMd.match(/^description:\s*(.+)$/m);
        if (descMatch && descMatch[1].trim() !== '>-') description = descMatch[1].trim();
      }
    }
    result.plugins.push({ name: `Skill: ${skill}`, description, installCmd: '已内置，无需安装', usageNotes });
  }

  // User settings
  const userSettings = safeReadJSON(path.join(HOME, 'AppData', 'Roaming', 'Cursor', 'User', 'settings.json'));
  if (userSettings) {
    for (const [key, val] of Object.entries(userSettings)) {
      result.configs.push({ configKey: key, configValue: typeof val === 'string' ? val : JSON.stringify(val), description: '用户设置' });
    }
  }

  // References
  result.references.push(
    { category: '快捷键', command: 'Ctrl+K', description: '内联代码生成' },
    { category: '快捷键', command: 'Ctrl+L', description: '打开 Chat 面板' },
    { category: '快捷键', command: 'Ctrl+I', description: '打开 Composer' },
    { category: '快捷键', command: 'Ctrl+Shift+L', description: '将选中代码添加到 Chat' },
    { category: '快捷键', command: 'Ctrl+Shift+I', description: '将选中代码添加到 Composer' },
    { category: '快捷键', command: 'Ctrl+Shift+Y', description: '内联编辑' },
    { category: '配置', command: '.cursorrules', description: '项目级 Cursor 规则文件' },
    { category: '命令', command: '/help', description: '帮助' }
  );

  // Detect projects from ~/.cursor/projects/
  const projectsDir = path.join(CURSOR_DIR, 'projects');
  const projectDirs = safeListDir(projectsDir).filter(d => {
    // Only named projects (not numeric IDs, temp dirs, or empty-window)
    return d.match(/^[a-z]-/) && !d.includes('AppData-Local-Temp') && d !== 'empty-window';
  });
  const seenPaths = new Set();

  for (const dirName of projectDirs) {
    try {
      const realPath = decodeCursorProjectDir(dirName);
      if (!realPath || seenPaths.has(realPath.toLowerCase())) continue;
      seenPaths.add(realPath.toLowerCase());
      const project = detectProject(realPath);
      if (project.exists) {
        result.projects.push(project);
      }
    } catch {}
  }

  return result;
}

module.exports = { scan };
