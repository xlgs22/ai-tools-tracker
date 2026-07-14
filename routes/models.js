const express = require('express');
const router = express.Router();
const { query, run } = require('../db');

router.get('/tools/:toolId/models', (req, res) => {
  try {
    const rows = query('SELECT * FROM models WHERE tool_id = ? ORDER BY name', [req.params.toolId]);
    res.json({ data: rows, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

router.post('/tools/:toolId/models', (req, res) => {
  try {
    const { name } = req.body;
    if (!name) return res.status(400).json({ data: null, error: '模型名称不能为空' });
    const result = run(
      'INSERT OR IGNORE INTO models (tool_id, name) VALUES (?, ?)',
      [req.params.toolId, name]
    );
    const model = query('SELECT * FROM models WHERE id = ?', [result.lastInsertRowid])[0];
    res.status(201).json({ data: model, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

router.put('/models/:id', (req, res) => {
  try {
    const { name } = req.body;
    run('UPDATE models SET name = ? WHERE id = ?', [name, req.params.id]);
    const model = query('SELECT * FROM models WHERE id = ?', [req.params.id])[0];
    res.json({ data: model, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

router.delete('/models/:id', (req, res) => {
  try {
    run('DELETE FROM models WHERE id = ?', [req.params.id]);
    res.json({ data: { id: req.params.id }, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

module.exports = router;
