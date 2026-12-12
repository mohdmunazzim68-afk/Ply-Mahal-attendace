// The libsql driver reads a single null argument as a set of named parameters and fails.
// This wrapper passes it as a normal value, and removes the driver's extra _metadata field from rows.
const Database = require('libsql');

const fix = (args) => (args.length === 1 && args[0] == null ? [[null]] : args);

module.exports = (file, options) => {
  const db = new Database(file, options);
  const prepare = db.prepare.bind(db);
  db.prepare = (sql) => {
    const stmt = prepare(sql);
    const get = stmt.get.bind(stmt), all = stmt.all.bind(stmt), run = stmt.run.bind(stmt);
    stmt.get = (...a) => { const row = get(...fix(a)); if (row) delete row._metadata; return row; };
    stmt.all = (...a) => all(...fix(a));
    stmt.run = (...a) => run(...fix(a));
    return stmt;
  };
  return db;
};
