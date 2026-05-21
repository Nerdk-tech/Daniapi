const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '../../dani_platform.db');

let db;

function getDB() {
  if (!db) db = new Database(DB_PATH);
  return db;
}

function initDB() {
  const db = getDB();

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id          TEXT PRIMARY KEY,
      email       TEXT UNIQUE NOT NULL,
      username    TEXT UNIQUE,
      password    TEXT,
      google_id   TEXT UNIQUE,
      avatar      TEXT,
      plan        TEXT DEFAULT 'free',
      created_at  INTEGER DEFAULT (unixepoch()),
      last_login  INTEGER
    );

    CREATE TABLE IF NOT EXISTS api_keys (
      id          TEXT PRIMARY KEY,
      user_id     TEXT NOT NULL,
      key         TEXT UNIQUE NOT NULL,
      name        TEXT NOT NULL,
      type        TEXT NOT NULL,
      calls_total INTEGER DEFAULT 0,
      calls_today INTEGER DEFAULT 0,
      last_reset  TEXT DEFAULT (date('now')),
      created_at  INTEGER DEFAULT (unixepoch()),
      last_used   INTEGER,
      active      INTEGER DEFAULT 1,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS key_usage_log (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      key_id      TEXT NOT NULL,
      endpoint    TEXT,
      status      INTEGER,
      ts          INTEGER DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS waitlist (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      email       TEXT UNIQUE NOT NULL,
      created_at  INTEGER DEFAULT (unixepoch())
    );
  `);

  console.log('✅ Database ready');
}

module.exports = { getDB, initDB };
