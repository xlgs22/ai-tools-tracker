const claude = require('./claude-code');
const codex = require('./codex');
const cursor = require('./cursor');
const { query, run } = require('../db');

const scanners = [claude, codex, cursor];

function normalizeName(name) {
  return name.toLowerCase().trim();
}

async function scanAll() {
  const results = [];
  for (const scanner of scanners) {
    try {
      const data = scanner.scan();
      if (data) results.push(data);
    } catch (err) {
      console.error(`扫描器 ${scanner.name || 'unknown'} 出错:`, err.message);
    }
  }
  return results;
}

function mergeIntoDB(scanResult) {
  const added = { models: [], plugins: [], references: [], configs: [], projects: [] };

  // Find or create tool
  let tools = query('SELECT * FROM tools WHERE name = ?', [scanResult.toolName]);
  let toolId;
  if (tools.length === 0) {
    const r = run(
      'INSERT INTO tools (name, type, description) VALUES (?, ?, ?)',
      [scanResult.toolName, scanResult.toolType, scanResult.toolDescription]
    );
    toolId = r.lastInsertRowid;
    added.tool = scanResult.toolName;
  } else {
    toolId = tools[0].id;
    // Update description to latest
    run('UPDATE tools SET type = ?, description = ?, updated_at = datetime(\'now\',\'localtime\') WHERE id = ?',
      [scanResult.toolType, scanResult.toolDescription, toolId]);
  }

  // Merge models
  const existingModels = query('SELECT name FROM models WHERE tool_id = ?', [toolId]);
  const existingModelNames = new Set(existingModels.map(m => normalizeName(m.name)));
  for (const model of scanResult.models) {
    if (!existingModelNames.has(normalizeName(model.name))) {
      run('INSERT OR IGNORE INTO models (tool_id, name) VALUES (?, ?)', [toolId, model.name]);
      added.models.push(model.name);
    }
  }

  // Merge plugins
  const existingPlugins = query('SELECT name FROM plugins WHERE tool_id = ?', [toolId]);
  const existingPluginNames = new Set(existingPlugins.map(p => normalizeName(p.name)));
  for (const plugin of scanResult.plugins) {
    if (!existingPluginNames.has(normalizeName(plugin.name))) {
      run(
        'INSERT INTO plugins (tool_id, name, description, install_cmd, usage_notes) VALUES (?, ?, ?, ?, ?)',
        [toolId, plugin.name, plugin.description || '', plugin.installCmd || '', plugin.usageNotes || '']
      );
      added.plugins.push(plugin.name);
    }
  }

  // Merge references
  const existingRefs = query('SELECT command, category FROM tool_references WHERE tool_id = ?', [toolId]);
  const existingRefKeys = new Set(existingRefs.map(r => normalizeName(r.category + '|' + r.command)));
  for (const ref of scanResult.references) {
    const key = normalizeName(ref.category + '|' + ref.command);
    if (!existingRefKeys.has(key)) {
      const maxSort = query('SELECT MAX(sort_order) AS m FROM tool_references WHERE tool_id = ? AND category = ?',
        [toolId, ref.category])[0];
      const sortOrder = (maxSort && maxSort.m !== null) ? maxSort.m + 1 : 0;
      run(
        'INSERT INTO tool_references (tool_id, category, command, description, sort_order) VALUES (?, ?, ?, ?, ?)',
        [toolId, ref.category, ref.command, ref.description || '', sortOrder]
      );
      added.references.push(`${ref.category}: ${ref.command}`);
    }
  }

  // Merge configs
  const existingConfigs = query('SELECT config_key FROM tool_configs WHERE tool_id = ?', [toolId]);
  const existingConfigKeys = new Set(existingConfigs.map(c => normalizeName(c.config_key)));
  for (const config of scanResult.configs) {
    if (!existingConfigKeys.has(normalizeName(config.configKey))) {
      run(
        'INSERT INTO tool_configs (tool_id, config_key, config_value, description) VALUES (?, ?, ?, ?)',
        [toolId, config.configKey, config.configValue || '', config.description || '']
      );
      added.configs.push(config.configKey);
    }
  }

  // Merge projects
  if (scanResult.projects && scanResult.projects.length > 0) {
    for (const proj of scanResult.projects) {
      if (!proj.path) continue;
      const existing = query('SELECT * FROM projects WHERE LOWER(path) = LOWER(?)', [proj.path]);
      let projectId;
      if (existing.length === 0) {
        const r = run(
          'INSERT INTO projects (name, path, description, last_active) VALUES (?, ?, ?, ?)',
          [proj.name, proj.path, proj.description || '', proj.lastActive || null]
        );
        projectId = r.lastInsertRowid;
        added.projects.push(proj.name);
      } else {
        projectId = existing[0].id;
        // Update description if existing is empty or is just the directory name
        const oldDesc = existing[0].description || '';
        if (proj.description && proj.description !== oldDesc) {
          const isOldFallback = !oldDesc || oldDesc === existing[0].name;
          const isNewBetter = proj.description.length > oldDesc.length || isOldFallback;
          const newHasChinese = /[一-鿿]/.test(proj.description);
          const oldHasChinese = /[一-鿿]/.test(oldDesc);
          const isChineseUpgrade = newHasChinese && !oldHasChinese;
          if (isNewBetter || isChineseUpgrade) {
            run("UPDATE projects SET description = ?, updated_at = datetime('now','localtime') WHERE id = ?",
              [proj.description, projectId]);
          }
        }
        // Update last_active if newer
        if (proj.lastActive) {
          const oldActive = existing[0].last_active || '';
          if (!oldActive || proj.lastActive > oldActive) {
            run("UPDATE projects SET last_active = ? WHERE id = ?", [proj.lastActive, projectId]);
          }
        }
      }
      // Record tool-project association
      run('INSERT OR IGNORE INTO project_tools (project_id, tool_id) VALUES (?, ?)', [projectId, toolId]);
    }
  }

  return { toolName: scanResult.toolName, added, toolId };
}

function scanAndMerge() {
  return scanAll().then(results => {
    const allResults = [];
    for (const r of results) {
      allResults.push(mergeIntoDB(r));
    }
    return allResults;
  });
}

module.exports = { scanAll, scanAndMerge, mergeIntoDB, claude, codex, cursor };
