const jwt = require('jsonwebtoken');
const JWT_SECRET = process.env.JWT_SECRET || 'dani-secret-change-in-production';

function requireAuth(req, res, next) {
  try {
    const auth = req.headers.authorization?.split(' ')[1];
    if (!auth) return res.status(401).json({ error: 'Authentication required' });
    req.user = jwt.verify(auth, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

module.exports = { requireAuth };
