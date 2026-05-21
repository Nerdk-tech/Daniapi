require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const rateLimit = require('express-rate-limit');
const { initDB } = require('./db/database');

const authRoutes = require('./routes/auth');
const keyRoutes  = require('./routes/keys');
const userRoutes = require('./routes/user');

const app = express();

// ── Middleware ──────────────────────────────────────────────────────────────
app.use(cors({
  origin: process.env.FRONTEND_URL || '*',
  credentials: true,
}));
app.use(express.json());
app.use(express.static(path.join(__dirname, '../frontend')));

// Rate limiting
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 100 });
app.use('/api/', limiter);

// ── DB ──────────────────────────────────────────────────────────────────────
initDB();

// ── Routes ───────────────────────────────────────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api/keys', keyRoutes);
app.use('/api/user', userRoutes);

// ── Dani bot API passthrough (validate key + proxy) ────────────────────────
const { validateKey } = require('./middleware/validateKey');

app.post('/api/dani/:endpoint', validateKey, async (req, res) => {
  const { endpoint } = req.params;
  const axios = require('axios');
  try {
    const upstream = process.env.DANI_UPSTREAM || 'https://apis.prexzyvilla.site';
    const { data } = await axios.post(`${upstream}/${endpoint}`, req.body, { timeout: 30000 });
    res.json({ success: true, data });
  } catch (e) {
    res.status(502).json({ success: false, error: e.message });
  }
});

app.get('/api/dani/:endpoint', validateKey, async (req, res) => {
  const { endpoint } = req.params;
  const axios = require('axios');
  try {
    const upstream = process.env.DANI_UPSTREAM || 'https://apis.prexzyvilla.site';
    const { data } = await axios.get(`${upstream}/${endpoint}`, {
      params: req.query,
      timeout: 30000
    });
    res.json({ success: true, data });
  } catch (e) {
    res.status(502).json({ success: false, error: e.message });
  }
});

// ── Catch-all → frontend ────────────────────────────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

// ── Start ────────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Dani API Platform running on :${PORT}`));
