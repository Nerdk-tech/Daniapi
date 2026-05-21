const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDB } = require('../db/database');
const { requireAuth } = require('../middleware/requireAuth');

const KEY_TYPES = {
  bot: {
    label: 'WhatsApp Bot',
    description: 'Integrate Dani into your WhatsApp bot',
    prefix: 'dani_bot_',
  },
  assistant: {
    label: 'Personal Assistant',
    description: 'Use Dani as your personal WhatsApp assistant',
    prefix: 'dani_asst_',
  },
};

const MAX_KEYS_PER_TYPE = 2;

function generateKey(type) {
  const prefix = KEY_TYPES[type]?.prefix || 'dani_';
  const rand = uuidv4().replace(/-/g, '').slice(0, 32);
  return `${prefix}${rand}`;
}

// ── List user's keys ──────────────────────────────────────────────────────────
router.get('/', requireAuth, (req, res) => {
  const db = getDB();
  const keys = db.prepare(`
    SELECT id, key, name, type, calls_total, calls_today, created_at, last_used, active
    FROM api_keys WHERE user_id = ? ORDER BY created_at DESC
  `).all(req.user.id);
  res.json({ keys });
});

// ── Create a key ──────────────────────────────────────────────────────────────
router.post('/create', requireAuth, (req, res) => {
  try {
    const { type, name } = req.body;
    if (!KEY_TYPES[type]) return res.status(400).json({ error: 'Invalid key type. Must be "bot" or "assistant"' });
    if (!name?.trim()) return res.status(400).json({ error: 'Key name is required' });

    const db = getDB();

    // Enforce max 2 per type per user
    const count = db.prepare(`
      SELECT COUNT(*) as c FROM api_keys WHERE user_id = ? AND type = ? AND active = 1
    `).get(req.user.id, type);

    if (count.c >= MAX_KEYS_PER_TYPE) {
      return res.status(403).json({
        error: `Maximum ${MAX_KEYS_PER_TYPE} ${KEY_TYPES[type].label} keys allowed per account. Delete one to create a new one.`
      });
    }

    const id = uuidv4();
    const key = generateKey(type);
    db.prepare(`
      INSERT INTO api_keys (id, user_id, key, name, type)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, req.user.id, key, name.trim(), type);

    const created = db.prepare('SELECT * FROM api_keys WHERE id = ?').get(id);
    res.json({ key: created });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── Revoke / delete a key ─────────────────────────────────────────────────────
router.delete('/:id', requireAuth, (req, res) => {
  const db = getDB();
  const key = db.prepare('SELECT * FROM api_keys WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!key) return res.status(404).json({ error: 'Key not found' });

  db.prepare('UPDATE api_keys SET active = 0 WHERE id = ?').run(key.id);
  res.json({ success: true });
});

// ── Rename a key ──────────────────────────────────────────────────────────────
router.patch('/:id', requireAuth, (req, res) => {
  const { name } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: 'Name required' });
  const db = getDB();
  const key = db.prepare('SELECT * FROM api_keys WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!key) return res.status(404).json({ error: 'Key not found' });
  db.prepare('UPDATE api_keys SET name = ? WHERE id = ?').run(name.trim(), key.id);
  res.json({ success: true });
});

// ── Key usage stats ────────────────────────────────────────────────────────────
router.get('/:id/usage', requireAuth, (req, res) => {
  const db = getDB();
  const key = db.prepare('SELECT * FROM api_keys WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!key) return res.status(404).json({ error: 'Key not found' });

  const logs = db.prepare(`
    SELECT endpoint, COUNT(*) as calls, date(ts, 'unixepoch') as day
    FROM key_usage_log WHERE key_id = ?
    GROUP BY day, endpoint ORDER BY day DESC LIMIT 30
  `).all(key.id);

  res.json({ key, logs });
});

// ── Key types info (public) ────────────────────────────────────────────────────
router.get('/types/info', (req, res) => {
  res.json({ types: KEY_TYPES, maxPerType: MAX_KEYS_PER_TYPE });
});

module.exports = router;
