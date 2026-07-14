const express = require('express');
const router = express.Router();
const { query } = require('../db');

router.get('/search', (req, res) => {
  try {
    const { q } = req.query;
    if (!q) return res.json({ data: { projects: [], tools: [], history: [], plugins: [] }, error: null });

    const term = `%${q}%`;
    const projects = query(
      'SELECT id, name, description FROM projects WHERE name LIKE ? OR description LIKE ? OR path LIKE ? LIMIT 10',
      [term, term, term]
    );
    const tools = query(
      'SELECT id, name, description FROM tools WHERE name LIKE ? OR description LIKE ? OR type LIKE ? LIMIT 10',
      [term, term, term]
    );
    const history = query(
      `SELECT h.id, h.task, h.notes, p.name AS project_name, t.name AS tool_name
       FROM usage_history h
       LEFT JOIN projects p ON h.project_id = p.id
       LEFT JOIN tools t ON h.tool_id = t.id
       WHERE h.task LIKE ? OR h.notes LIKE ?
       ORDER BY h.created_at DESC LIMIT 20`,
      [term, term]
    );
    const plugins = query(
      'SELECT pl.id, pl.name, pl.description, t.name AS tool_name FROM plugins pl LEFT JOIN tools t ON pl.tool_id = t.id WHERE pl.name LIKE ? OR pl.description LIKE ? OR pl.usage_notes LIKE ? LIMIT 10',
      [term, term, term]
    );

    res.json({ data: { projects, tools, history, plugins }, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

router.get('/stats', (req, res) => {
  try {
    const projectCount = query('SELECT COUNT(*) AS c FROM projects')[0].c;
    const toolCount = query('SELECT COUNT(*) AS c FROM tools')[0].c;
    const modelCount = query('SELECT COUNT(*) AS c FROM models')[0].c;
    const pluginCount = query('SELECT COUNT(*) AS c FROM plugins')[0].c;
    const historyCount = query('SELECT COUNT(*) AS c FROM usage_history')[0].c;
    const recentHistory = query(
      `SELECT h.*, p.name AS project_name, t.name AS tool_name, m.name AS model_name
       FROM usage_history h
       LEFT JOIN projects p ON h.project_id = p.id
       LEFT JOIN tools t ON h.tool_id = t.id
       LEFT JOIN models m ON h.model_id = m.id
       ORDER BY h.created_at DESC LIMIT 10`
    );
    const dashboardProjects = query(
      `SELECT p.*, (SELECT MAX(h.created_at) FROM usage_history h WHERE h.project_id = p.id) AS last_used
       FROM projects p ORDER BY p.stars DESC, p.last_active DESC LIMIT 50`
    );
    for (const proj of dashboardProjects) {
      proj.tools = query(
        `SELECT t.id, t.name, t.type FROM project_tools pt
         JOIN tools t ON pt.tool_id = t.id
         WHERE pt.project_id = ?`,
        [proj.id]
      );
    }
    // Tool summary for the header bar
    const tools = query('SELECT * FROM tools ORDER BY name');
    for (const tool of tools) {
      tool.projectCount = query(
        'SELECT COUNT(*) AS c FROM project_tools WHERE tool_id = ?', [tool.id]
      )[0].c;
    }

    res.json({
      data: { projectCount, toolCount, modelCount, pluginCount, historyCount, recentHistory, dashboardProjects, tools },
      error: null
    });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

router.post('/reset', (req, res) => {
  try {
    const { run } = require('../db');
    run('DELETE FROM usage_history');
    run('DELETE FROM tool_configs');
    run('DELETE FROM plugins');
    run('DELETE FROM tool_references');
    run('DELETE FROM models');
    run('DELETE FROM project_tools');
    run('DELETE FROM tools');
    run('DELETE FROM projects');
    res.json({ data: { message: '数据库已重置' }, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

module.exports = router;
