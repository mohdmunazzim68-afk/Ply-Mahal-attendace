// The libsql driver reads a single null argument as a set of named parameters and fails.
// This wrapper passes it as a normal value, and removes the driver's extra _metadata field from rows.
const Database = require('libsql');

const fix = (args) => (args.length === 1 && args[0] == null ? [[null]] : args);

// With a synced copy (options.syncUrl), writes go to the online database first. The local copy is refreshed
// right after each write, so that the next screen shows the new data and not the old.
module.exports = (file, options) => {
  const db = new Database(file, options);
  let inTransaction = false;
  const refresh = () => {
    if (!options || !options.syncUrl || inTransaction) return;
    try { db.sync(); } catch (e) { console.error('Database sync failed:', e.message); }
  };
  const exec = db.exec.bind(db);
  db.exec = (sql) => {
    const out = exec(sql);
    if (/^\s*BEGIN/i.test(sql)) inTransaction = true;
    else {
      if (/^\s*(COMMIT|ROLLBACK)/i.test(sql)) inTransaction = false;
      refresh();
    }
    return out;
  };
  const prepare = db.prepare.bind(db);
  db.prepare = (sql) => {
    const stmt = prepare(sql);
    const get = stmt.get.bind(stmt), all = stmt.all.bind(stmt), run = stmt.run.bind(stmt);
    stmt.get = (...a) => { const row = get(...fix(a)); if (row) delete row._metadata; return row; };
    stmt.all = (...a) => all(...fix(a));
    stmt.run = (...a) => { const info = run(...fix(a)); refresh(); return info; };
    return stmt;
  };
  return db;
};
