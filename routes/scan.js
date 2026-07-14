const express = require('express');
const router = express.Router();
const { scanAndMerge } = require('../scanners');

router.post('/', async (req, res) => {
  try {
    const results = await scanAndMerge();
    res.json({ data: results, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

router.post('/:toolName', async (req, res) => {
  try {
    const scanners = require('../scanners');
    const toolName = req.params.toolName.toLowerCase();
    let scanner;
    if (toolName === 'claude' || toolName === 'claude code') scanner = scanners.claude;
    else if (toolName === 'codex') scanner = scanners.codex;
    else if (toolName === 'cursor') scanner = scanners.cursor;
    else return res.status(400).json({ data: null, error: '未知工具: ' + toolName });

    const data = scanner.scan();
    const { mergeIntoDB } = require('../scanners/index');
    const result = mergeIntoDB(data);
    res.json({ data: result, error: null });
  } catch (err) {
    res.status(500).json({ data: null, error: err.message });
  }
});

module.exports = router;
