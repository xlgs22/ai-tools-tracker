const express = require('express');
const router = express.Router();
const { query, run } = require('../db');

router.get('/', (req, res) => {
  try {
    const { projectId, toolId, modelId, q, limit = 50, offset = 0 } = req.query;
    let sql = `
      SELECT h.*, p.name AS project_name, t.name AS tool_name, m.name AS model_name
      FROM usage_history h
      LEFT JOIN projects p ON h.project_id = p.id
      LEFT JOIN tools t ON h.tool_id = t.id
      LEFT JOIN models m ON h.model_id = m.id
      WHERE 1=1
    `;
    const params = [];

    if (projectId) { sql += ' AND h.project_id = ?'; params.push(projectId); }
    if (toolId) { sql += ' AND h.tool_id = ?'; params.push(toolId); }
    if (modelId) { sql += ' AND h.model_id = ?'; params.push(modelId); }
    if (q) { sql += ' AND (h.task LIKE ? OR h.notes LIKE ?)'; params.push(`%${q}%`, `%${q}%`); }

    sql += ' ORDER BY h.created_at DESC LIMIT ? OFFSET ?';
    params.push(parseInt(limit), parseInt(offset));

    const rows = query(sql, params);
    res.json({ data: rows, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

router.get('/:id', (req, res) => {
  try {
    const row = query(
      `SELECT h.*, p.name AS project_name, t.name AS tool_name, m.name AS model_name
       FROM usage_history h
       LEFT JOIN projects p ON h.project_id = p.id
       LEFT JOIN tools t ON h.tool_id = t.id
       LEFT JOIN models m ON h.model_id = m.id
       WHERE h.id = ?`,
      [req.params.id]
    )[0];
    if (!row) return res.status(404).json({ data: null, error: '记录不存在' });
    res.json({ data: row, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

router.post('/', (req, res) => {
  try {
    const { projectId, toolId, modelId, task, notes, outcome, startedAt, endedAt } = req.body;
    if (!task) return res.status(400).json({ data: null, error: '任务描述不能为空' });
    const result = run(
      `INSERT INTO usage_history (project_id, tool_id, model_id, task, notes, outcome, started_at, ended_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [projectId || null, toolId || null, modelId || null, task, notes || '', outcome || '', startedAt || null, endedAt || null]
    );
    // Update project updated_at
    if (projectId) {
      run("UPDATE projects SET updated_at = datetime('now','localtime') WHERE id = ?", [projectId]);
    }
    const history = query(
      `SELECT h.*, p.name AS project_name, t.name AS tool_name, m.name AS model_name
       FROM usage_history h
       LEFT JOIN projects p ON h.project_id = p.id
       LEFT JOIN tools t ON h.tool_id = t.id
       LEFT JOIN models m ON h.model_id = m.id
       WHERE h.id = ?`,
      [result.lastInsertRowid]
    )[0];
    res.status(201).json({ data: history, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

router.put('/:id', (req, res) => {
  try {
    const { projectId, toolId, modelId, task, notes, outcome, startedAt, endedAt } = req.body;
    run(
      `UPDATE usage_history SET project_id = ?, tool_id = ?, model_id = ?, task = ?, notes = ?, outcome = ?, started_at = ?, ended_at = ?
       WHERE id = ?`,
      [projectId || null, toolId || null, modelId || null, task, notes || '', outcome || '', startedAt || null, endedAt || null, req.params.id]
    );
    if (projectId) {
      run("UPDATE projects SET updated_at = datetime('now','localtime') WHERE id = ?", [projectId]);
    }
    const history = query(
      `SELECT h.*, p.name AS project_name, t.name AS tool_name, m.name AS model_name
       FROM usage_history h
       LEFT JOIN projects p ON h.project_id = p.id
       LEFT JOIN tools t ON h.tool_id = t.id
       LEFT JOIN models m ON h.model_id = m.id
       WHERE h.id = ?`,
      [req.params.id]
    )[0];
    res.json({ data: history, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

router.delete('/:id', (req, res) => {
  try {
    run('DELETE FROM usage_history WHERE id = ?', [req.params.id]);
    res.json({ data: { id: req.params.id }, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

module.exports = router;
