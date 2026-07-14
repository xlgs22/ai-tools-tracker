const express = require('express');
const router = express.Router();
const { query, run } = require('../db');

router.get('/', (req, res) => {
  try {
    const rows = query(
      `SELECT p.*, (SELECT MAX(h.created_at) FROM usage_history h WHERE h.project_id = p.id) AS last_used
       FROM projects p ORDER BY p.updated_at DESC`
    );
    // Attach tools for each project
    for (const row of rows) {
      row.tools = query(
        `SELECT t.id, t.name, t.type FROM project_tools pt
         JOIN tools t ON pt.tool_id = t.id
         WHERE pt.project_id = ?`,
        [row.id]
      );
    }
    res.json({ data: rows, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

router.get('/:id', (req, res) => {
  try {
    const project = query('SELECT * FROM projects WHERE id = ?', [req.params.id])[0];
    if (!project) return res.status(404).json({ data: null, error: '项目不存在' });
    const history = query(
      `SELECT h.*, t.name AS tool_name, m.name AS model_name
       FROM usage_history h
       LEFT JOIN tools t ON h.tool_id = t.id
       LEFT JOIN models m ON h.model_id = m.id
       WHERE h.project_id = ?
       ORDER BY h.created_at DESC LIMIT 20`,
      [req.params.id]
    );
    const tools = query(
      `SELECT t.id, t.name, t.type FROM project_tools pt
       JOIN tools t ON pt.tool_id = t.id
       WHERE pt.project_id = ?`,
      [req.params.id]
    );
    res.json({ data: { ...project, history, tools }, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

router.post('/', (req, res) => {
  try {
    const { name, path, description } = req.body;
    if (!name) return res.status(400).json({ data: null, error: '项目名称不能为空' });
    const result = run(
      'INSERT INTO projects (name, path, description) VALUES (?, ?, ?)',
      [name, path || '', description || '']
    );
    const project = query('SELECT * FROM projects WHERE id = ?', [result.lastInsertRowid])[0];
    res.status(201).json({ data: project, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

router.put('/:id', (req, res) => {
  try {
    const { name, path, description, stars } = req.body;
    run(
      "UPDATE projects SET name = ?, path = ?, description = ?, stars = COALESCE(?, stars), updated_at = datetime('now','localtime') WHERE id = ?",
      [name, path || '', description || '', stars !== undefined ? stars : null, req.params.id]
    );
    const project = query('SELECT * FROM projects WHERE id = ?', [req.params.id])[0];
    res.json({ data: project, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

router.delete('/:id', (req, res) => {
  try {
    run('DELETE FROM projects WHERE id = ?', [req.params.id]);
    res.json({ data: { id: req.params.id }, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

module.exports = router;
