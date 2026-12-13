const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');
const path = require('path');
const { db, getSettings } = require('./db');
const T = require('./time');
const { monthData, preload } = require('./engine');

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const STYLE = {
  P: { bg: 'FFF0FDF4', fg: 'FF16A34A' }, A: { bg: 'FFFEF2F2', fg: 'FFDC2626' },
  WO: { bg: 'FFF0F9FF', fg: 'FF0284C7' }, HD: { bg: 'FFFFF7ED', fg: 'FFEA580C' },
  PL: { bg: 'FFFAF5FF', fg: 'FF7E22CE' }, CL: { bg: 'FFFAF5FF', fg: 'FF7E22CE' },
};
const border = { style: 'medium', color: { argb: 'FFCBD5E1' } };
const colL = (n) => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };

// Layout of the uploaded "Muster Roll" sheet (6 rows per staff + totals)
async function buildMuster(ym) {
  const staff = db.prepare(`SELECT u.*, d.name dept FROM users u LEFT JOIN departments d ON d.id=u.department_id
    WHERE u.active=1 AND u.role!='owner' ORDER BY u.id`).all();
  const nd = T.daysInMonth(ym);
  const pre = preload(ym);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Muster Roll');
  const dayStart = 5, tStart = dayStart + nd; // totals 11 columns
  const lastCol = tStart + 10;

  ws.mergeCells(1, 1, 1, lastCol);
  const t = ws.getCell(1, 1);
  t.value = `MONTHLY ATTENDANCE MUSTER ROLL (${T.monthName(ym).toUpperCase()})`;
  t.font = { bold: true, size: 13, color: { argb: 'FFFFFFFF' }, name: 'Segoe UI' };
  t.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF004C87' } };
  t.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 19.5;

  const hdr = (r, c, v, extra = {}) => {
    const cell = ws.getCell(r, c); cell.value = v;
    cell.font = { bold: true, size: 9, name: 'Segoe UI', color: { argb: 'FF000000' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    if (extra.fill) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: extra.fill } };
    cell.border = { top: border, bottom: border, left: border, right: border };
  };
  [['S.N.', 1], ['Staff Name', 2], ['Staff Type', 3], ['Days ➡️', 4]].forEach(([v, c]) => { ws.mergeCells(2, c, 4, c); hdr(2, c, v); });
  for (let d = 1; d <= nd; d++) {
    const date = T.dateOf(ym, d), c = dayStart + d - 1;
    hdr(2, c, WD[T.dow(date)]); hdr(3, c, `${String(d).padStart(2, '0')}-${ym.slice(5)}`); hdr(4, c, d);
  }
  const tot = [['Total', 'Hours', null], ['Total', 'Payable Days', 'FF0284C7'], ['Monthly', 'Salary', 'FF059669'], ['Pay as per', 'Attendance', 'FF10B981'],
    ['Total', 'Present', null], ['Total', 'Absent', null], ['Total', 'Half Days', null], ['Total', 'Paid Leaves', null],
    ['Total', 'Weekly Off', null], ['Total', 'Overtime Hours', null], ['Total', 'Fine Hours', null]];
  tot.forEach(([a, b, f], i) => { const c = tStart + i; hdr(2, c, a, { fill: f }); hdr(3, c, b, { fill: f }); hdr(4, c, null, { fill: f }); ws.mergeCells(3, c, 4, c); });

  ws.getColumn(1).width = 5.7; ws.getColumn(2).width = 28.6; ws.getColumn(3).width = 15.7; ws.getColumn(4).width = 14.3;
  for (let d = 0; d < nd; d++) ws.getColumn(dayStart + d).width = 7.4;
  const tw = [10.7, 10, 11.4, 13.6, 8.6, 8.6, 8.6, 10, 10, 10.7, 10.7];
  tw.forEach((w, i) => (ws.getColumn(tStart + i).width = w));
  ws.getRow(3).height = 24.75;

  const labels = ['Attendance State', 'IN', 'OUT', 'WH', 'OT', 'F'];
  let r = 5;
  staff.forEach((u, idx) => {
    const md = monthData(u, ym, { pre });
    const s = md.summary;
    ws.mergeCells(r, 1, r + 5, 1); ws.mergeCells(r, 3, r + 5, 3);
    const a = ws.getCell(r, 1); a.value = idx + 1; a.alignment = { horizontal: 'center', vertical: 'middle' };
    const n1 = ws.getCell(r, 2); n1.value = u.name; n1.font = { bold: true, size: 9, name: 'Segoe UI' };
    const n2 = ws.getCell(r + 1, 2); n2.value = u.email || u.emp_id; n2.font = { size: 10, color: { argb: 'FF64748B' }, name: 'Segoe UI' };
    for (let k = 0; k < 6; k++) ws.getCell(r + k, 2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
    const c3 = ws.getCell(r, 3); c3.value = u.dept || u.designation || '-'; c3.alignment = { vertical: 'middle', wrapText: true, horizontal: 'center' };
    labels.forEach((l, k) => {
      const c = ws.getCell(r + k, 4); c.value = l;
      c.font = { bold: true, size: 9, name: 'Segoe UI', color: { argb: 'FF475569' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } }; c.alignment = { horizontal: 'center' };
    });
    md.days.forEach((x, i) => {
      const c = dayStart + i;
      const st = ws.getCell(r, c); st.value = x.status;
      const sty = STYLE[x.status];
      st.font = { bold: true, size: 9, name: 'Segoe UI', color: { argb: sty ? sty.fg : 'FF94A3B8' } };
      if (sty) st.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: sty.bg } };
      const vals = [T.hhmm(x.in), T.hhmm(x.out), x.wh != null ? T.fmtMin(x.wh) : '-', x.ot ? T.fmtMin(x.ot) : '-', x.fine ? T.fmtMin(x.fine) : '-'];
      vals.forEach((v, k) => { const cc = ws.getCell(r + 1 + k, c); cc.value = v === '' ? '-' : v; cc.font = { size: 9, name: 'Segoe UI' }; });
      for (let k = 0; k < 6; k++) ws.getCell(r + k, c).alignment = { horizontal: 'center' };
    });
    const vals = [s.workMin / 1440, s.payable, u.base_salary || 0, s.gross, s.P, s.A, s.HD, s.PL, s.WO, s.otMin ? s.otMin / 1440 : '-', s.fineMin ? s.fineMin / 1440 : '-'];
    const fmts = ['h:mm', '0.0', '"₹"#,##0', '"₹"#,##0.00', '0', '0', '0', '0', '0', 'h:mm', 'h:mm'];
    const fills = ['FFF8FAFC', 'FFF0F9FF', 'FFECFDF5', 'FFD1FAE5'];
    const fonts = ['FF0078D4', 'FF0284C7', 'FF047857', 'FF065F46'];
    vals.forEach((v, i) => {
      const c = tStart + i; ws.mergeCells(r, c, r + 5, c);
      const cell = ws.getCell(r, c); cell.value = v; cell.numFmt = fmts[i];
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      cell.font = { bold: true, size: 9, name: 'Segoe UI', color: { argb: fonts[i] || 'FF000000' } };
      if (fills[i]) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fills[i] } };
    });
    for (let k = 0; k < 6; k++) for (let c = 1; c <= lastCol; c++) {
      const cell = ws.getCell(r + k, c);
      cell.border = { left: c === 1 || c === 3 || c >= tStart ? border : undefined, right: c === lastCol ? border : undefined, bottom: k === 5 ? border : undefined, top: k === 0 ? border : undefined };
    }
    r += 6;
  });
  ws.views = [{ state: 'frozen', xSplit: 4, ySplit: 4 }];
  ws.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  return wb.xlsx.writeBuffer();
}

function inr(n) { return 'Rs. ' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

// Pay slip PDF (one month)
function buildPayslip(user, ym) {
  const md = monthData(user, ym);
  const s = md.summary;
  const S = getSettings();
  const dept = user.department_id ? db.prepare('SELECT name FROM departments WHERE id=?').get(user.department_id) : null;
  const doc = new PDFDocument({ size: 'A4', margin: 40 });
  const chunks = []; doc.on('data', (c) => chunks.push(c));
  const done = new Promise((res) => doc.on('end', () => res(Buffer.concat(chunks))));

  const RED = '#E02B20', AMB = '#F5A623', INK = '#1C1512', GREY = '#6b6560';
  doc.rect(0, 0, 595, 96).fill(INK);
  try { doc.image(path.join(__dirname, '..', 'public', 'img', 'logo.png'), 40, 16, { height: 64 }); } catch (e) { /* logo optional */ }
  doc.fillColor('#F5F2EB').font('Helvetica-Bold').fontSize(20).text(S.company_name || 'Ply Mahal Bareilly', 140, 26);
  doc.fillColor(AMB).fontSize(12).text(`Pay Slip - ${T.monthName(ym)}`, 140, 54);
  doc.rect(0, 96, 595, 4).fill(RED);

  doc.fillColor(INK).font('Helvetica-Bold').fontSize(11);
  let y = 118;
  const kv = (x, yy, k, v) => { doc.font('Helvetica').fontSize(9).fillColor(GREY).text(k, x, yy); doc.font('Helvetica-Bold').fontSize(10.5).fillColor(INK).text(String(v || '-'), x, yy + 11); };
  kv(40, y, 'Employee Name', user.name); kv(230, y, 'Employee ID', user.emp_id); kv(400, y, 'Department', dept ? dept.name : '-');
  y += 38;
  kv(40, y, 'Designation', user.designation); kv(230, y, 'Date of Joining', user.doj); kv(400, y, 'Month Days', s.daysInMonth);
  y += 38;
  kv(40, y, 'Bank', user.bank_name); kv(230, y, 'Account No.', user.account_no); kv(400, y, 'IFSC', user.ifsc);
  y += 48;

  const table = (title, rows, x, w) => {
    doc.rect(x, y, w, 22).fill(INK); doc.fillColor('#F5F2EB').font('Helvetica-Bold').fontSize(10).text(title, x + 8, y + 6);
    let yy = y + 22;
    rows.forEach(([k, v], i) => {
      doc.rect(x, yy, w, 22).fill(i % 2 ? '#faf7f2' : '#ffffff');
      doc.fillColor(INK).font('Helvetica').fontSize(10).text(k, x + 8, yy + 6);
      doc.font('Helvetica-Bold').text(String(v), x + w - 90, yy + 6, { width: 82, align: 'right' });
      yy += 22;
    });
    doc.rect(x, y, w, yy - y).lineWidth(0.5).stroke('#d8d2c8');
    return yy;
  };
  const left = [
    ['Full Days (Present)', s.P],
    ['Half Days', s.HD],
    ['  - Half days due to late', s.lateHalfDays],
    ['Absent', s.A],
    ['Paid Leave (PL/CL)', s.PL],
    ['Weekly Off', s.WO],
    ['Late Arrivals (after grace)', s.lateCount],
  ];
  const e1 = table('ATTENDANCE SUMMARY', left, 40, 250);
  const right = [
    ['Monthly Salary', inr(user.base_salary)],
    ['Per Day', inr(s.perDay)],
    ['Payable Days', s.payable],
    ['Total Working Hours', T.fmtMin(s.workMin)],
  ];
  const e2 = table('SALARY', right, 305, 250);
  y = Math.max(e1, e2) + 18;
  doc.rect(40, y, 515, 40).fill(RED);
  doc.fillColor('#fff').font('Helvetica-Bold').fontSize(12).text('NET PAYABLE SALARY', 54, y + 13);
  doc.fontSize(16).text(inr(s.gross), 300, y + 11, { width: 245, align: 'right' });
  y += 56;
  doc.fillColor(GREY).font('Helvetica').fontSize(8.5).text(
    `Formula: Monthly Salary / ${s.daysInMonth} days x Payable Days (Full Day = 1, Half Day = 0.5, Paid Leave = 1, Weekly Off = 1).  Late rule: a half day is applied for every ${S.late_count_for_halfday} late arrivals.`, 40, y, { width: 515 });
  doc.text(`Generated: ${T.nowIST().date}  |  This is a computer-generated pay slip.`, 40, y + 22);
  doc.end();
  return done;
}

// Team list (Excel)
function buildTeam(rows) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Team');
  ws.columns = [['Employee ID', 'emp_id', 14], ['Name', 'name', 26], ['Role', 'role', 12], ['Department', 'dept', 18], ['Designation', 'designation', 20],
    ['Shift', 'shift_name', 20], ['Office', 'office_name', 20], ['Phone', 'phone', 16], ['Email', 'email', 26], ['Joining', 'doj', 12], ['Monthly Salary', 'base_salary', 16], ['Active', 'activeText', 8]]
    .map(([header, key, width]) => ({ header, key, width }));
  rows.forEach((u) => ws.addRow({ ...u, activeText: u.active ? 'Yes' : 'No' }));
  ws.getRow(1).eachCell((c) => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1C1512' } }; });
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  return wb.xlsx.writeBuffer();
}

module.exports = { buildMuster, buildPayslip, buildTeam };
