const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const path = require('path');
const { db, getSettings, setSetting, audit } = require('./lib/db');
const selfies = require('./lib/selfies');
const T = require('./lib/time');
const { monthData, preload, leaveBalance } = require('./lib/engine');
const { buildMuster, buildPayslip, buildTeam } = require('./lib/reports');

const app = express();
app.use(express.json({ limit: '3mb' }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/api', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

const ADMIN = ['owner', 'hr', 'manager'];
const isAdmin = (u) => ADMIN.includes(u.role);
const wrap = (fn) => (req, res) => { try { const r = fn(req, res); if (r && r.catch) r.catch(e => fail(res, e)); } catch (e) { fail(res, e); } };
const fail = (res, e) => { if (e.status) return res.status(e.status).json({ error: e.message }); console.error(e); res.status(500).json({ error: 'Server error' }); };
const err = (status, message) => Object.assign(new Error(message), { status });
const str = (v, max = 200) => (v == null ? null : String(v).trim().slice(0, max) || null);
const pub = (u) => { if (!u) return null; const { password_hash, ...r } = u; return r; };

function auth(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : req.query.t;
  const s = token && db.prepare('SELECT user_id FROM sessions WHERE token=?').get(token);
  const u = s && db.prepare('SELECT * FROM users WHERE id=? AND active=1').get(s.user_id);
  if (!u) return res.status(401).json({ error: 'Please sign in to continue.' });
  req.user = u; req.token = token; next();
}
const adminOnly = (req, res, next) => (isAdmin(req.user) ? next() : res.status(403).json({ error: 'Only the Owner, HR or a Manager can do this.' }));
const ownerOnly = (req, res, next) => (req.user.role === 'owner' ? next() : res.status(403).json({ error: 'Only the Owner can do this.' }));

// Forgotten Owner password: add OWNER_RESET_PASSWORD in the hosting environment, deploy, then remove it.
// Only someone with access to the hosting account can do this.
function resetOwnerPassword(password) {
  if (!password) return;
  if (password.length < 6) return console.error('Owner reset: FAILED - OWNER_RESET_PASSWORD must be at least 6 characters.');
  const owner = db.prepare("SELECT id, emp_id FROM users WHERE role='owner'").get();
  if (!owner) return console.error('Owner reset: no Owner account exists yet. Open the app to create one.');
  db.prepare('UPDATE users SET password_hash=?, active=1 WHERE id=?').run(bcrypt.hashSync(password, 10), owner.id);
  db.prepare('DELETE FROM sessions WHERE user_id=?').run(owner.id);
  audit(null, 'owner_password_reset', 'user', owner.id);
  console.log(`Owner reset: DONE. Owner ID is "${owner.emp_id}". Now remove OWNER_RESET_PASSWORD from the environment.`);
}
resetOwnerPassword(process.env.OWNER_RESET_PASSWORD);

// ---------- Setup & login ----------
app.get('/api/setup', wrap((req, res) => {
  const has = db.prepare('SELECT COUNT(*) c FROM users').get().c > 0;
  res.json({ needsSetup: !has, company: getSettings().company_name });
}));
app.post('/api/setup', wrap((req, res) => {
  if (db.prepare('SELECT COUNT(*) c FROM users').get().c) throw err(403, 'Setup has already been completed.');
  const { name, emp_id, password } = req.body;
  if (!name || !emp_id || !password || password.length < 6) throw err(400, 'Enter a name, ID and a password of at least 6 characters.');
  const id = db.prepare("INSERT INTO users(emp_id,name,role,password_hash) VALUES(?,?,'owner',?)").run(str(emp_id, 30), str(name, 80), bcrypt.hashSync(password, 10)).lastInsertRowid;
  audit({ id, name, emp_id }, 'owner_created', 'user', id, null, { name, emp_id });
  res.json({ ok: true });
}));
const attempts = new Map();
app.post('/api/login', wrap((req, res) => {
  const { emp_id, password } = req.body;
  const key = req.ip + '|' + emp_id;
  const a = attempts.get(key) || { n: 0, t: Date.now() };
  if (a.n >= 8 && Date.now() - a.t < 10 * 60 * 1000) throw err(429, 'Too many failed attempts. Please try again after 10 minutes.');
  const u = db.prepare('SELECT * FROM users WHERE lower(emp_id)=lower(?) AND active=1').get(String(emp_id || '').trim());
  if (!u || !bcrypt.compareSync(String(password || ''), u.password_hash)) { attempts.set(key, { n: a.n + 1, t: a.t }); throw err(401, 'Incorrect ID or password.'); }
  attempts.delete(key);
  const token = crypto.randomBytes(24).toString('hex');
  db.prepare('INSERT INTO sessions(token,user_id) VALUES(?,?)').run(token, u.id);
  res.json({ token, user: pub(u) });
}));
app.post('/api/logout', auth, wrap((req, res) => { db.prepare('DELETE FROM sessions WHERE token=?').run(req.token); res.json({ ok: true }); }));
app.get('/api/me', auth, wrap((req, res) => {
  const u = pub(req.user);
  u.dept = u.department_id ? (db.prepare('SELECT name FROM departments WHERE id=?').get(u.department_id) || {}).name : null;
  res.json({ user: u, settings: getSettings(), now: T.nowIST() });
}));
app.post('/api/password', auth, wrap((req, res) => {
  const { old_password, new_password } = req.body;
  if (!bcrypt.compareSync(String(old_password || ''), req.user.password_hash)) throw err(400, 'The current password is incorrect.');
  if (!new_password || new_password.length < 6) throw err(400, 'The new password must be at least 6 characters.');
  db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(bcrypt.hashSync(new_password, 10), req.user.id);
  audit(req.user, 'password_changed', 'user', req.user.id);
  res.json({ ok: true });
}));

// ---------- Punch ----------
function haversine(la1, lo1, la2, lo2) {
  const R = 6371000, r = (x) => (x * Math.PI) / 180;
  const a = Math.sin(r(la2 - la1) / 2) ** 2 + Math.cos(r(la1)) * Math.cos(r(la2)) * Math.sin(r(lo2 - lo1) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
function saveSelfie(user, date, kind, data, n = 1) {
  const m = /^data:image\/jpeg;base64,(.+)$/.exec(data || '');
  if (!m) throw err(400, 'A selfie is required.');
  const buf = Buffer.from(m[1], 'base64');
  if (buf.length > 600 * 1024) throw err(400, 'The selfie image is too large.');
  const name = `${user.id}_${date}_${kind}${n}.jpg`;
  selfies.save(name, user.id, date, buf);
  return name;
}
app.get('/api/punch/today', auth, wrap((req, res) => {
  const now = T.nowIST();
  const logs = db.prepare('SELECT n,in_time,out_time FROM punch_logs WHERE user_id=? AND date=? ORDER BY n').all(req.user.id, now.date);
  const p = logs.length ? { in_time: logs[0].in_time, out_time: logs[logs.length - 1].out_time } : null;
  const shift = db.prepare('SELECT * FROM shifts WHERE id=?').get(req.user.shift_id) || db.prepare('SELECT * FROM shifts ORDER BY id LIMIT 1').get();
  const office = req.user.office_id ? db.prepare('SELECT * FROM offices WHERE id=?').get(req.user.office_id) : null;
  const weeklyOff = T.dow(now.date) === Number(getSettings().weekly_off);
  res.json({ now, punch: p, sessions: logs, open: logs.length > 0 && !logs[logs.length - 1].out_time, shift, office, weeklyOff });
}));
app.post('/api/punch', auth, wrap((req, res) => {
  const { type, lat, lng, selfie } = req.body;
  if (req.user.role === 'owner') throw err(400, 'Attendance is not tracked for the Owner.');
  if (!['in', 'out'].includes(type)) throw err(400, 'Invalid request.');
  const now = T.nowIST();
  const office = req.user.office_id ? db.prepare('SELECT * FROM offices WHERE id=?').get(req.user.office_id) : null;
  if (office) {
    if (typeof lat !== 'number' || typeof lng !== 'number') throw err(400, 'Please turn on location. GPS is required.');
    const dist = Math.round(haversine(lat, lng, office.lat, office.lng));
    if (dist > office.radius) throw err(403, `You are ${dist} m away from ${office.name} (limit ${office.radius} m). Punch not recorded.`);
  }
  const logs = db.prepare('SELECT * FROM punch_logs WHERE user_id=? AND date=? ORDER BY n').all(req.user.id, now.date);
  const last = logs[logs.length - 1];
  if (type === 'in' && last && !last.out_time) throw err(400, 'You are already punched in. Please punch out.');
  if (type === 'out' && (!last || last.out_time)) throw err(400, 'Please punch in first.');
  if (type === 'in' && logs.length >= 6) throw err(400, 'You cannot punch in more than 6 times in a day.');
  const n = type === 'in' ? logs.length + 1 : last.n;
  const selfieName = saveSelfie(req.user, now.date, type, selfie, n);
  const day = db.prepare('SELECT * FROM punches WHERE user_id=? AND date=?').get(req.user.id, now.date);
  if (type === 'in') {
    db.prepare('INSERT INTO punch_logs(user_id,date,n,in_time,in_lat,in_lng,in_selfie) VALUES(?,?,?,?,?,?,?)').run(req.user.id, now.date, n, now.time, lat ?? null, lng ?? null, selfieName);
    if (!day) db.prepare('INSERT INTO punches(user_id,date,in_time,in_lat,in_lng,in_selfie) VALUES(?,?,?,?,?,?)').run(req.user.id, now.date, now.time, lat ?? null, lng ?? null, selfieName);
  } else {
    db.prepare('UPDATE punch_logs SET out_time=?,out_lat=?,out_lng=?,out_selfie=? WHERE user_id=? AND date=? AND n=?').run(now.time, lat ?? null, lng ?? null, selfieName, req.user.id, now.date, n);
    db.prepare('UPDATE punches SET out_time=?,out_lat=?,out_lng=?,out_selfie=? WHERE user_id=? AND date=?').run(now.time, lat ?? null, lng ?? null, selfieName, req.user.id, now.date);
  }
  res.json({ ok: true, time: now.time, n });
}));
app.get('/api/selfie/:kind/:userId/:date', auth, wrap((req, res) => {
  const uid = Number(req.params.userId);
  if (uid !== req.user.id && !isAdmin(req.user)) throw err(403, 'You do not have permission to do this.');
  const m = /^(in|out)(\d)$/.exec(req.params.kind);
  if (!T.isDate(req.params.date) || !m) throw err(400, 'Invalid request.');
  const buf = selfies.read(`${uid}_${req.params.date}_${m[1]}${m[2]}.jpg`);
  if (!buf) throw err(404, 'Selfie not found.');
  res.type('image/jpeg').send(buf);
}));

// ---------- Attendance / reports ----------
function targetUser(req) {
  const id = Number(req.query.user_id || req.user.id);
  if (id !== req.user.id && !isAdmin(req.user)) throw err(403, 'You do not have permission to do this.');
  const u = db.prepare('SELECT * FROM users WHERE id=?').get(id);
  if (!u) throw err(404, 'Employee not found.');
  return u;
}
app.get('/api/attendance', auth, wrap((req, res) => {
  const ym = req.query.month || T.nowIST().month;
  if (!T.isYM(ym)) throw err(400, 'Invalid month.');
  const u = targetUser(req);
  const md = monthData(u, ym);
  res.json({ user: { id: u.id, name: u.name, emp_id: u.emp_id, base_salary: isAdmin(req.user) || u.id === req.user.id ? u.base_salary : null }, ...md, leave: leaveBalance(u.id, ym) });
}));
// Daily punch report (one day, all staff or own) / Monthly punch report = /api/attendance
app.get('/api/report/daily', auth, wrap((req, res) => {
  const date = req.query.date || T.nowIST().date;
  if (!T.isDate(date)) throw err(400, 'Invalid date.');
  const ym = date.slice(0, 7);
  const users = isAdmin(req.user)
    ? db.prepare("SELECT * FROM users WHERE active=1 AND role!='owner' ORDER BY name").all()
    : [req.user];
  const pre = preload(ym);
  const rows = users.map(u => {
    const md = monthData(u, ym, { pre });
    const d = md.days.find(x => x.date === date);
    return { shift: md.shift.name, user_id: u.id, name: u.name, emp_id: u.emp_id, status: d.status, in: d.in, out: d.out, wh: d.wh, late: d.late, lateMin: d.lateMin, note: d.note, sessions: d.sessions || [], breakMin: d.breakMin || 0 };
  });
  res.json({ date, rows });
}));
app.get('/api/dashboard', auth, adminOnly, wrap((req, res) => {
  const now = T.nowIST();
  const users = db.prepare("SELECT * FROM users WHERE active=1 AND role!='owner'").all();
  const c = { total: users.length, P: 0, HD: 0, A: 0, WO: 0, leave: 0, notIn: 0 };
  const pre = preload(now.month);
  for (const u of users) {
    const d = monthData(u, now.month, { pre }).days.find(x => x.date === now.date);
    if (!d) continue;
    if (d.status === 'P') c.P++; else if (d.status === 'HD') c.HD++; else if (d.status === 'WO') c.WO++;
    else if (d.status === 'PL' || d.status === 'CL') c.leave++; else if (d.status === 'A') c.A++; else c.notIn++;
  }
  const pending = {
    leaves: db.prepare("SELECT COUNT(*) c FROM leaves WHERE status='pending'").get().c,
    corrections: db.prepare("SELECT COUNT(*) c FROM corrections WHERE status='pending'").get().c,
    payslips: db.prepare("SELECT COUNT(*) c FROM payslip_requests WHERE status='pending'").get().c,
  };
  res.json({ date: now.date, counts: c, pending });
}));
app.get('/api/muster', auth, adminOnly, wrap(async (req, res) => {
  const ym = req.query.month || T.nowIST().month;
  if (!T.isYM(ym)) throw err(400, 'Invalid month.');
  const buf = await buildMuster(ym);
  audit(req.user, 'muster_downloaded', 'muster', ym);
  res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="Attendance_Muster_Roll_${ym}.xlsx"` });
  res.send(Buffer.from(buf));
}));

// ---------- Leaves ----------
app.get('/api/leaves', auth, wrap((req, res) => {
  const adminView = isAdmin(req.user) && req.query.all === '1';
  const rows = db.prepare(`SELECT l.*, u.name, u.emp_id FROM leaves l JOIN users u ON u.id=l.user_id
    ${adminView ? '' : 'WHERE l.user_id=?'} ORDER BY l.status='pending' DESC, l.date DESC LIMIT 300`).all(...(adminView ? [] : [req.user.id]));
  res.json({ rows, balance: leaveBalance(req.user.id, T.nowIST().month) });
}));
app.post('/api/leaves', auth, wrap((req, res) => {
  const { type, date, reason } = req.body;
  if (!['CL', 'PL', 'HWP'].includes(type) || !T.isDate(date)) throw err(400, 'Select a valid leave type and date.');
  if (req.user.role === 'owner') throw err(400, 'Leave does not apply to the Owner.');
  if (db.prepare("SELECT 1 FROM leaves WHERE user_id=? AND date=? AND status IN ('pending','approved')").get(req.user.id, date)) throw err(400, 'A request already exists for this date.');
  if (type !== 'HWP') {
    const b = leaveBalance(req.user.id, date.slice(0, 7));
    if (b.remaining < 1) throw err(400, `You have already used your paid leave quota for this month (${b.quota}, CL + PL combined).`);
  }
  const id = db.prepare('INSERT INTO leaves(user_id,type,date,reason) VALUES(?,?,?,?)').run(req.user.id, type, date, str(reason, 300)).lastInsertRowid;
  audit(req.user, 'leave_requested', 'leave', id, null, { type, date });
  res.json({ ok: true });
}));
function decide(table, req, extra) {
  const id = Number(req.params.id), { decision, note } = req.body;
  if (!['approved', 'rejected'].includes(decision)) throw err(400, 'Invalid decision.');
  const row = db.prepare(`SELECT * FROM ${table} WHERE id=?`).get(id);
  if (!row) throw err(404, 'Request not found.');
  if (row.status !== 'pending') throw err(400, 'This request has already been processed.');
  db.prepare(`UPDATE ${table} SET status=?,decided_by=?,decided_at=CURRENT_TIMESTAMP,decision_note=? WHERE id=?`).run(decision, req.user.id, str(note, 300), id);
  audit(req.user, `${table}_${decision}`, table, id, { status: 'pending' }, { status: decision, note });
  if (extra && decision === 'approved') extra(row);
  return row;
}
app.post('/api/leaves/:id/decide', auth, adminOnly, wrap((req, res) => { decide('leaves', req); res.json({ ok: true }); }));
app.post('/api/leaves/:id/cancel', auth, wrap((req, res) => {
  const l = db.prepare('SELECT * FROM leaves WHERE id=? AND user_id=?').get(Number(req.params.id), req.user.id);
  if (!l || l.status !== 'pending') throw err(400, 'This request cannot be cancelled.');
  db.prepare("UPDATE leaves SET status='cancelled' WHERE id=?").run(l.id); res.json({ ok: true });
}));

// ---------- Attendance correction ----------
app.get('/api/corrections', auth, wrap((req, res) => {
  const adminView = isAdmin(req.user) && req.query.all === '1';
  const rows = db.prepare(`SELECT c.*, u.name, u.emp_id FROM corrections c JOIN users u ON u.id=c.user_id
    ${adminView ? '' : 'WHERE c.user_id=?'} ORDER BY c.status='pending' DESC, c.date DESC LIMIT 300`).all(...(adminView ? [] : [req.user.id]));
  res.json({ rows });
}));
app.post('/api/corrections', auth, wrap((req, res) => {
  const { date, in_time, out_time, reason } = req.body;
  if (!T.isDate(date) || date > T.nowIST().date) throw err(400, 'Select a valid date (today or earlier).');
  const ok = (t) => !t || /^\d{2}:\d{2}$/.test(t);
  if (!ok(in_time) || !ok(out_time) || (!in_time && !out_time)) throw err(400, 'Enter the In time or Out time (HH:MM).');
  if (!reason) throw err(400, 'Please enter a reason.');
  const id = db.prepare('INSERT INTO corrections(user_id,date,in_time,out_time,reason) VALUES(?,?,?,?,?)').run(req.user.id, date, in_time || null, out_time || null, str(reason, 300)).lastInsertRowid;
  audit(req.user, 'correction_requested', 'correction', id, null, { date, in_time, out_time });
  res.json({ ok: true });
}));
function applyPunchEdit(actor, userId, date, inT, outT, why) {
  const old = db.prepare('SELECT * FROM punches WHERE user_id=? AND date=?').get(userId, date);
  const oldLogs = db.prepare('SELECT n,in_time,out_time FROM punch_logs WHERE user_id=? AND date=? ORDER BY n').all(userId, date);
  if (oldLogs.length) {
    // take first IN / last OUT from old sessions, apply the edit, then drop the sessions (treated as one session after editing)
    const fi = oldLogs[0].in_time, lo = [...oldLogs].reverse().find(l => l.out_time);
    db.prepare('UPDATE punches SET in_time=?, out_time=? WHERE user_id=? AND date=?').run(fi, lo ? lo.out_time : null, userId, date);
    db.prepare('DELETE FROM punch_logs WHERE user_id=? AND date=?').run(userId, date);
    if (old) { old.in_time = fi; old.out_time = lo ? lo.out_time : null; old.sessions = oldLogs.length; }
  }
  const norm = (t) => (t ? (t.length === 5 ? t + ':00' : t) : null);
  if (old) db.prepare('UPDATE punches SET in_time=COALESCE(?,in_time), out_time=COALESCE(?,out_time), source=? WHERE id=?').run(norm(inT), norm(outT), 'edited', old.id);
  else db.prepare('INSERT INTO punches(user_id,date,in_time,out_time,source) VALUES(?,?,?,?,?)').run(userId, date, norm(inT), norm(outT), 'edited');
  audit(actor, 'punch_edited', 'punch', `${userId}:${date}`, old ? { in: old.in_time, out: old.out_time } : null, { in: inT || (old && old.in_time), out: outT || (old && old.out_time), why });
}
app.post('/api/corrections/:id/decide', auth, adminOnly, wrap((req, res) => {
  decide('corrections', req, (r) => applyPunchEdit(req.user, r.user_id, r.date, r.in_time, r.out_time, 'correction #' + r.id));
  res.json({ ok: true });
}));

// ---------- Pay slips ----------
app.get('/api/payslips', auth, wrap((req, res) => {
  const adminView = isAdmin(req.user) && req.query.all === '1';
  const rows = db.prepare(`SELECT r.*, u.name, u.emp_id FROM payslip_requests r JOIN users u ON u.id=r.user_id
    ${adminView ? '' : 'WHERE r.user_id=?'} ORDER BY r.status='pending' DESC, r.month DESC, r.id DESC LIMIT 300`).all(...(adminView ? [] : [req.user.id]));
  res.json({ rows });
}));
app.post('/api/payslips/request', auth, wrap((req, res) => {
  const months = [...new Set(req.body.months || [])];
  if (!months.length || months.length > 12 || !months.every(T.isYM)) throw err(400, 'Please select at least one month.');
  const cur = T.nowIST().month;
  let n = 0;
  for (const m of months) {
    if (m >= cur) continue; // only after the month has ended
    if (db.prepare("SELECT 1 FROM payslip_requests WHERE user_id=? AND month=? AND status IN ('pending','approved')").get(req.user.id, m)) continue;
    const id = db.prepare('INSERT INTO payslip_requests(user_id,month) VALUES(?,?)').run(req.user.id, m).lastInsertRowid;
    audit(req.user, 'payslip_requested', 'payslip', id, null, { month: m }); n++;
  }
  if (!n) throw err(400, 'No new request was created. A slip for the current month is available after the month ends, or a request already exists.');
  res.json({ ok: true, created: n });
}));
app.post('/api/payslips/:id/decide', auth, adminOnly, wrap((req, res) => { decide('payslip_requests', req); res.json({ ok: true }); }));
app.get('/api/payslips/:id/pdf', auth, wrap(async (req, res) => {
  const r = db.prepare('SELECT * FROM payslip_requests WHERE id=?').get(Number(req.params.id));
  if (!r) throw err(404, 'Pay slip not found.');
  if (r.user_id !== req.user.id && !isAdmin(req.user)) throw err(403, 'You do not have permission to do this.');
  if (r.status !== 'approved' && !(isAdmin(req.user) && req.query.preview === '1')) throw err(403, 'This request has not been approved yet.');
  const u = db.prepare('SELECT * FROM users WHERE id=?').get(r.user_id);
  const buf = await buildPayslip(u, r.month);
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="PaySlip_${u.emp_id}_${r.month}.pdf"` });
  res.send(buf);
}));

// ---------- Payroll (Owner/HR/Manager): monthly summary for all staff ----------
app.get('/api/payroll', auth, adminOnly, wrap((req, res) => {
  const ym = req.query.month || T.nowIST().month;
  if (!T.isYM(ym) || ym > T.nowIST().month) throw err(400, 'Invalid month.');
  const pre = preload(ym);
  const rows = db.prepare("SELECT * FROM users WHERE active=1 AND role!='owner' ORDER BY name").all().map(u => {
    const s = monthData(u, ym, { pre }).summary;
    return { user_id: u.id, name: u.name, emp_id: u.emp_id, email: u.email, bank_name: u.bank_name, base_salary: u.base_salary,
      P: s.P, HD: s.HD, WO: s.WO, PL: s.PL, A: s.A, payable: s.payable, days: s.daysInMonth, net: s.gross };
  });
  res.json({ month: ym, rows });
}));
app.get('/api/payroll/:userId/pdf', auth, adminOnly, wrap(async (req, res) => {
  const ym = req.query.month;
  if (!T.isYM(ym) || ym > T.nowIST().month) throw err(400, 'Invalid month.');
  const u = db.prepare("SELECT * FROM users WHERE id=? AND role!='owner'").get(Number(req.params.userId));
  if (!u) throw err(404, 'Employee not found.');
  const buf = await buildPayslip(u, ym);
  audit(req.user, 'payslip_downloaded', 'payslip', `${u.emp_id}:${ym}`);
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="PaySlip_${u.emp_id}_${ym}.pdf"` });
  res.send(buf);
}));

// ---------- Profile / KYC ----------
app.put('/api/profile', auth, wrap((req, res) => {
  const { name, bank_name, account_no, ifsc, phone } = req.body;
  const old = { name: req.user.name, bank_name: req.user.bank_name, account_no: req.user.account_no, ifsc: req.user.ifsc, phone: req.user.phone };
  const nv = { name: str(name, 80) || req.user.name, bank_name: str(bank_name, 80), account_no: str(account_no, 30), ifsc: str(ifsc, 15) && str(ifsc, 15).toUpperCase(), phone: str(phone, 20) };
  if (nv.ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(nv.ifsc)) throw err(400, 'Invalid IFSC code (example: SBIN0001234).');
  if (nv.account_no && !/^\d{6,20}$/.test(nv.account_no)) throw err(400, 'The account number must be 6 to 20 digits.');
  db.prepare('UPDATE users SET name=?,bank_name=?,account_no=?,ifsc=?,phone=? WHERE id=?').run(nv.name, nv.bank_name, nv.account_no, nv.ifsc, nv.phone, req.user.id);
  audit(req.user, 'kyc_updated', 'user', req.user.id, old, nv);
  res.json({ ok: true });
}));

// ---------- Celebration wall ----------
app.get('/api/celebrations', auth, wrap((req, res) => {
  const now = T.nowIST(), md = now.date.slice(5);
  const users = db.prepare("SELECT id,name,emp_id,dob,doj FROM users WHERE active=1 AND dob IS NOT NULL AND dob!=''").all();
  const mine = (u) => u.dob.slice(5);
  const today = users.filter(u => mine(u) === md);
  const upcoming = users.filter(u => mine(u) > md && mine(u).slice(0, 2) === md.slice(0, 2)).sort((a, b) => mine(a).localeCompare(mine(b)));
  const wishes = db.prepare(`SELECT w.*, f.name from_name, t.name to_name FROM wishes w JOIN users f ON f.id=w.from_id LEFT JOIN users t ON t.id=w.to_id
    WHERE substr(w.created_at,1,10) >= date('now','-2 day') ORDER BY w.id DESC LIMIT 60`).all();
  const posts = db.prepare('SELECT p.*, u.name author FROM posts p JOIN users u ON u.id=p.author_id ORDER BY p.id DESC LIMIT 20').all();
  res.json({ today: today.map(u => ({ id: u.id, name: u.name })), upcoming: upcoming.map(u => ({ id: u.id, name: u.name, dob: u.dob.slice(5) })), wishes, posts });
}));
app.post('/api/posts', auth, adminOnly, wrap((req, res) => {
  const text = str(req.body.text, 500); if (!text) throw err(400, 'Please enter a message.');
  const id = db.prepare('INSERT INTO posts(author_id,text) VALUES(?,?)').run(req.user.id, text).lastInsertRowid;
  audit(req.user, 'post_created', 'post', id, null, { text }); res.json({ ok: true });
}));
app.delete('/api/posts/:id', auth, adminOnly, wrap((req, res) => { db.prepare('DELETE FROM posts WHERE id=?').run(Number(req.params.id)); audit(req.user, 'post_deleted', 'post', req.params.id); res.json({ ok: true }); }));
app.post('/api/wishes', auth, wrap((req, res) => {
  const text = str(req.body.text, 200); if (!text) throw err(400, 'Please enter a message.');
  const to = req.body.to_id ? Number(req.body.to_id) : null;
  if (to && !db.prepare('SELECT 1 FROM users WHERE id=? AND active=1').get(to)) throw err(404, 'Employee not found.');
  db.prepare('INSERT INTO wishes(from_id,to_id,text) VALUES(?,?,?)').run(req.user.id, to, text); res.json({ ok: true });
}));

// ---------- Admin: employees ----------
const empSel = `SELECT u.*, d.name dept, s.name shift_name, o.name office_name FROM users u
  LEFT JOIN departments d ON d.id=u.department_id LEFT JOIN shifts s ON s.id=u.shift_id LEFT JOIN offices o ON o.id=u.office_id`;
app.get('/api/employees', auth, adminOnly, wrap((req, res) => {
  const rows = db.prepare(`${empSel} WHERE u.role!='owner' ORDER BY u.active DESC, u.name`).all().map(pub);
  const used = db.prepare("SELECT COUNT(*) c FROM users WHERE role='employee' AND active=1").get().c;
  res.json({ rows, used, max: Number(getSettings().max_employees) });
}));
app.get('/api/employees/export', auth, adminOnly, wrap(async (req, res) => {
  const rows = db.prepare(`${empSel} WHERE u.role!='owner' ORDER BY u.active DESC, u.name`).all().map(pub);
  const buf = await buildTeam(rows);
  audit(req.user, 'team_exported', 'user', null);
  res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': 'attachment; filename="Team_List.xlsx"' });
  res.send(Buffer.from(buf));
}));
function nextEmpId() {
  const n = db.prepare("SELECT COUNT(*)+1 n FROM users").get().n;
  let id; let i = n;
  do { id = 'PM-' + String(i++).padStart(3, '0'); } while (db.prepare('SELECT 1 FROM users WHERE emp_id=?').get(id));
  return id;
}
const genPw = () => String(Math.floor(100000 + Math.random() * 900000));
app.post('/api/employees', auth, adminOnly, wrap((req, res) => {
  const b = req.body;
  const role = b.role || 'employee';
  if (!['employee', 'hr', 'manager'].includes(role)) throw err(400, 'Invalid role.');
  if (role !== 'employee' && req.user.role !== 'owner') throw err(403, 'Only the Owner can create HR or Manager accounts.');
  if (!str(b.name)) throw err(400, 'Please enter a name.');
  if (role === 'employee') {
    const used = db.prepare("SELECT COUNT(*) c FROM users WHERE role='employee' AND active=1").get().c;
    if (used >= Number(getSettings().max_employees)) throw err(400, `The employee limit (${getSettings().max_employees}) has been reached.`);
  }
  const emp_id = str(b.emp_id, 30) || nextEmpId();
  if (db.prepare('SELECT 1 FROM users WHERE lower(emp_id)=lower(?)').get(emp_id)) throw err(400, 'This Employee ID already exists.');
  const pw = str(b.password, 60) || genPw();
  if (pw.length < 6) throw err(400, 'The password must be at least 6 characters.');
  const id = db.prepare(`INSERT INTO users(emp_id,name,role,password_hash,email,phone,department_id,designation,shift_id,office_id,base_salary,dob,doj,created_by)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(emp_id, str(b.name, 80), role, bcrypt.hashSync(pw, 10), str(b.email), str(b.phone, 20), b.department_id || null,
    str(b.designation, 80), b.shift_id || null, b.office_id || null, Number(b.base_salary) || 0, str(b.dob, 10), str(b.doj, 10) || T.nowIST().date, req.user.id).lastInsertRowid;
  audit(req.user, 'employee_created', 'user', id, null, { emp_id, name: b.name, role });
  res.json({ ok: true, id, emp_id, password: pw });
}));
app.put('/api/employees/:id', auth, adminOnly, wrap((req, res) => {
  const id = Number(req.params.id);
  const u = db.prepare('SELECT * FROM users WHERE id=?').get(id);
  if (!u || u.role === 'owner') throw err(404, 'Record not found.');
  if (u.role !== 'employee' && req.user.role !== 'owner') throw err(403, 'Only the Owner can edit HR or Manager accounts.');
  const b = req.body;
  const role = b.role || u.role;
  if (!['employee', 'hr', 'manager'].includes(role)) throw err(400, 'Invalid role.');
  if (role !== u.role && req.user.role !== 'owner') throw err(403, 'Only the Owner can change a role.');
  const nv = {
    role, name: str(b.name, 80) || u.name, email: str(b.email), phone: str(b.phone, 20), department_id: b.department_id || null,
    designation: str(b.designation, 80), shift_id: b.shift_id || null, office_id: b.office_id || null,
    base_salary: Number(b.base_salary) || 0, dob: str(b.dob, 10), doj: str(b.doj, 10),
    bank_name: str(b.bank_name, 80), account_no: str(b.account_no, 30), ifsc: str(b.ifsc, 15),
  };
  const active = b.active === undefined ? u.active : (b.active ? 1 : 0);
  if (active && role === 'employee' && (!u.active || u.role !== 'employee')) {
    const used = db.prepare("SELECT COUNT(*) c FROM users WHERE role='employee' AND active=1").get().c;
    if (used >= Number(getSettings().max_employees)) throw err(400, 'The employee limit has been reached.');
  }
  db.prepare(`UPDATE users SET ${Object.keys(nv).map((k) => `${k}=?`).join(',')},active=? WHERE id=?`).run(...Object.values(nv), active, id);
  const diff = {}; for (const k of Object.keys(nv)) if (String(u[k] ?? '') !== String(nv[k] ?? '')) diff[k] = [u[k], nv[k]];
  if (active !== u.active) diff.active = [u.active, active];
  audit(req.user, 'employee_updated', 'user', id, Object.fromEntries(Object.entries(diff).map(([k, v]) => [k, v[0]])), Object.fromEntries(Object.entries(diff).map(([k, v]) => [k, v[1]])));
  if (!active || role !== u.role) db.prepare('DELETE FROM sessions WHERE user_id=?').run(id);
  res.json({ ok: true });
}));
app.post('/api/employees/:id/reset-password', auth, adminOnly, wrap((req, res) => {
  const id = Number(req.params.id);
  const u = db.prepare('SELECT * FROM users WHERE id=?').get(id);
  if (!u || u.role === 'owner') throw err(404, 'Record not found.');
  if (u.role !== 'employee' && req.user.role !== 'owner') throw err(403, 'Only the Owner can do this.');
  const pw = str(req.body.password, 60) || genPw();
  if (pw.length < 6) throw err(400, 'The password must be at least 6 characters.');
  db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(bcrypt.hashSync(pw, 10), id);
  db.prepare('DELETE FROM sessions WHERE user_id=?').run(id);
  audit(req.user, 'password_reset', 'user', id);
  res.json({ ok: true, password: pw });
}));

// Permanent delete (Owner only, inactive accounts only): removes the account and all of its records
app.delete('/api/employees/:id', auth, ownerOnly, wrap((req, res) => {
  const id = Number(req.params.id);
  const u = db.prepare('SELECT * FROM users WHERE id=?').get(id);
  if (!u || u.role === 'owner') throw err(404, 'Record not found.');
  if (u.active) throw err(400, 'Deactivate this member before deleting permanently.');
  db.transaction(() => {
    for (const t of ['sessions', 'punches', 'punch_logs', 'overrides', 'leaves', 'corrections', 'payslip_requests']) db.prepare(`DELETE FROM ${t} WHERE user_id=?`).run(id);
    db.prepare('DELETE FROM posts WHERE author_id=?').run(id);
    db.prepare('DELETE FROM wishes WHERE from_id=? OR to_id=?').run(id, id);
    db.prepare('DELETE FROM users WHERE id=?').run(id);
    audit(req.user, 'employee_deleted', 'user', id, { emp_id: u.emp_id, name: u.name, role: u.role }, null);
  })();
  selfies.removeUser(id);
  res.json({ ok: true });
}));

// Attendance edit by HR/Manager/Owner (change status, waive late mark, change punch times)
app.post('/api/attendance/edit', auth, adminOnly, wrap((req, res) => {
  const { user_id, date, status, waive_late, note, in_time, out_time } = req.body;
  const u = db.prepare('SELECT * FROM users WHERE id=?').get(Number(user_id));
  if (!u || u.role === 'owner' || !T.isDate(date)) throw err(400, 'Invalid employee or date.');
  if (status && !['P', 'A', 'HD', 'WO', 'PL', 'CL'].includes(status)) throw err(400, 'Invalid status.');
  const old = db.prepare('SELECT * FROM overrides WHERE user_id=? AND date=?').get(u.id, date);
  if (in_time || out_time) applyPunchEdit(req.user, u.id, date, in_time, out_time, note || 'manual edit');
  if (status !== undefined || waive_late !== undefined || note !== undefined) {
    const st = status === '' ? null : (status ?? (old && old.status) ?? null);
    const wl = waive_late === undefined ? (old ? old.waive_late : 0) : (waive_late ? 1 : 0);
    if (!st && !wl && !note && old) db.prepare('DELETE FROM overrides WHERE id=?').run(old.id);
    else db.prepare(`INSERT INTO overrides(user_id,date,status,waive_late,note,by_id) VALUES(?,?,?,?,?,?)
      ON CONFLICT(user_id,date) DO UPDATE SET status=excluded.status,waive_late=excluded.waive_late,note=excluded.note,by_id=excluded.by_id,at=CURRENT_TIMESTAMP`).run(u.id, date, st, wl, str(note, 200), req.user.id);
    audit(req.user, 'attendance_overridden', 'attendance', `${u.emp_id}:${date}`, old && { status: old.status, waive_late: old.waive_late, note: old.note }, { status: st, waive_late: wl, note });
  }
  res.json({ ok: true });
}));

// ---------- Admin: departments, shifts, offices, settings ----------
app.get('/api/meta', auth, wrap((req, res) => {
  res.json({
    departments: db.prepare('SELECT * FROM departments ORDER BY name').all(),
    shifts: db.prepare('SELECT * FROM shifts ORDER BY id').all(),
    offices: db.prepare('SELECT * FROM offices ORDER BY id').all(),
    settings: getSettings(),
  });
}));
app.post('/api/departments', auth, adminOnly, wrap((req, res) => {
  const n = str(req.body.name, 60); if (!n) throw err(400, 'Please enter a name.');
  try { const id = db.prepare('INSERT INTO departments(name) VALUES(?)').run(n).lastInsertRowid; audit(req.user, 'department_created', 'department', id, null, { n }); } catch { throw err(400, 'This department already exists.'); }
  res.json({ ok: true });
}));
app.delete('/api/departments/:id', auth, adminOnly, wrap((req, res) => {
  const id = Number(req.params.id);
  if (db.prepare('SELECT 1 FROM users WHERE department_id=?').get(id)) throw err(400, 'This department still has employees assigned to it.');
  db.prepare('DELETE FROM departments WHERE id=?').run(id); audit(req.user, 'department_deleted', 'department', id); res.json({ ok: true });
}));
app.post('/api/shifts', auth, adminOnly, wrap((req, res) => {
  const b = req.body, ok = (t) => /^\d{2}:\d{2}$/.test(t || '');
  if (!str(b.name) || !ok(b.start) || !ok(b.end)) throw err(400, 'Enter the shift name, start time and end time (HH:MM).');
  const v = [str(b.name, 60), b.start, b.end, Number(b.grace_in ?? 15), Number(b.grace_out ?? 15), Number(b.min_half ?? 270), Number(b.min_full ?? 480)];
  if (b.id) { db.prepare('UPDATE shifts SET name=?,start=?,end=?,grace_in=?,grace_out=?,min_half=?,min_full=? WHERE id=?').run(...v, Number(b.id)); audit(req.user, 'shift_updated', 'shift', b.id, null, b); }
  else { const id = db.prepare('INSERT INTO shifts(name,start,end,grace_in,grace_out,min_half,min_full) VALUES(?,?,?,?,?,?,?)').run(...v).lastInsertRowid; audit(req.user, 'shift_created', 'shift', id, null, b); }
  res.json({ ok: true });
}));
app.delete('/api/shifts/:id', auth, adminOnly, wrap((req, res) => {
  const id = Number(req.params.id);
  if (db.prepare('SELECT 1 FROM users WHERE shift_id=?').get(id)) throw err(400, 'This shift still has employees assigned to it.');
  if (db.prepare('SELECT COUNT(*) c FROM shifts').get().c <= 1) throw err(400, 'At least one shift is required.');
  db.prepare('DELETE FROM shifts WHERE id=?').run(id); audit(req.user, 'shift_deleted', 'shift', id); res.json({ ok: true });
}));
app.post('/api/offices', auth, adminOnly, wrap((req, res) => {
  const b = req.body;
  const lat = Number(b.lat), lng = Number(b.lng), radius = Number(b.radius) || 200;
  if (!str(b.name) || !isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw err(400, 'Enter a valid office name, latitude and longitude.');
  if (b.id) db.prepare('UPDATE offices SET name=?,lat=?,lng=?,radius=? WHERE id=?').run(str(b.name, 60), lat, lng, radius, Number(b.id));
  else db.prepare('INSERT INTO offices(name,lat,lng,radius) VALUES(?,?,?,?)').run(str(b.name, 60), lat, lng, radius);
  audit(req.user, b.id ? 'office_updated' : 'office_created', 'office', b.id || null, null, { name: b.name, lat, lng, radius }); res.json({ ok: true });
}));
app.delete('/api/offices/:id', auth, adminOnly, wrap((req, res) => {
  const id = Number(req.params.id);
  db.prepare('UPDATE users SET office_id=NULL WHERE office_id=?').run(id);
  db.prepare('DELETE FROM offices WHERE id=?').run(id); audit(req.user, 'office_deleted', 'office', id); res.json({ ok: true });
}));
app.put('/api/settings', auth, adminOnly, wrap((req, res) => {
  const allowed = { max_employees: [1, 5000], weekly_off: [0, 6], leave_per_month: [0, 31], late_count_for_halfday: [1, 31] };
  const old = getSettings(), changed = {};
  for (const [k, [lo, hi]] of Object.entries(allowed)) {
    if (req.body[k] === undefined) continue;
    const v = Number(req.body[k]);
    if (!Number.isInteger(v) || v < lo || v > hi) throw err(400, `Invalid value for ${k.replace(/_/g, ' ')}.`);
    setSetting(k, v); changed[k] = v;
  }
  if (req.body.company_name) { setSetting('company_name', str(req.body.company_name, 60)); changed.company_name = req.body.company_name; }
  audit(req.user, 'settings_updated', 'settings', null, old, changed); res.json({ ok: true });
}));
app.get('/api/audit', auth, adminOnly, wrap((req, res) => {
  const rows = db.prepare('SELECT * FROM audit ORDER BY id DESC LIMIT ?').all(Math.min(Number(req.query.limit) || 200, 1000));
  res.json({ rows });
}));

app.use((req, res) => res.status(req.path.startsWith('/api') ? 404 : 200).sendFile(path.join(__dirname, 'public', 'index.html')));

const PORT = process.env.PORT || 3000;
if (require.main === module) app.listen(PORT, () => console.log(`Ply Mahal Attendance is running at http://localhost:${PORT}`));
module.exports = app;
