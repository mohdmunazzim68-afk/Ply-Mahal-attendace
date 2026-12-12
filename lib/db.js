const openDb = require('./sqlite');
const path = require('path');
const fs = require('fs');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

// With Turso configured, data lives online and survives redeploys. Without it, data is stored in DATA_DIR.
const { TURSO_DATABASE_URL, TURSO_AUTH_TOKEN, SELFIE_DATABASE_URL, SELFIE_AUTH_TOKEN, RENDER } = process.env;
const names = ['TURSO_DATABASE_URL', 'TURSO_AUTH_TOKEN', 'SELFIE_DATABASE_URL', 'SELFIE_AUTH_TOKEN'];
const missing = names.filter((n) => !process.env[n]);
const online = missing.length === 0;
if (!online && (RENDER || missing.length < names.length)) {
  // Refuse to start rather than silently save data on a disk that gets erased.
  throw new Error(`Database settings missing: ${missing.join(', ')}. Add them in Render > Environment.`);
}

// Main database: a local copy (fast reads) that is kept in step with Turso. All writes go to Turso.
const db = online
  ? openDb(path.join(DATA_DIR, 'replica.db'), { syncUrl: TURSO_DATABASE_URL, authToken: TURSO_AUTH_TOKEN, syncPeriod: 60 })
  : openDb(path.join(DATA_DIR, 'plymahal.db'));
if (online) db.sync();
else { db.pragma('journal_mode = WAL'); db.pragma('foreign_keys = ON'); }

db.exec(`
CREATE TABLE IF NOT EXISTS departments (id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL);
CREATE TABLE IF NOT EXISTS shifts (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL,
  start TEXT NOT NULL DEFAULT '09:30', end TEXT NOT NULL DEFAULT '18:30',
  grace_in INTEGER NOT NULL DEFAULT 15, grace_out INTEGER NOT NULL DEFAULT 15,
  min_half INTEGER NOT NULL DEFAULT 270,   -- minutes: less work than this = Absent
  min_full INTEGER NOT NULL DEFAULT 480    -- minutes: this much or more = Full day
);
CREATE TABLE IF NOT EXISTS offices (id INTEGER PRIMARY KEY, name TEXT NOT NULL, lat REAL NOT NULL, lng REAL NOT NULL, radius INTEGER NOT NULL DEFAULT 200);
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY, emp_id TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('owner','hr','manager','employee')),
  password_hash TEXT NOT NULL, email TEXT, phone TEXT,
  department_id INTEGER REFERENCES departments(id), designation TEXT,
  shift_id INTEGER REFERENCES shifts(id), office_id INTEGER REFERENCES offices(id),
  base_salary REAL NOT NULL DEFAULT 0, dob TEXT, doj TEXT,
  bank_name TEXT, account_no TEXT, ifsc TEXT,
  active INTEGER NOT NULL DEFAULT 1, created_by INTEGER, created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS punches (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), date TEXT NOT NULL,
  in_time TEXT, out_time TEXT,
  in_lat REAL, in_lng REAL, in_selfie TEXT, out_lat REAL, out_lng REAL, out_selfie TEXT,
  source TEXT DEFAULT 'app', UNIQUE(user_id, date)
);
CREATE TABLE IF NOT EXISTS punch_logs (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), date TEXT NOT NULL, n INTEGER NOT NULL,
  in_time TEXT NOT NULL, out_time TEXT,
  in_lat REAL, in_lng REAL, in_selfie TEXT, out_lat REAL, out_lng REAL, out_selfie TEXT,
  UNIQUE(user_id, date, n)
);
CREATE TABLE IF NOT EXISTS overrides (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, date TEXT NOT NULL,
  status TEXT, waive_late INTEGER NOT NULL DEFAULT 0, note TEXT, by_id INTEGER, at TEXT DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, date)
);
CREATE TABLE IF NOT EXISTS leaves (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, type TEXT NOT NULL CHECK(type IN ('CL','PL','HWP')),
  date TEXT NOT NULL, reason TEXT, status TEXT NOT NULL DEFAULT 'pending',
  decided_by INTEGER, decided_at TEXT, decision_note TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS corrections (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, date TEXT NOT NULL,
  in_time TEXT, out_time TEXT, reason TEXT, status TEXT NOT NULL DEFAULT 'pending',
  decided_by INTEGER, decided_at TEXT, decision_note TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS payslip_requests (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, month TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending', decided_by INTEGER, decided_at TEXT, decision_note TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS posts (id INTEGER PRIMARY KEY, author_id INTEGER NOT NULL, text TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS wishes (
  id INTEGER PRIMARY KEY, from_id INTEGER NOT NULL, to_id INTEGER, post_id INTEGER,
  text TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS audit (
  id INTEGER PRIMARY KEY, at TEXT DEFAULT CURRENT_TIMESTAMP, actor_id INTEGER, actor_name TEXT,
  action TEXT NOT NULL, entity TEXT, entity_id TEXT, old_value TEXT, new_value TEXT
);
CREATE INDEX IF NOT EXISTS idx_punch_date ON punches(date);
CREATE INDEX IF NOT EXISTS idx_leaves_user ON leaves(user_id, date);
`);

const DEFAULTS = {
  company_name: 'Ply Mahal Bareilly',
  max_employees: '50',
  weekly_off: '4',          // 0=Sun ... 4=Thursday
  leave_per_month: '1',     // CL + PL combined
  late_count_for_halfday: '3',
};
const ins = db.prepare('INSERT OR IGNORE INTO settings(key,value) VALUES(?,?)');
for (const [k, v] of Object.entries(DEFAULTS)) ins.run(k, v);

if (!db.prepare('SELECT COUNT(*) c FROM shifts').get().c) {
  db.prepare("INSERT INTO shifts(name,start,end) VALUES('General Day Shift','09:30','18:30')").run();
}

const getSettings = () => Object.fromEntries(db.prepare('SELECT key,value FROM settings').all().map(r => [r.key, r.value]));
const setSetting = (k, v) => db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(k, String(v));

function audit(actor, action, entity, entityId, oldV, newV) {
  db.prepare('INSERT INTO audit(actor_id,actor_name,action,entity,entity_id,old_value,new_value) VALUES(?,?,?,?,?,?,?)')
    .run(actor ? actor.id : null, actor ? `${actor.name} (${actor.emp_id})` : 'system', action, entity, entityId == null ? null : String(entityId),
      oldV == null ? null : JSON.stringify(oldV), newV == null ? null : JSON.stringify(newV));
}

module.exports = { db, DATA_DIR, online, getSettings, setSetting, audit };
