// One small wrapper for both cases: a file on this computer, or a Turso database online (options.authToken).
// Online, every read and write goes directly to Turso. There is no local copy, so no screen can show old data.
const Database = require('libsql');

// The driver reads a single null argument as a set of named parameters and fails, so pass it as a normal value.
const fix = (args) => (args.length === 1 && args[0] == null ? [[null]] : args);
const clean = (row) => { if (row) delete row._metadata; return row; };
// Turso closes connections that stay idle. Such a request was never run, so it is safe to send it again.
const streamClosed = (e) => /stream (not found|expired|closed)|STREAM_EXPIRED/i.test(`${e.code} ${e.message}`);

module.exports = (file, options) => {
  const online = !!(options && options.authToken);
  let conn = new Database(file, options);
  let inTransaction = false;

  function send(isRead, fn) {
    try { return fn(conn); } catch (e) {
      if (!online || inTransaction || !(isRead || streamClosed(e))) throw e;
      conn = new Database(file, options);
      return fn(conn);
    }
  }

  const db = {
    prepare: (sql) => ({
      get: (...a) => clean(send(true, (c) => c.prepare(sql).get(...fix(a)))),
      all: (...a) => send(true, (c) => c.prepare(sql).all(...fix(a))).map(clean),
      run: (...a) => send(false, (c) => c.prepare(sql).run(...fix(a))),
    }),
    exec: (sql) => send(false, (c) => c.exec(sql)),
    pragma: (text) => conn.pragma(text),
    transaction: (fn) => (...args) => {
      db.exec('BEGIN');
      inTransaction = true;
      try {
        const result = fn(...args);
        conn.exec('COMMIT');
        return result;
      } catch (e) {
        try { conn.exec('ROLLBACK'); } catch { /* the connection is already gone */ }
        throw e;
      } finally { inTransaction = false; }
    },
  };
  return db;
};
