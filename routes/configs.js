const express = require('express');
const router = express.Router();
const { query, run } = require('../db');

router.get('/tools/:toolId/configs', (req, res) => {
  try {
    const rows = query(
      'SELECT * FROM tool_configs WHERE tool_id = ? ORDER BY config_key',
      [req.params.toolId]
    );
    res.json({ data: rows, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

router.post('/tools/:toolId/configs', (req, res) => {
  try {
    const { configKey, configValue, description } = req.body;
    if (!configKey) return res.status(400).json({ data: null, error: '配置键不能为空' });
    const result = run(
      'INSERT INTO tool_configs (tool_id, config_key, config_value, description) VALUES (?, ?, ?, ?)',
      [req.params.toolId, configKey, configValue || '', description || '']
    );
    const config = query('SELECT * FROM tool_configs WHERE id = ?', [result.lastInsertRowid])[0];
    res.status(201).json({ data: config, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

router.put('/configs/:id', (req, res) => {
  try {
    const { configKey, configValue, description } = req.body;
    run(
      'UPDATE tool_configs SET config_key = ?, config_value = ?, description = ? WHERE id = ?',
      [configKey, configValue || '', description || '', req.params.id]
    );
    const config = query('SELECT * FROM tool_configs WHERE id = ?', [req.params.id])[0];
    res.json({ data: config, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

router.delete('/configs/:id', (req, res) => {
  try {
    run('DELETE FROM tool_configs WHERE id = ?', [req.params.id]);
    res.json({ data: { id: req.params.id }, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

module.exports = router;
