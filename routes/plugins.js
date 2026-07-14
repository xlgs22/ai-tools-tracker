const express = require('express');
const router = express.Router();
const { query, run } = require('../db');

router.get('/tools/:toolId/plugins', (req, res) => {
  try {
    const rows = query('SELECT * FROM plugins WHERE tool_id = ? ORDER BY name', [req.params.toolId]);
    res.json({ data: rows, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

router.post('/tools/:toolId/plugins', (req, res) => {
  try {
    const { name, description, installCmd, usageNotes } = req.body;
    if (!name) return res.status(400).json({ data: null, error: '插件名称不能为空' });
    const result = run(
      'INSERT INTO plugins (tool_id, name, description, install_cmd, usage_notes) VALUES (?, ?, ?, ?, ?)',
      [req.params.toolId, name, description || '', installCmd || '', usageNotes || '']
    );
    const plugin = query('SELECT * FROM plugins WHERE id = ?', [result.lastInsertRowid])[0];
    res.status(201).json({ data: plugin, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

router.put('/plugins/:id', (req, res) => {
  try {
    const { name, description, installCmd, usageNotes } = req.body;
    run(
      "UPDATE plugins SET name = ?, description = ?, install_cmd = ?, usage_notes = ?, updated_at = datetime('now','localtime') WHERE id = ?",
      [name, description || '', installCmd || '', usageNotes || '', req.params.id]
    );
    const plugin = query('SELECT * FROM plugins WHERE id = ?', [req.params.id])[0];
    res.json({ data: plugin, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

router.delete('/plugins/:id', (req, res) => {
  try {
    run('DELETE FROM plugins WHERE id = ?', [req.params.id]);
    res.json({ data: { id: req.params.id }, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

module.exports = router;
