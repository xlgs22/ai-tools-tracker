const express = require('express');
const router = express.Router();
const { query, run } = require('../db');

router.get('/tools/:toolId/references', (req, res) => {
  try {
    const rows = query(
      'SELECT * FROM tool_references WHERE tool_id = ? ORDER BY category, sort_order',
      [req.params.toolId]
    );
    res.json({ data: rows, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

router.post('/tools/:toolId/references', (req, res) => {
  try {
    const { category, command, description, sortOrder } = req.body;
    if (!category || !command) return res.status(400).json({ data: null, error: '分类和命令不能为空' });
    const result = run(
      'INSERT INTO tool_references (tool_id, category, command, description, sort_order) VALUES (?, ?, ?, ?, ?)',
      [req.params.toolId, category, command, description || '', sortOrder || 0]
    );
    const ref = query('SELECT * FROM tool_references WHERE id = ?', [result.lastInsertRowid])[0];
    res.status(201).json({ data: ref, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

router.put('/references/:id', (req, res) => {
  try {
    const { category, command, description, sortOrder } = req.body;
    run(
      'UPDATE tool_references SET category = ?, command = ?, description = ?, sort_order = ? WHERE id = ?',
      [category, command, description || '', sortOrder || 0, req.params.id]
    );
    const ref = query('SELECT * FROM tool_references WHERE id = ?', [req.params.id])[0];
    res.json({ data: ref, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

router.delete('/references/:id', (req, res) => {
  try {
    run('DELETE FROM tool_references WHERE id = ?', [req.params.id]);
    res.json({ data: { id: req.params.id }, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

module.exports = router;
