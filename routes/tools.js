const express = require('express');
const router = express.Router();
const { query, run } = require('../db');

router.get('/', (req, res) => {
  try {
    const rows = query(
      `SELECT t.*,
        (SELECT COUNT(*) FROM models m WHERE m.tool_id = t.id) AS model_count,
        (SELECT COUNT(*) FROM plugins p WHERE p.tool_id = t.id) AS plugin_count
       FROM tools t ORDER BY t.name ASC`
    );
    res.json({ data: rows, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

router.get('/:id', (req, res) => {
  try {
    const tool = query('SELECT * FROM tools WHERE id = ?', [req.params.id])[0];
    if (!tool) return res.status(404).json({ data: null, error: '工具不存在' });
    const models = query('SELECT * FROM models WHERE tool_id = ? ORDER BY name', [req.params.id]);
    const references = query('SELECT * FROM tool_references WHERE tool_id = ? ORDER BY sort_order', [req.params.id]);
    const plugins = query('SELECT * FROM plugins WHERE tool_id = ? ORDER BY name', [req.params.id]);
    const configs = query('SELECT * FROM tool_configs WHERE tool_id = ? ORDER BY config_key', [req.params.id]);
    res.json({ data: { ...tool, models, references, plugins, configs }, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

router.post('/', (req, res) => {
  try {
    const { name, type, description } = req.body;
    if (!name) return res.status(400).json({ data: null, error: '工具名称不能为空' });
    const result = run(
      'INSERT INTO tools (name, type, description) VALUES (?, ?, ?)',
      [name, type || '', description || '']
    );
    const tool = query('SELECT * FROM tools WHERE id = ?', [result.lastInsertRowid])[0];
    res.status(201).json({ data: tool, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

router.put('/:id', (req, res) => {
  try {
    const { name, type, description } = req.body;
    run(
      "UPDATE tools SET name = ?, type = ?, description = ?, updated_at = datetime('now','localtime') WHERE id = ?",
      [name, type || '', description || '', req.params.id]
    );
    const tool = query('SELECT * FROM tools WHERE id = ?', [req.params.id])[0];
    res.json({ data: tool, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

router.delete('/:id', (req, res) => {
  try {
    run('DELETE FROM tools WHERE id = ?', [req.params.id]);
    res.json({ data: { id: req.params.id }, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

module.exports = router;
