// Selfie storage. Kept in its own database so that the main database stays small and fast to sync.
const openDb = require('./sqlite');
const path = require('path');
const { DATA_DIR, online } = require('./db');

// Sized for Turso's 5 GB free plan: keep one year of photos, and never more than 4 GB.
// Only photos are removed. Attendance records are kept.
const KEEP_DAYS = Number(process.env.SELFIE_KEEP_DAYS) || 365;
const MAX_BYTES = (Number(process.env.SELFIE_MAX_MB) || 4000) * 1024 * 1024;

const conn = online
  ? openDb(process.env.SELFIE_DATABASE_URL, { authToken: process.env.SELFIE_AUTH_TOKEN })
  : openDb(path.join(DATA_DIR, 'selfies.db'));

conn.exec('CREATE TABLE IF NOT EXISTS selfies (name TEXT PRIMARY KEY, user_id INTEGER NOT NULL, date TEXT NOT NULL, size INTEGER NOT NULL, data BLOB NOT NULL)');
conn.exec('CREATE INDEX IF NOT EXISTS idx_selfies_date ON selfies(date, size)');

function cleanup() {
  try {
    const cutoff = new Date(Date.now() - KEEP_DAYS * 86400000).toISOString().slice(0, 10);
    conn.prepare('DELETE FROM selfies WHERE date < ?').run(cutoff);
    while (conn.prepare('SELECT COALESCE(SUM(size),0) total FROM selfies').get().total > MAX_BYTES) {
      const oldest = conn.prepare('SELECT MIN(date) d FROM selfies').get().d;
      conn.prepare('DELETE FROM selfies WHERE date = ?').run(oldest);
    }
  } catch (e) { console.error('Selfie cleanup failed:', e.message); }
}
cleanup();
setInterval(cleanup, 12 * 3600 * 1000).unref();

module.exports = {
  save: (name, userId, date, buf) => conn.prepare('INSERT OR REPLACE INTO selfies(name,user_id,date,size,data) VALUES(?,?,?,?,?)').run(name, userId, date, buf.length, buf),
  read: (name) => { const r = conn.prepare('SELECT data FROM selfies WHERE name = ?').get(name); return r ? Buffer.from(r.data) : null; },
  removeUser: (userId) => conn.prepare('DELETE FROM selfies WHERE user_id = ?').run(userId),
};
