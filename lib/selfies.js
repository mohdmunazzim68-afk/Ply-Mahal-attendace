// Selfie storage. Kept in its own database so that the main database stays small and fast to sync.
const openDb = require('./sqlite');
const path = require('path');
const { DATA_DIR, online } = require('./db');

// Sized for Turso's 5 GB free plan: keep one year of photos, and never more than 4 GB.
// Only photos are removed. Attendance records are kept.
const KEEP_DAYS = Number(process.env.SELFIE_KEEP_DAYS) || 365;
const MAX_BYTES = (Number(process.env.SELFIE_MAX_MB) || 4000) * 1024 * 1024;

const open = () => (online
  ? openDb(process.env.SELFIE_DATABASE_URL, { authToken: process.env.SELFIE_AUTH_TOKEN })
  : openDb(path.join(DATA_DIR, 'selfies.db')));
let conn = open();

// An idle online connection can be closed by the server, so reconnect once and retry.
function run(fn) {
  try { return fn(conn); } catch (e) {
    if (!online) throw e;
    conn = open();
    return fn(conn);
  }
}

run((c) => {
  c.exec('CREATE TABLE IF NOT EXISTS selfies (name TEXT PRIMARY KEY, user_id INTEGER NOT NULL, date TEXT NOT NULL, size INTEGER NOT NULL, data BLOB NOT NULL)');
  c.exec('CREATE INDEX IF NOT EXISTS idx_selfies_date ON selfies(date, size)');
});

function cleanup() {
  try {
    const cutoff = new Date(Date.now() - KEEP_DAYS * 86400000).toISOString().slice(0, 10);
    run((c) => c.prepare('DELETE FROM selfies WHERE date < ?').run(cutoff));
    while (run((c) => c.prepare('SELECT COALESCE(SUM(size),0) total FROM selfies').get()).total > MAX_BYTES) {
      const oldest = run((c) => c.prepare('SELECT MIN(date) d FROM selfies').get()).d;
      run((c) => c.prepare('DELETE FROM selfies WHERE date = ?').run(oldest));
    }
  } catch (e) { console.error('Selfie cleanup failed:', e.message); }
}
cleanup();
setInterval(cleanup, 12 * 3600 * 1000).unref();

module.exports = {
  save: (name, userId, date, buf) => run((c) => c.prepare('INSERT OR REPLACE INTO selfies(name,user_id,date,size,data) VALUES(?,?,?,?,?)').run(name, userId, date, buf.length, buf)),
  read: (name) => { const r = run((c) => c.prepare('SELECT data FROM selfies WHERE name = ?').get(name)); return r ? Buffer.from(r.data) : null; },
  removeUser: (userId) => run((c) => c.prepare('DELETE FROM selfies WHERE user_id = ?').run(userId)),
};
