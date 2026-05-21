const { getDB } = require('../db/database');

function validateKey(req, res, next) {
  try {
    const key = req.headers['x-dani-key'] || req.query.key || req.body?.key;
    if (!key) return res.status(401).json({ error: 'API key required. Pass via X-Dani-Key header.' });

    const db = getDB();

    // Reset daily counter if needed
    const today = new Date().toISOString().slice(0, 10);
    db.prepare(`
      UPDATE api_keys SET calls_today = 0, last_reset = ? WHERE last_reset < ?
    `).run(today, today);

    const record = db.prepare('SELECT * FROM api_keys WHERE key = ? AND active = 1').get(key);
    if (!record) return res.status(401).json({ error: 'Invalid or revoked API key.' });

    // Update usage
    db.prepare(`
      UPDATE api_keys SET calls_total = calls_total + 1, calls_today = calls_today + 1, last_used = unixepoch()
      WHERE id = ?
    `).run(record.id);

    // Log the call
    db.prepare(`
      INSERT INTO key_usage_log (key_id, endpoint, status) VALUES (?, ?, 200)
    `).run(record.id, req.params.endpoint || req.path);

    req.apiKey = record;
    next();
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

module.exports = { validateKey };
