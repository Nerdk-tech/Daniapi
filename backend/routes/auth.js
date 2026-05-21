const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const { OAuth2Client } = require('google-auth-library');
const { getDB } = require('../db/database');

const JWT_SECRET = process.env.JWT_SECRET || 'dani-secret-change-in-production';
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const googleClient = new OAuth2Client(GOOGLE_CLIENT_ID);

function signToken(user) {
  return jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: '30d' });
}

// ── Register ─────────────────────────────────────────────────────────────────
router.post('/register', async (req, res) => {
  try {
    const { email, username, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email and password required' });

    const db = getDB();
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) return res.status(409).json({ error: 'Email already registered' });

    const hash = await bcrypt.hash(password, 10);
    const id = uuidv4();
    db.prepare(`
      INSERT INTO users (id, email, username, password)
      VALUES (?, ?, ?, ?)
    `).run(id, email.toLowerCase(), username || null, hash);

    const user = db.prepare('SELECT id, email, username, avatar, plan FROM users WHERE id = ?').get(id);
    res.json({ token: signToken(user), user });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── Login ─────────────────────────────────────────────────────────────────────
router.post('/login', async (req, res) => {
  try {
    const { emailOrUsername, password } = req.body;
    if (!emailOrUsername || !password) return res.status(400).json({ error: 'Credentials required' });

    const db = getDB();
    const user = db.prepare(`
      SELECT * FROM users WHERE email = ? OR username = ?
    `).get(emailOrUsername.toLowerCase(), emailOrUsername);

    if (!user) return res.status(401).json({ error: 'Invalid credentials' });
    if (!user.password) return res.status(401).json({ error: 'Use Google sign-in for this account' });

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) return res.status(401).json({ error: 'Invalid credentials' });

    db.prepare('UPDATE users SET last_login = unixepoch() WHERE id = ?').run(user.id);

    const { password: _, ...safeUser } = user;
    res.json({ token: signToken(safeUser), user: safeUser });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── Google OAuth ───────────────────────────────────────────────────────────────
router.post('/google', async (req, res) => {
  try {
    const { credential } = req.body;
    if (!credential) return res.status(400).json({ error: 'Google credential required' });

    let payload;
    if (GOOGLE_CLIENT_ID) {
      const ticket = await googleClient.verifyIdToken({
        idToken: credential,
        audience: GOOGLE_CLIENT_ID,
      });
      payload = ticket.getPayload();
    } else {
      // Dev mode: decode without verify
      const parts = credential.split('.');
      payload = JSON.parse(Buffer.from(parts[1], 'base64').toString());
    }

    const { sub: googleId, email, name, picture } = payload;
    const db = getDB();

    let user = db.prepare('SELECT * FROM users WHERE google_id = ? OR email = ?').get(googleId, email.toLowerCase());

    if (!user) {
      const id = uuidv4();
      db.prepare(`
        INSERT INTO users (id, email, google_id, avatar, username)
        VALUES (?, ?, ?, ?, ?)
      `).run(id, email.toLowerCase(), googleId, picture, name?.split(' ')[0].toLowerCase() + '_' + id.slice(0, 4));
      user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    } else if (!user.google_id) {
      db.prepare('UPDATE users SET google_id = ?, avatar = ? WHERE id = ?').run(googleId, picture, user.id);
    }

    db.prepare('UPDATE users SET last_login = unixepoch() WHERE id = ?').run(user.id);
    const { password: _, ...safeUser } = user;
    res.json({ token: signToken(safeUser), user: safeUser });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── Verify token (me) ─────────────────────────────────────────────────────────
router.get('/me', (req, res) => {
  try {
    const auth = req.headers.authorization?.split(' ')[1];
    if (!auth) return res.status(401).json({ error: 'No token' });
    const decoded = jwt.verify(auth, JWT_SECRET);
    const db = getDB();
    const user = db.prepare('SELECT id, email, username, avatar, plan, created_at FROM users WHERE id = ?').get(decoded.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ user });
  } catch (e) {
    res.status(401).json({ error: 'Invalid token' });
  }
});

// ── Waitlist ──────────────────────────────────────────────────────────────────
router.post('/waitlist', (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: 'Email required' });
    const db = getDB();
    try {
      db.prepare('INSERT INTO waitlist (email) VALUES (?)').run(email.toLowerCase());
      res.json({ success: true, message: 'Added to waitlist!' });
    } catch {
      res.json({ success: true, message: 'Already on the waitlist!' });
    }
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

module.exports = router;
