const express = require('express');
const router = express.Router();
const { getDB } = require('../db/database');
const { requireAuth } = require('../middleware/requireAuth');

router.get('/stats', requireAuth, (req, res) => {
  const db = getDB();
  const keys = db.prepare('SELECT id, type, calls_total FROM api_keys WHERE user_id = ? AND active = 1').all(req.user.id);
  const totalCalls = keys.reduce((a, k) => a + k.calls_total, 0);
  const botKeys = keys.filter(k => k.type === 'bot').length;
  const assistantKeys = keys.filter(k => k.type === 'assistant').length;
  res.json({ totalKeys: keys.length, botKeys, assistantKeys, totalCalls });
});

module.exports = router;
