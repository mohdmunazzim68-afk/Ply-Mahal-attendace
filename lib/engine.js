// Attendance engine: full monthly calculation (status, late rule, salary)
const { db, getSettings } = require('./db');
const T = require('./time');

const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const PAYABLE = { P: 1, HD: 0.5, PL: 1, CL: 1, WO: 1, A: 0 };

function monthData(user, ym, opts = {}) {
  const S = opts.settings || getSettings();
  const weeklyOff = Number(S.weekly_off);
  const lateLimit = Number(S.late_count_for_halfday) || 3;
  const nd = T.daysInMonth(ym);
  const first = T.dateOf(ym, 1), last = T.dateOf(ym, nd);
  const shift = db.prepare('SELECT * FROM shifts WHERE id=?').get(user.shift_id) ||
    db.prepare('SELECT * FROM shifts ORDER BY id LIMIT 1').get();
  const now = T.nowIST();

  const punches = Object.fromEntries(db.prepare('SELECT * FROM punches WHERE user_id=? AND date BETWEEN ? AND ?').all(user.id, first, last).map(p => [p.date, p]));
  const logs = {};
  for (const l of db.prepare('SELECT * FROM punch_logs WHERE user_id=? AND date BETWEEN ? AND ? ORDER BY date, n').all(user.id, first, last)) (logs[l.date] ||= []).push(l);
  const overrides = Object.fromEntries(db.prepare('SELECT * FROM overrides WHERE user_id=? AND date BETWEEN ? AND ?').all(user.id, first, last).map(o => [o.date, o]));
  const leaves = {};
  for (const l of db.prepare("SELECT * FROM leaves WHERE user_id=? AND status='approved' AND date BETWEEN ? AND ?").all(user.id, first, last)) leaves[l.date] = l.type;

  const shiftStart = T.toMin(shift.start), shiftEnd = T.toMin(shift.end);
  let lateSeq = 0;
  const days = [];
  const sum = { P: 0, A: 0, HD: 0, PL: 0, WO: 0, lateCount: 0, lateHalfDays: 0, workMin: 0, otMin: 0, fineMin: 0, payable: 0 };

  for (let d = 1; d <= nd; d++) {
    const date = T.dateOf(ym, d);
    const row = { date, d, dow: T.dow(date), status: '-', in: null, out: null, wh: null, ot: 0, fine: 0, late: false, lateMin: 0, lateHD: false, note: '', manual: false, missedOut: false };
    const p = punches[date], ov = overrides[date];
    const lg = logs[date];
    if (p) { row.in = p.in_time; row.out = p.out_time; row.selfieIn = !!p.in_selfie; row.selfieOut = !!p.out_selfie; }
    // Multiple punches (breaks): first IN, last OUT, work = sum of in-office sessions only
    let openLast = false, closedMin = null;
    if (lg && lg.length) {
      row.sessions = lg.map(l => ({ n: l.n, in: l.in_time, out: l.out_time, selfieIn: !!l.in_selfie, selfieOut: !!l.out_selfie }));
      row.in = lg[0].in_time;
      const lastL = lg[lg.length - 1];
      openLast = !lastL.out_time;
      row.out = openLast ? null : lastL.out_time;
      const closed = lg.filter(l => l.out_time);
      if (closed.length) closedMin = closed.reduce((a, l) => a + Math.max(0, T.toMin(l.out_time) - T.toMin(l.in_time)), 0);
      if (lg.length > 1) { let br = 0; for (let i = 1; i < lg.length; i++) if (lg[i - 1].out_time) br += Math.max(0, T.toMin(lg[i].in_time) - T.toMin(lg[i - 1].out_time)); row.breakMin = br; }
    }
    const beforeJoin = user.doj && date < user.doj;
    const future = date > now.date;
    const isToday = date === now.date;

    if (beforeJoin || future) { days.push(row); continue; }

    // working minutes + late
    let wm = null;
    if (lg && lg.length) wm = closedMin;
    else if (p && p.in_time && p.out_time) wm = Math.max(0, T.toMin(p.out_time) - T.toMin(p.in_time));
    row.wh = wm;
    const hasIn = !!row.in;
    const inMin = row.in ? T.toMin(row.in) : null;
    if (inMin != null && inMin > shiftStart + shift.grace_in) { row.late = true; row.lateMin = inMin - shiftStart; }
    if (row.out && T.toMin(row.out) > shiftEnd + shift.grace_out) row.ot = T.toMin(row.out) - shiftEnd;

    let status;
    if (ov && ov.status) { status = ov.status; row.manual = true; row.note = ov.note || ''; }
    else if (T.dow(date) === weeklyOff) status = 'WO';
    else if (leaves[date]) status = leaves[date] === 'HWP' ? 'HD' : leaves[date];
    else if (hasIn) {
      const complete = lg && lg.length ? !openLast : !!p.out_time;
      if (complete) status = wm >= shift.min_full ? 'P' : wm >= shift.min_half ? 'HD' : 'A';
      else if (isToday) status = 'P';
      else {
        // last punch out missing: mark Present and flag it so HR can correct it
        status = 'P'; row.missedOut = true; row.note = 'Punch out missing';
      }
    } else status = isToday ? '-' : 'A';

    if (ov && ov.note && !row.note) row.note = ov.note;
    if (leaves[date] === 'HWP' && !row.note) row.note = 'Half day without pay';

    // Late rule: every 3rd late arrival (after grace) is a half day. HR can waive it.
    const counts = row.late && !(ov && ov.waive_late) && (status === 'P' || status === 'HD') && !(ov && ov.status);
    if (row.late && ov && ov.waive_late) row.note = row.note || 'Late mark waived by HR';
    if (counts) {
      lateSeq++; sum.lateCount++;
      row.lateNo = lateSeq;
      if (lateSeq % lateLimit === 0 && status === 'P') {
        status = 'HD'; row.lateHD = true; sum.lateHalfDays++;
        row.note = `${ordinal(lateSeq)} late arrival: automatic half day`;
      }
    }
    row.status = status;
    row.fine = row.late && !(ov && ov.waive_late) ? row.lateMin : 0;

    if (status in sum) sum[status]++;
    if (status === 'CL') sum.PL++;
    if (PAYABLE[status] != null) sum.payable += PAYABLE[status];
    sum.workMin += wm || 0; sum.otMin += row.ot; sum.fineMin += row.fine;
    days.push(row);
  }
  delete sum.CL;
  const perDay = (user.base_salary || 0) / nd;
  sum.perDay = perDay;
  sum.gross = Math.round(perDay * sum.payable * 100) / 100;
  sum.daysInMonth = nd;
  return { ym, days, summary: sum, shift };
}

// Leave balance: CL + PL combined, 'leave_per_month' per month
function leaveBalance(userId, ym) {
  const S = getSettings();
  const quota = Number(S.leave_per_month);
  const used = db.prepare("SELECT COUNT(*) c FROM leaves WHERE user_id=? AND type IN ('CL','PL') AND status IN ('pending','approved') AND substr(date,1,7)=?").get(userId, ym).c;
  const hwp = db.prepare("SELECT COUNT(*) c FROM leaves WHERE user_id=? AND type='HWP' AND status='approved' AND substr(date,1,7)=?").get(userId, ym).c;
  return { quota, used, remaining: Math.max(0, quota - used), hwp };
}

module.exports = { monthData, leaveBalance };
