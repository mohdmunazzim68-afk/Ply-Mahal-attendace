'use strict';
// ====== helpers ======
const $ = (s, r = document) => r.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const S = { token: localStorage.getItem('pm_token'), user: null, settings: {}, meta: {}, tab: 'home', sub: {}, month: null, clock: null };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ADMIN = () => ['owner', 'hr', 'manager'].includes(S.user.role);
const ROLE = { owner: 'Owner', hr: 'HR', manager: 'Manager', employee: 'Employee' };
const ST = { P: 'Present', A: 'Absent', HD: 'Half Day', WO: 'Weekly Off', PL: 'Paid Leave', CL: 'Casual Leave', '-': '-', pending: 'Pending', approved: 'Approved', rejected: 'Rejected', cancelled: 'Cancelled' };
const WDL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const ord = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const sentence = (s) => { const t = String(s || '').replace(/^payslip_requests/, 'pay slip request').replace(/^leaves/, 'leave').replace(/^corrections/, 'correction').replace(/_/g, ' ').replace(/payslip/g, 'pay slip').replace(/kyc/g, 'KYC'); return t.charAt(0).toUpperCase() + t.slice(1); };
const dmy = (d) => (d ? `${Number(d.slice(8))} ${MON[Number(d.slice(5, 7)) - 1]}` : '-');
const dmyFull = (d) => (d ? `${dmy(d)} ${d.slice(0, 4)}` : '-');
const monLabel = (ym) => `${MONL[Number(ym.slice(5)) - 1]} ${ym.slice(0, 4)}`;
const hm = (t) => (t ? t.slice(0, 5) : '-');
const fmtMin = (m) => (m == null ? '-' : `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`);
const inr = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const pill = (s) => `<span class="pill p-${esc(s)}">${esc(ST[s] || s)}</span>`;
const spill = (s) => `<span class="pill p-${esc(s)}">${esc(s)}</span>`;
const todayStr = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const thisMonth = () => todayStr().slice(0, 7);

const ICON = {
  home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  doc: '<path d="M6 3h9l5 5v13H6z"/><path d="M14 3v6h6M9 14h8M9 18h5"/>',
  gift: '<rect x="3" y="8" width="18" height="5"/><path d="M5 13v8h14v-8M12 8v13M12 8c-3 0-5-1-4-3s4 0 4 3zm0 0c3 0 5-1 4-3s-4 0-4 3z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
  team: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-3.5 3-5.5 7-5.5s7 2 7 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c2.5.6 4 2.3 4 5.2"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  camera: '<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pin: '<path d="M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  money: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/>',
  shift: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V4h6v3M3 12h18"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l8-8M16 7l3 3"/>',
  out: '<path d="M14 4H5v16h9M10 12h11M18 9l3 3-3 3"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  finger: '<path d="M12 11v3a6 6 0 0 1-1.5 4M8 14a4 4 0 0 1 8 0c0 2 0 4-1 6M5 14a7 7 0 0 1 14 0c0 1.5 0 3-.4 4.5M7 4.5A9 9 0 0 1 21 11M3 11a9 9 0 0 1 2-5.5"/>',
};
const icon = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICON[n]}</svg>`;

async function api(method, url, body) {
  const r = await fetch('/api' + url, { method, headers: { 'Content-Type': 'application/json', ...(S.token ? { Authorization: 'Bearer ' + S.token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  if (r.status === 401 && S.token) { logoutLocal(); throw new Error('Your session has expired. Please sign in again.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Something went wrong. Please try again.');
  return j;
}
async function download(url, fallbackName) {
  try {
    const r = await fetch('/api' + url, { headers: { Authorization: 'Bearer ' + S.token } });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Download failed. Please try again.');
    const cd = r.headers.get('content-disposition') || '';
    const name = (/filename="?([^"]+)"?/.exec(cd) || [])[1] || fallbackName;
    const blob = await r.blob(), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  } catch (e) { toast(e.message, true); }
}
function toast(msg, bad) {
  const t = document.createElement('div'); t.className = 'toast' + (bad ? ' bad' : ''); t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), 3800);
}
function modal(html) {
  closeModal();
  const m = document.createElement('div'); m.className = 'modal'; m.id = 'modal';
  m.innerHTML = `<div>${html}</div>`; m.addEventListener('click', (e) => { if (e.target === m) closeModal(); });
  document.body.appendChild(m);
}
function closeModal() { stopCam(); const m = $('#modal'); if (m) m.remove(); }
const act = async (fn) => { try { await fn(); } catch (e) { toast(e.message, true); } };
const val = (id) => { const e = document.getElementById(id); return e ? (e.type === 'checkbox' ? e.checked : e.value.trim()) : ''; };

function logoutLocal() { localStorage.removeItem('pm_token'); S.token = null; S.user = null; clearInterval(S.clock); boot(); }

// ====== boot / login ======
const initials = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
const avatar = (n, cls = '') => `<div class="avatar ${cls}">${esc(initials(n))}</div>`;
const chip = (t, cls = '') => `<span class="chip ${cls}">${t}</span>`;
const empty = (ic, text, extra = '') => `<div class="empty">${icon(ic)}<div>${text}</div>${extra}</div>`;
const pageHead = (title, sub, actions = '', back = false) => `${back ? `<button class="back mob-only" onclick="go('more')">← Back to Menu</button>` : ''}
  <div class="row between wrap"><div><h2>${title}</h2>${sub ? `<div class="muted small">${sub}</div>` : ''}</div><div class="row wrap">${actions}</div></div>`;
const tile = (ic, k, v, sub, color) => `<div class="tile" style="--c:var(--${color})"><i>${icon(ic)}</i><div><div class="k">${k}</div><div class="v">${v}</div><div class="muted small">${sub}</div></div></div>`;

// Web / Mobile layout on desktop
const wantsMobile = () => localStorage.getItem('pm_view') === 'mobile';
function applyView() {
  const wide = window.innerWidth >= 900, c = document.documentElement.classList;
  c.toggle('web', wide && !wantsMobile());
  c.toggle('preview', wide && wantsMobile());
}
window.addEventListener('resize', applyView);

const FEATURES = [
  ['pin', 'Attendance & Geofencing', 'Punch within the assigned office radius, or from anywhere for field staff.'],
  ['camera', 'Selfie Punch', 'A live camera photo is captured with every punch in and punch out.'],
  ['cal', 'Monthly Reports', 'Daily and monthly punch reports with Excel muster roll export.'],
  ['money', 'Salary Slips', 'Select a month and download the PDF pay slip after approval.'],
  ['doc', 'Leave & Correction', 'Request CL, PL, HWP and punch corrections directly from the app.'],
  ['check', 'Audit Log', 'A complete record of who changed what, and when.'],
];

async function boot() {
  const app = $('#app');
  applyView();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  if (S.token) {
    try { const me = await api('GET', '/me'); S.user = me.user; S.settings = me.settings; S.meta = await api('GET', '/meta'); return shell(); }
    catch { S.token = null; }
  }
  const st = await api('GET', '/setup').catch(() => ({}));
  app.className = '';
  const co = esc(st.company || 'Ply Mahal Bareilly');
  app.innerHTML = `<div class="landing">
    <header class="top"><div class="row"><img src="/img/logo.png" alt="Ply Mahal"><b>Attendance</b><span class="chip amber">Web &amp; Mobile</span></div></header>
    <section class="hero-split">
      <div>
        <h1>Staff attendance<br>on <span>Desktop &amp; Mobile</span></h1>
        <p class="muted">The attendance app for ${co}: GPS location, selfie punch, leave and salary slips in one place.</p>
        <div class="card signin">
          <h3>${st.needsSetup ? 'First-time setup: Create the Owner account' : 'Sign in to your account'}</h3>
          ${st.needsSetup ? `<label>Owner Name</label><input id="l_name"><label>Owner ID</label><input id="l_id" value="OWNER" autocapitalize="off">`
            : `<label>Employee ID</label><input id="l_id" autocapitalize="off" autocomplete="username" placeholder="e.g. PM-002">`}
          <label>Password</label><div class="pwbox"><input id="l_pw" type="password" autocomplete="current-password" placeholder="${st.needsSetup ? 'Minimum 6 characters' : 'Password'}"><button type="button" id="l_eye">Show</button></div>
          <div class="err" id="l_err"></div>
          <button class="btn pri full big" style="margin-top:14px" id="l_go">${st.needsSetup ? 'Create Account' : 'Sign In'}</button>
          <p class="muted small center" style="margin:10px 0 0">Forgot your password? Ask your HR or the Owner for a new one.</p>
        </div>
      </div>
      <div class="showcase"><img src="/img/logo.png" alt=""><ul>${['Live GPS geofencing', 'Selfie camera punch', 'PDF pay slips', 'Excel muster roll'].map((x) => `<li>${icon('check')} ${x}</li>`).join('')}</ul></div>
    </section>
    <section class="features">${FEATURES.map(([i, t, d]) => `<div class="card center"><i class="ficon">${icon(i)}</i><h3>${t}</h3><p class="muted small">${d}</p></div>`).join('')}</section>
  </div>`;
  const doLogin = async () => {
    try {
      if (st.needsSetup) await api('POST', '/setup', { name: val('l_name'), emp_id: val('l_id'), password: $('#l_pw').value });
      const r = await api('POST', '/login', { emp_id: val('l_id'), password: $('#l_pw').value });
      S.token = r.token; localStorage.setItem('pm_token', r.token); S.tab = 'home'; boot();
    } catch (e) { $('#l_err').textContent = e.message; }
  };
  $('#l_go').onclick = doLogin; $('#l_pw').onkeydown = (e) => { if (e.key === 'Enter') doLogin(); };
  $('#l_eye').onclick = () => { const i = $('#l_pw'), show = i.type === 'password'; i.type = show ? 'text' : 'password'; $('#l_eye').textContent = show ? 'Hide' : 'Show'; };
}

// ====== shell ======
const BAR = [['home', 'Home', 'home'], ['logs', 'Logs', 'clock'], ['wall', 'Celebrations', 'gift'], ['leaves', 'Leaves', 'cal'], ['more', 'More', 'more']];
function sideGroups() {
  const a = ADMIN();
  return [
    ['Overview', [['home', 'Dashboard', 'home'], ['logs', 'Attendance & Logs', 'clock']]],
    ['Workforce', [...(a ? [['team', 'Team Management', 'team'], ['shifts', 'Shift Schedules', 'shift']] : []), ['wall', 'Celebrations Wall', 'gift']]],
    ['Finance & Leaves', [['payroll', a ? 'Payroll & Salary' : 'Pay Slips', 'money'], ['leaves', 'Leaves & Weekly Off', 'cal'], ...(a ? [['approvals', 'Approvals', 'check']] : [['corrections', 'Correction', 'edit']])]],
    ['Administration', [...(a ? [['offices', 'Geofence Locations', 'pin'], ['audit', 'Company Logs & Audit', 'doc'], ['settings', 'Settings', 'gear']] : []), ['profile', 'Profile & KYC', 'user']]],
  ];
}
const badge = () => '<i class="badge b_appr hidden"></i>';
function shell() {
  const u = S.user, office = S.meta.offices.find((o) => o.id === u.office_id);
  $('#app').className = 'shell';
  $('#app').innerHTML = `
    <header class="top">
      <div class="row web-only"><img src="/img/logo.png" alt="Ply Mahal"><b>Attendance</b><span class="chip amber">${esc(S.settings.company_name)}</span></div>
      <div class="row mob-only">${avatar(u.name, 'sq')}<div><div class="small" style="color:var(--amber)">Ply Mahal Mobile</div><b>${esc(u.name)}</b></div></div>
      <div class="row">
        <div class="seg wide-only"><button data-v="web">Web</button><button data-v="mobile">Mobile</button></div>
        <div class="row web-only">${avatar(u.name)}<div><b class="small">${esc(u.name)}</b><div class="muted tiny">${ROLE[u.role]}</div></div></div>
        ${chip(ROLE[u.role].toUpperCase(), 'amber mob-only')}
        <button class="iconbtn" title="Logout" aria-label="Logout" onclick="A.logout()">${icon('out')}</button>
      </div>
    </header>
    <aside class="side">${sideGroups().map(([g, items]) => `<div class="group">${g}</div>${items.map(([k, l, i]) => `<button data-t="${k}">${icon(i)}<span>${l}</span>${k === 'approvals' ? badge() : ''}</button>`).join('')}`).join('')}
      <div class="side-foot"><div class="muted tiny">Assigned geofence</div><div class="small">${office ? esc(office.name) + ' · ' + office.radius + ' m' : 'Open Location (Anywhere)'}</div>
      <button class="signout" onclick="A.logout()">${icon('out')}<span>Sign Out</span></button></div></aside>
    <main id="main"></main>
    <nav class="bar">${BAR.map(([k, l, i]) => `<button data-t="${k}">${icon(i)}<span>${l}</span>${k === 'more' && ADMIN() ? badge() : ''}</button>`).join('')}</nav>`;
  document.querySelectorAll('[data-t]').forEach((b) => (b.onclick = () => go(b.dataset.t)));
  document.querySelectorAll('.seg button').forEach((b) => {
    b.classList.toggle('on', (b.dataset.v === 'mobile') === wantsMobile());
    b.onclick = () => { localStorage.setItem('pm_view', b.dataset.v); applyView(); shell(); };
  });
  go(S.tab);
}
function go(tab, sub) {
  if (!V[tab]) tab = 'home';
  S.tab = tab; if (sub) S.sub[tab] = sub;
  document.querySelectorAll('.side [data-t]').forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
  const inBar = BAR.some(([k]) => k === tab);
  document.querySelectorAll('nav.bar [data-t]').forEach((b) => b.classList.toggle('on', b.dataset.t === (inBar ? tab : 'more')));
  clearInterval(S.clock);
  $('#main').innerHTML = '<p class="muted center" style="padding:30px">Loading…</p>';
  window.scrollTo(0, 0);
  act(V[tab]);
  if (ADMIN()) api('GET', '/dashboard').then((d) => {
    const n = d.pending.leaves + d.pending.corrections + d.pending.payslips;
    document.querySelectorAll('.b_appr').forEach((b) => { b.textContent = n; b.classList.toggle('hidden', !n); });
  }).catch(() => {});
}
const main = (html) => { $('#main').innerHTML = html; };
const monthPicker = (id, v, on) => `<input type="month" id="${id}" value="${v}" max="${thisMonth()}" onchange="${on}" style="max-width:190px">`;
const tabsBar = (items, cur, fn) => `<div class="tabs">${items.map(([k, l]) => `<button class="${k === cur ? 'on' : ''}" onclick="${fn}('${k}')">${l}</button>`).join('')}</div>`;
const thumbs = (s, uid, date) => (s.selfieIn ? `<img class="selfie-thumb" data-k="in${s.n}" data-u="${uid}" data-d="${date}" onclick="A.selfie(this)" alt="in">` : '') + (s.selfieOut ? `<img class="selfie-thumb" data-k="out${s.n}" data-u="${uid}" data-d="${date}" onclick="A.selfie(this)" alt="out">` : '');
const loadThumbs = () => document.querySelectorAll('#main img.selfie-thumb').forEach(loadThumb);

// Daily log: table on desktop, cards on mobile
function logList(rows, date) {
  if (!rows.length) return empty('cal', 'No punch records found', !ADMIN() || S.user.role !== 'owner' ? `<button class="btn pri sm" onclick="go('home')">+ Punch Now</button>` : '');
  const inStatus = (x) => (!x.in ? '-' : x.late ? chip(`Late ${x.lateMin}m`, 'amber') : chip('On Time', 'green'));
  const editBtn = (x) => (ADMIN() ? `<button class="btn sm" onclick="A.edit(${x.user_id},'${date}')">Edit</button>` : '');
  const pics = (x) => `<div class="row wrap" style="gap:4px">${x.sessions.map((s) => thumbs(s, x.user_id, date)).join('') || '<span class="muted">-</span>'}</div>`;
  return `<div class="tscroll web-only"><table><tr><th>Selfie</th><th>Employee</th><th>Shift</th><th>Punch In</th><th>In Status</th><th>Punch Out</th><th>Hours</th><th>Day Status</th><th></th></tr>
    ${rows.map((x) => `<tr data-q="${esc((x.name + ' ' + x.emp_id).toLowerCase())}"><td>${pics(x)}</td><td><b>${esc(x.name)}</b><div class="muted tiny">${esc(x.emp_id)}</div></td><td class="small">${esc(x.shift)}</td><td>${hm(x.in)}</td><td>${inStatus(x)}</td><td>${x.out ? hm(x.out) : x.in ? chip('In Office') : '-'}</td><td>${fmtMin(x.wh)}</td><td>${x.status === '-' ? '-' : spill(x.status)}</td><td>${editBtn(x)}</td></tr>`).join('')}</table></div>
    <div class="mob-only list">${rows.map((x) => `<div data-q="${esc((x.name + ' ' + x.emp_id).toLowerCase())}">
      <div class="row between"><div class="row">${avatar(x.name, 'sq')}<div><b>${esc(x.name)}</b><div class="muted tiny">${esc(x.emp_id)} · ${esc(x.shift)}</div></div></div>${x.status === '-' ? '' : spill(x.status)}</div>
      <div class="row between small" style="margin-top:8px"><span>In <b>${hm(x.in)}</b> · Out <b>${x.out ? hm(x.out) : x.in ? 'In Office' : '-'}</b> · ${fmtMin(x.wh)}</span>${inStatus(x)}</div>
      <div class="row between" style="margin-top:8px">${pics(x)}${editBtn(x)}</div></div>`).join('')}</div>`;
}

// ====== views ======
const V = {};

// ---- Home / Dashboard ----
V.home = async () => {
  const u = S.user, admin = ADMIN(), owner = u.role === 'owner', today = todayStr();
  const [t, att, rep, wall, emp, dash] = await Promise.all([
    owner ? null : api('GET', '/punch/today'),
    owner ? null : api('GET', '/attendance?month=' + thisMonth()),
    api('GET', '/report/daily?date=' + today),
    api('GET', '/celebrations'),
    admin ? api('GET', '/employees') : null,
    admin ? api('GET', '/dashboard') : null,
  ]);
  const h = Number(new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata' }).slice(0, 2));
  const greet = h < 12 ? 'Good Morning' : h < 17 ? 'Good Afternoon' : 'Good Evening';
  const ses = t ? t.sessions : [], open = !!(t && t.open), sh = t && t.shift;
  const statusText = !t ? '' : open ? 'Punched In' : ses.length ? 'Punched Out' : 'Not Punched In';

  const hero = `<div class="hero">
    <div class="row">${avatar(u.name, 'sq lg')}<div><h2>${greet}, ${esc(u.name.split(' ')[0])} 👋</h2>${chip(ROLE[u.role].toUpperCase(), 'red')}</div></div>
    ${t ? `<div class="row wrap" style="margin-top:10px">${chip(`${esc(sh.name)} (${sh.start} - ${sh.end})`)}${chip(`Grace ${sh.grace_in} min`)}${chip(`Half day: min ${fmtMin(sh.min_half)} hrs`)}${t.weeklyOff ? chip('Weekly Off Today', 'blue') : ''}</div>
      <div class="live"><div class="tiny">LIVE WORKING HOURS</div><div class="timer" id="live">00h 00m 00s</div></div>`
      : `<div class="muted" style="margin-top:10px">${dmyFull(today)} · Attendance is not tracked for the Owner</div>`}</div>`;

  const quota = admin ? `<div class="card accent" style="--c:var(--amber)">
    <div class="row between"><div><h3>Employee Quota</h3><div class="muted small">The employee limit can be changed in Settings</div></div><div class="right"><b class="big-num">${emp.used} / ${emp.max}</b><div class="muted tiny">Employees added</div></div></div>
    <div class="progress"><i style="width:${Math.min(100, Math.round((emp.used / emp.max) * 100))}%"></i></div>
    <button class="btn pri full" onclick="A.empForm()">+ Add Employee</button></div>` : '';

  const c = dash && dash.counts;
  const adminStats = admin ? `<div class="grid4">
      <div class="stat"><div class="k">Total staff</div><div class="v">${c.total}</div></div>
      <div class="stat"><div class="k">Present</div><div class="v" style="color:var(--green)">${c.P + c.HD}</div></div>
      <div class="stat"><div class="k">Absent</div><div class="v" style="color:#ff7a70">${c.A}</div></div>
      <div class="stat"><div class="k">Not Yet In</div><div class="v" style="color:var(--amber)">${c.notIn}</div></div></div>` : '';
  const pending = admin && (dash.pending.leaves + dash.pending.corrections + dash.pending.payslips) ? `<div class="card row between wrap"><div><b>Pending approvals</b><div class="muted small">Leave ${dash.pending.leaves} · Correction ${dash.pending.corrections} · Pay slip ${dash.pending.payslips}</div></div><button class="btn amb sm" onclick="go('approvals')">Review</button></div>` : '';

  const tiles = t ? [`<div class="grid4">
    ${tile('finger', "Today's status", statusText, open ? 'Remember to punch out' : 'Ready', 'red')}
    ${tile('pin', 'Geofence', t.office ? esc(t.office.name) : 'Anywhere', t.office ? `Within ${t.office.radius} m` : 'Punch from anywhere', 'green')}
    ${tile('shift', 'Shift', `${fmtMin(sh.min_full)} hrs`, 'Required for a full day', 'blue')}
    ${tile('gift', 'Celebrations today', `${wall.today.length}`, wall.today.length ? 'Send your wishes' : 'None today', 'amber')}</div>`, `<div class="grid3 three"><div class="stat"><div class="k">Present Days</div><div class="v">${att.summary.P + att.summary.HD}</div></div>
      <div class="stat"><div class="k">Late (This Month)</div><div class="v" style="color:var(--amber)">${att.summary.lateCount}</div></div>
      <div class="stat"><div class="k">Total Hours</div><div class="v">${fmtMin(att.summary.workMin)}</div></div></div>`] : ['', ''];

  const station = t ? `<div class="card station">
    <div class="row between wrap"><div><h3>Geofence, Shift &amp; Selfie Station</h3><div class="muted small">Punch with GPS, selfie and shift timing verification</div></div>${chip(t.office ? '📍 ' + esc(t.office.name) : '🌐 Open Location', 'amber')}</div>
    <div class="punch-wrap"><button class="punch ${open ? 'out' : ''}" onclick="A.punch('${open ? 'out' : 'in'}')">${icon('camera')}<b>${open ? 'PUNCH OUT' : 'PUNCH IN'}</b><small>Selfie + Shift Check</small></button></div>
    <div class="center">${ses.length ? ses.map((x) => chip(`${hm(x.in_time)} → ${x.out_time ? hm(x.out_time) : 'In Office'}`)).join(' ') : '<span class="muted small">No punch recorded today</span>'}</div>
    <div class="center muted tiny" style="margin-top:6px">Punch out when leaving for lunch or a break, and punch in again when you return.</div>
    <div class="subcard row between wrap"><div class="row"><i class="ficon sm">${icon('pin')}</i><div><b class="small">${t.office ? esc(t.office.name) : 'Open Location / Anywhere'}</b><div class="muted tiny">${t.office ? `Allowed radius: ${t.office.radius} m` : 'No radius limit'}</div></div></div>${chip('GPS', 'green')}</div></div>` : '';

  const celebrate = `<div class="card"><div class="row between"><div><h3>🎂 Today's Celebrations</h3><div class="muted small">Birthdays</div></div>${chip('Today', 'amber')}</div>
    <div class="list">${wall.today.map((w) => `<div>🎉 <b>${esc(w.name)}</b></div>`).join('') || '<p class="muted center small">No celebrations today</p>'}</div>
    <button class="btn full" onclick="go('wall')">View full Celebrations Wall &amp; Send Wishes →</button></div>`;

  const quick = t ? `<div class="grid4 quick">
    <button class="btn" onclick="go('leaves')">${icon('cal')}Apply Leave</button>
    <button class="btn" onclick="go('logs','month')">${icon('clock')}Punch History</button>
    <button class="btn" onclick="go('corrections')">${icon('edit')}Correction</button>
    <button class="btn" onclick="go('payroll','mine')">${icon('money')}Pay Slip</button></div>` : '';

  const rows = rep.rows.filter((x) => x.in);
  const logs = `<div class="card"><div class="row between wrap"><div><h3>Today's Attendance Log ${chip(dmy(today), 'amber')}</h3></div>
    <div class="row">${admin ? `<button class="btn pri sm" onclick="download('/muster?month=${thisMonth()}','muster.xlsx')">Export Attendance</button>` : ''}<button class="btn sm" onclick="go('logs')">Full Log →</button></div></div>${logList(rows, today)}</div>`;

  // Staff who mark attendance see the punch button first
  const body = t ? `${tiles[0]}<div class="cols">${station}${celebrate}</div>${pending}${adminStats}${quota}${tiles[1]}${quick}` : `${adminStats}${pending}${quota}${celebrate}`;
  main(`<div class="gap dash">${hero}${body}${logs}</div>`);
  loadThumbs();
  if (t) {
    const sec = (x) => x.split(':').reduce((a, n) => a * 60 + Number(n), 0);
    const tick = () => {
      const el = $('#live'); if (!el) return;
      const now = sec(new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata' }));
      const n = ses.reduce((a, x) => a + Math.max(0, (x.out_time ? sec(x.out_time) : now) - sec(x.in_time)), 0);
      el.textContent = [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60].map((v, i) => String(v).padStart(2, '0') + 'hms'[i]).join(' ');
    };
    tick(); S.clock = setInterval(tick, 1000);
  }
};

// ---- Attendance & Logs ----
V.logs = async () => {
  const admin = ADMIN();
  const tabs = admin ? [['daily', 'Daily Log'], ['month', 'Employee'], ['muster', 'Muster Roll']] : [['daily', 'Daily Report'], ['month', 'Monthly Report']];
  const tab = S.sub.logs || 'daily';
  const date = S.date || todayStr();
  const actions = `${admin ? `<button class="btn pri sm" onclick="download('/muster?month=${date.slice(0, 7)}','muster.xlsx')">Export</button>` : ''}
    ${S.user.role !== 'owner' ? `<button class="btn amb sm" onclick="go('home')">Punch</button><button class="btn sm" onclick="go('corrections')">Correction</button>` : ''}`;
  main(`<div class="gap">${pageHead('Attendance Log', 'Selfie and shift timing records', actions)}${tabsBar(tabs, tab, 'A.logTab')}<div id="attbody" class="gap"></div></div>`);
  const body = $('#attbody');
  if (tab === 'daily') {
    const r = await api('GET', '/report/daily?date=' + date);
    const rows = admin ? r.rows : r.rows.filter((x) => x.in);
    body.innerHTML = `<div class="card"><div class="row wrap">${admin ? '<input class="grow" id="logq" placeholder="Employee search…" style="min-width:160px">' : '<span class="grow"></span>'}<input type="date" value="${date}" max="${todayStr()}" onchange="S.date=this.value;V.logs()" style="max-width:180px"></div>
      <div class="muted small" style="margin-top:8px">${rows.filter((x) => x.in).length} punch log</div></div><div class="card">${logList(rows, date)}</div>`;
    const q = $('#logq');
    if (q) q.oninput = () => body.querySelectorAll('[data-q]').forEach((el) => el.classList.toggle('hidden', !el.dataset.q.includes(q.value.toLowerCase())));
    loadThumbs();
  } else if (tab === 'month') {
    if (!admin) return attendanceView(S.user.id, body);
    const emps = (await api('GET', '/employees')).rows.filter((e) => e.active);
    if (!emps.some((e) => e.id === S.empSel)) S.empSel = emps[0] && emps[0].id;
    body.innerHTML = emps.length ? `<select id="empsel" onchange="S.empSel=Number(this.value);V.logs()">${emps.map((e) => `<option value="${e.id}" ${e.id === S.empSel ? 'selected' : ''}>${esc(e.name)} (${esc(e.emp_id)})</option>`).join('')}</select><div id="empbody"></div>` : empty('team', 'Add an employee in Team Management first');
    if (S.empSel) await attendanceView(S.empSel, $('#empbody'));
  } else {
    const ym = S.musterMonth || thisMonth();
    body.innerHTML = `<div class="card gap"><h3>Attendance Muster Roll (Excel)</h3><p class="muted small" style="margin:0">Monthly sheet for all staff with IN, OUT, WH, OT and Fine rows, plus totals for Payable Days, Salary, Present, Absent, Half Days, Paid Leave and Weekly Off.</p>
      <div class="row wrap">${monthPicker('mm', ym, 'S.musterMonth=this.value')}<button class="btn pri" onclick="A.muster()">⬇ Download .xlsx</button></div></div>`;
  }
};

async function attendanceView(uid, container) {
  const ym = S.month || thisMonth();
  const a = await api('GET', `/attendance?month=${ym}&user_id=${uid}`);
  S.cur = a; const s = a.summary;
  const first = a.days[0].dow;
  let cal = WD.map((d) => `<div class="h">${d}</div>`).join('') + '<div class="e"></div>'.repeat(first);
  for (const d of a.days) cal += `<div class="d ${d.status} ${d.late ? 'late' : ''}" onclick="A.day('${d.date}')"><b>${d.d}</b><span>${d.status === '-' ? '' : d.status}${d.lateHD ? '*' : ''}</span></div>`;
  const rows = a.days.filter((d) => d.status !== '-' || d.in).map((d) => `<tr><td>${dmy(d.date)} <span class="muted small">${WD[d.dow]}</span></td><td>${d.status === '-' ? '' : spill(d.status)}</td><td>${hm(d.in)}</td><td>${hm(d.out)}</td><td>${fmtMin(d.wh)}</td><td class="small muted">${d.late ? `Late ${d.lateMin}m ` : ''}${d.breakMin ? `Break ${fmtMin(d.breakMin)} ` : ''}${esc(d.note || '')}</td></tr>`).join('');
  const stat = (k, v, col = '') => `<div class="stat"><div class="k">${k}</div><div class="v" ${col ? `style="color:${col}"` : ''}>${v}</div></div>`;
  container.innerHTML = `<div class="gap"><div class="row between wrap"><h3>${esc(a.user.name)} · ${monLabel(ym)}</h3>${monthPicker('mpick', ym, 'A.month(this.value)')}</div>
    <div class="grid4">${stat('Present', s.P, 'var(--green)')}${stat('Half Day', s.HD, 'var(--amber)')}${stat('Absent', s.A, '#ff7a70')}${stat('Paid Leave', s.PL, 'var(--purple)')}
      ${stat('Weekly Off', s.WO, 'var(--blue)')}${stat('Late', s.lateCount)}${stat('Payable Days', s.payable)}${stat('Leave balance', `${a.leave.remaining}/${a.leave.quota}`)}</div>
    <div class="card"><div class="cal">${cal}</div><p class="muted small" style="margin:10px 0 0">* = Automatic half day for repeated late arrival · Amber border = Late · Tap a day to view details</p></div>
    <div class="card tscroll"><h3 style="margin-bottom:6px">Monthly punch report</h3><table><tr><th>Date</th><th>Status</th><th>In</th><th>Out</th><th>Hours</th><th>Note</th></tr>${rows || '<tr><td colspan=6 class="muted">No records found</td></tr>'}</table></div></div>`;
}

// ---- Leaves & Weekly Off ----
function requestItem(x, title, sub, kind, extra = '') {
  return `<div><div class="row between wrap"><div>${title}<div class="muted small">${sub}${x.decision_note ? ' · Note: ' + esc(x.decision_note) : ''}</div></div>
    <div class="row">${pill(x.status)}${extra}${x.status === 'pending' ? `<button class="btn sm ok" onclick="A.decide('${kind}',${x.id},'approved')">Approve</button><button class="btn sm bad" onclick="A.decide('${kind}',${x.id},'rejected')">Reject</button>` : ''}</div></div></div>`;
}
V.leaves = async () => {
  const admin = ADMIN(), owner = S.user.role === 'owner';
  const [r, all, meta] = await Promise.all([api('GET', '/leaves'), admin ? api('GET', '/leaves?all=1') : null, api('GET', '/meta')]);
  const b = r.balance, wo = Number(meta.settings.weekly_off);
  const quota = `<div class="card accent row between wrap" style="--c:var(--amber)"><div><div class="muted small">Monthly Paid Leave Quota</div><h2>${b.quota} Day / Month (CL + PL)</h2></div>${owner ? '' : chip(`Used: ${b.used} | Remaining: ${b.remaining}`, b.remaining ? 'green' : 'red')}</div>`;
  const weekly = `<div class="card"><div class="row between"><h3>Weekly Off</h3>${chip('Paid', 'blue')}</div>
    ${admin ? `<label>Weekly Off Day</label><select id="wo_day">${WDL.map((d, i) => `<option value="${i}" ${wo === i ? 'selected' : ''}>${d}</option>`).join('')}</select><button class="btn pri full" style="margin-top:12px" onclick="A.weeklyOff()">Update Weekly Off Policy</button>` : `<p class="muted">Every ${WDL[wo]} is a weekly off.</p>`}</div>`;
  const apply = owner ? '' : `<div class="card"><h3>Apply Leave</h3><label>Leave Category</label><select id="lv_type"><option value="CL">Casual Leave (CL)</option><option value="PL">Paid Leave (PL)</option><option value="HWP">Half Day Without Pay (HWP)</option></select>
    <label>Leave Date</label><input type="date" id="lv_date" value="${todayStr()}"><label>Reason / Note</label><textarea id="lv_reason" rows="2" placeholder="e.g. Personal work / Medical"></textarea>
    <button class="btn pri full big" style="margin-top:12px" onclick="A.leave()">➤ Submit Leave Application</button></div>`;
  const pend = admin ? all.rows.filter((l) => l.status === 'pending') : [];
  const team = admin ? `<div class="card list"><h3>Pending Team Leave Requests (${pend.length})</h3>${pend.map((l) => requestItem(l, `<b>${esc(l.name)}</b> · ${l.type} · ${dmyFull(l.date)}`, esc(l.reason || ''), 'leaves')).join('') || '<p class="muted">No pending requests</p>'}</div>` : '';
  const mine = owner ? '' : `<div class="card list"><h3>My Requests</h3>${r.rows.map((l) => `<div class="row between"><div><b>${l.type}</b> · ${dmyFull(l.date)}<div class="muted small">${esc(l.reason || '')}${l.decision_note ? ' · Note: ' + esc(l.decision_note) : ''}</div></div>
    <div class="row">${pill(l.status)}${l.status === 'pending' ? `<button class="btn sm bad" onclick="A.cancelLeave(${l.id})">Cancel</button>` : ''}</div></div>`).join('') || '<p class="muted">No requests yet</p>'}</div>`;
  main(`<div class="gap">${pageHead('Leaves & Weekly Off', '')}${quota}${weekly}${team}${apply}${mine}</div>`);
};

// ---- Correction ----
V.corrections = async () => {
  const r = await api('GET', '/corrections');
  const form = S.user.role === 'owner' ? '' : `<div class="card"><p class="muted small" style="margin:0">Missed a punch or recorded the wrong time? Submit the correct time for HR/Manager approval.</p>
    <label>Date</label><input type="date" id="co_date" max="${todayStr()}" value="${S.corrDate || todayStr()}">
    <div class="grid2 two"><div><label>In time</label><input type="time" id="co_in"></div><div><label>Out time</label><input type="time" id="co_out"></div></div>
    <label>Reason</label><textarea id="co_reason" rows="2"></textarea>
    <button class="btn pri full big" style="margin-top:12px" onclick="A.correction()">➤ Submit Request</button></div>`;
  S.corrDate = null;
  main(`<div class="gap">${pageHead('Attendance Correction', '', '', true)}${form}
    <div class="card list"><h3>My Requests</h3>${r.rows.map((c) => `<div class="row between"><div><b>${dmyFull(c.date)}</b> · In ${hm(c.in_time)} · Out ${hm(c.out_time)}<div class="muted small">${esc(c.reason)}${c.decision_note ? ' · Note: ' + esc(c.decision_note) : ''}</div></div>${pill(c.status)}</div>`).join('') || '<p class="muted">No requests yet</p>'}</div></div>`);
};

// ---- Payroll & Pay slips ----
V.payroll = async () => {
  const admin = ADMIN(), owner = S.user.role === 'owner';
  const tab = !admin ? 'mine' : owner ? 'team' : S.sub.payroll || 'team';
  const tabs = admin && !owner ? tabsBar([['team', 'Team Payroll'], ['mine', 'My Pay Slips']], tab, 'A.payTab') : '';
  let body = '';
  if (tab === 'team') {
    const ym = S.payMonth || thisMonth();
    const r = await api('GET', '/payroll?month=' + ym);
    body = `<div class="row wrap"><span class="muted">Month:</span>${monthPicker('pm', ym, 'S.payMonth=this.value;V.payroll()')}${ym === thisMonth() ? chip('Current month (to date)', 'amber') : ''}</div>
      ${r.rows.map((p) => `<div class="card"><div class="row between"><div><b>${esc(p.name)}</b><div class="muted tiny">${esc(p.email || p.emp_id)}</div></div><div class="right"><b class="big-num">${inr(p.net)}</b><div class="muted tiny">Net Payable</div></div></div>
        <div class="grid3 three" style="margin-top:10px"><div class="box"><div class="tiny muted">BASE PAY</div><b>${inr(p.base_salary)}</b></div><div class="box amber"><div class="tiny muted">PAYABLE DAYS</div><b>${p.payable} / ${p.days}</b></div>
        <div class="box green"><div class="tiny muted">PRESENT + HALF + WO + PL</div><b class="small">${p.P}P + ${p.HD}HD + ${p.WO}WO + ${p.PL}PL</b></div></div>
        <div class="row between" style="margin-top:10px"><span class="muted small">Bank: ${esc(p.bank_name || '-')}</span><button class="btn sm ok" onclick="download('/payroll/${p.user_id}/pdf?month=${ym}','payslip.pdf')">⬇ Pay Slip</button></div></div>`).join('') || empty('money', 'No staff found')}`;
  } else {
    const r = await api('GET', '/payslips');
    const months = []; let [y, m] = thisMonth().split('-').map(Number);
    for (let i = 0; i < 12; i++) { m--; if (m < 1) { m = 12; y--; } months.push(`${y}-${String(m).padStart(2, '0')}`); }
    body = `<div class="card"><h3>Pay slip request</h3><p class="muted small" style="margin:4px 0 8px">Select the months you need. A separate slip is generated for each month and can be downloaded once approved.</p>
      <div class="grid3">${months.map((x) => `<label class="pick"><input type="checkbox" class="psm" value="${x}"> ${monLabel(x)}</label>`).join('')}</div>
      <button class="btn pri full big" style="margin-top:12px" onclick="A.payReq()">➤ Submit Request</button></div>
      <div class="card list"><h3>My Pay Slips</h3>${r.rows.map((p) => `<div class="row between"><div><b>${monLabel(p.month)}</b><div class="muted small">${esc(p.decision_note || '')}</div></div><div class="row">${pill(p.status)}${p.status === 'approved' ? `<button class="btn sm amb" onclick="download('/payslips/${p.id}/pdf','payslip.pdf')">⬇ PDF</button>` : ''}</div></div>`).join('') || '<p class="muted">No requests yet</p>'}</div>`;
  }
  main(`<div class="gap">${pageHead(admin ? 'Payroll & Salary' : 'Pay Slips', '', '', true)}${tabs}${body}</div>`);
};

// ---- Approvals (admin) ----
V.approvals = async () => {
  if (!ADMIN()) return go('home');
  const tab = S.sub.approvals || 'leave';
  let rows = '';
  if (tab === 'leave') {
    const r = await api('GET', '/leaves?all=1');
    rows = r.rows.map((l) => requestItem(l, `<b>${esc(l.name)}</b> · ${l.type} · ${dmyFull(l.date)}`, esc(l.reason || ''), 'leaves')).join('');
  } else if (tab === 'correction') {
    const r = await api('GET', '/corrections?all=1');
    rows = r.rows.map((c) => requestItem(c, `<b>${esc(c.name)}</b> · ${dmyFull(c.date)} · In ${hm(c.in_time)} · Out ${hm(c.out_time)}`, esc(c.reason), 'corrections')).join('');
  } else {
    const r = await api('GET', '/payslips?all=1');
    rows = r.rows.map((p) => requestItem(p, `<b>${esc(p.name)}</b> · ${monLabel(p.month)}`, '', 'payslips', `<button class="btn sm" onclick="download('/payslips/${p.id}/pdf?preview=1','slip.pdf')">View</button>`)).join('');
  }
  main(`<div class="gap">${pageHead('Approvals', '', '', true)}${tabsBar([['leave', 'Leave'], ['correction', 'Correction'], ['payslip', 'Pay Slip']], tab, 'A.apprTab')}<div class="card list">${rows || '<p class="muted">No requests found</p>'}</div></div>`);
};

// ---- Celebrations Wall ----
V.wall = async () => {
  const c = await api('GET', '/celebrations');
  const wishBtn = (id) => `<button class="btn sm amb" data-wish="${id}">🎉 Send Wish</button>`;
  main(`<div class="gap">${pageHead('Celebrations Wall', 'Birthdays and announcements')}
    <div class="card"><h3>Today\'s Birthdays</h3><div class="list">${c.today.map((u) => `<div class="row between"><span>🎂 <b>${esc(u.name)}</b></span>${u.id !== S.user.id ? wishBtn(u.id) : '<span class="muted small">Happy birthday to you!</span>'}</div>`).join('') || '<p class="muted center">No celebrations today</p>'}</div></div>
    ${c.upcoming.length ? `<div class="card"><h3>Upcoming This Month</h3><div class="list">${c.upcoming.map((u) => `<div>🎈 <b>${esc(u.name)}</b> · ${dmy('2000-' + u.dob)}</div>`).join('')}</div></div>` : ''}
    ${ADMIN() ? `<div class="card"><h3>Post an Announcement</h3><textarea id="post_t" rows="2" placeholder="Write a message for everyone…"></textarea><button class="btn pri" style="margin-top:8px" onclick="A.post()">Publish</button></div>` : ''}
    <div class="card"><h3>Posts</h3><div class="list">${c.posts.map((p) => `<div><div class="wish">${esc(p.text)}</div><div class="muted small" style="margin-top:4px">${esc(p.author)} · ${esc(p.created_at.slice(0, 10))} ${ADMIN() ? `<a href="#" onclick="A.delPost(${p.id});return false">Delete</a>` : ''}</div></div>`).join('') || '<p class="muted">No posts yet</p>'}</div></div>
    <div class="card"><h3>Wishes</h3><div class="list">${c.wishes.map((w) => `<div><b>${esc(w.from_name)}</b>${w.to_name ? ' → <b>' + esc(w.to_name) + '</b>' : ''}: ${esc(w.text)}</div>`).join('') || '<p class="muted">No wishes yet</p>'}</div></div></div>`);
  document.querySelectorAll('[data-wish]').forEach((b) => (b.onclick = () => { const p = c.today.find((u) => u.id === Number(b.dataset.wish)); A.wish(p.id, p.name); }));
};

// ---- More: Workforce Hub ----
V.more = async () => {
  const a = ADMIN();
  const hub = (k, ic, t, sub, color) => `<button class="hubitem" style="--c:var(--${color})" onclick="${k === 'logout' ? 'A.logout()' : `go('${k}')`}"><i>${icon(ic)}</i><span><b>${t}</b><small>${sub}</small></span>${k === 'approvals' ? badge() : ''}</button>`;
  main(`<div class="gap"><div class="row"><i class="ficon">${icon('more')}</i><div><h2>Workforce Hub</h2><div class="muted small">All tools and features</div></div></div>
    <div class="hub">${hub('payroll', 'money', a ? 'Payroll & Salary' : 'Pay Slips', 'Pay slip & payable days', 'green')}
      ${a ? hub('approvals', 'check', 'Approvals', 'Leave, correction, pay slip', 'amber') + hub('team', 'team', 'Team', 'Members & logins', 'blue') + hub('shifts', 'shift', 'Shift Schedules', 'Grace & timings', 'amber') + hub('offices', 'pin', 'Geofence Offices', 'GPS & radius', 'purple') + hub('audit', 'doc', 'Company Audit', 'Record of all changes', 'blue') + hub('settings', 'gear', 'Settings', 'Company, policy, departments', 'amber')
        : hub('corrections', 'edit', 'Correction', 'Fix a punch record', 'amber')}
      ${hub('profile', 'user', 'Profile & KYC', 'Bank & identity', 'green')}${hub('logout', 'out', 'Sign Out', 'End your session', 'red')}</div></div>`);
  if (a) api('GET', '/dashboard').then((d) => { const n = d.pending.leaves + d.pending.corrections + d.pending.payslips; document.querySelectorAll('.b_appr').forEach((b) => { b.textContent = n; b.classList.toggle('hidden', !n); }); }).catch(() => {});
};

// ---- Team ----
const canEdit = (e) => e.role === 'employee' || S.user.role === 'owner';
V.team = async () => {
  if (!ADMIN()) return go('home');
  const r = await api('GET', '/employees');
  S.team = r.rows;
  main(`<div class="gap">${pageHead('Team Management', `Employees: ${r.used} / ${r.max}`, `<button class="btn ok sm" onclick="download('/employees/export','Team_List.xlsx')">⬇ Excel</button><button class="btn pri sm" onclick="A.empForm()">+ Add Member</button>`, true)}
    <input id="teamq" placeholder="Search by name, ID, department or role…" value="${esc(S.teamQ || '')}">
    <div class="row between"><span class="muted small" id="tcount"></span><button class="back" onclick="V.team()">↻ Refresh</button></div>
    <div class="gap">${r.rows.map((e) => `<div class="card member ${e.active ? '' : 'off'}" data-q="${esc([e.name, e.emp_id, e.dept, ROLE[e.role], e.email].join(' ').toLowerCase())}">
      <div class="row between"><div class="row">${avatar(e.name, 'sq')}<div><b>${esc(e.name)}</b> ${chip(esc(e.emp_id), 'blue')}<div class="muted tiny">${esc(e.email || '')}</div></div></div>${chip(ROLE[e.role].toUpperCase() + (e.active ? '' : ' · INACTIVE'), e.role === 'employee' ? '' : 'amber')}</div>
      <div class="row wrap small" style="margin-top:8px"><span>${esc(e.designation || '-')} • ${esc(e.dept || '-')}</span>${chip(esc(e.shift_name || 'Default shift'))}${chip(e.office_name ? '🏢 ' + esc(e.office_name) : '🌐 Anywhere Allowed', 'amber')}</div>
      <div class="row between wrap" style="margin-top:8px"><span class="muted small">${[e.phone && esc(e.phone), inr(e.base_salary)].filter(Boolean).join(' · ')}</span>
      <div class="row">${canEdit(e) ? `<button class="btn sm" onclick="A.loginId(${e.id})">${icon('key')} Login ID</button><button class="iconbtn" title="Edit" aria-label="Edit" onclick="A.empForm(${e.id})">${icon('edit')}</button>${e.active ? `<button class="iconbtn danger" title="Deactivate" aria-label="Deactivate" onclick="A.deactivate(${e.id})">${icon('trash')}</button>` : ''}${!e.active && S.user.role === 'owner' ? `<button class="btn sm bad" onclick="A.purge(${e.id})">Delete Permanently</button>` : ''}` : ''}</div></div></div>`).join('') || empty('team', 'No team members yet')}</div></div>`);
  const q = $('#teamq');
  const filter = () => { S.teamQ = q.value; let n = 0; document.querySelectorAll('#main .member').forEach((el) => { const hit = el.dataset.q.includes(q.value.toLowerCase()); el.classList.toggle('hidden', !hit); if (hit) n++; }); $('#tcount').textContent = plural(n, 'member'); };
  q.oninput = filter; filter();
};

// ---- Shifts ----
const addMin = (t, m) => { const n = (Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) + m) % 1440; return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`; };
V.shifts = async () => {
  if (!ADMIN()) return go('home');
  const [meta, emp] = await Promise.all([api('GET', '/meta'), api('GET', '/employees')]);
  S.meta = meta;
  const box = (k, v) => `<div class="box"><div class="tiny muted">${k}</div><b>${v}</b></div>`;
  main(`<div class="gap">${pageHead('Work Shifts', 'Timings, grace periods and half day limits', `<button class="btn pri sm" onclick="A.shiftForm()">+ Create Shift</button>`, true)}
    ${meta.shifts.map((x) => { const used = emp.rows.filter((e) => e.shift_id === x.id).length; return `<div class="card"><div class="row between"><h3>${esc(x.name)}</h3>${used ? chip(`Assigned: ${used}`, 'blue') : ''}</div>
      <div class="grid2 two" style="margin-top:10px">${box('WORKING HOURS', `${x.start} - ${x.end}`)}${box('IN GRACE BUFFER', `${x.grace_in} min (late after ${addMin(x.start, x.grace_in)})`)}${box('OUT BUFFER', `${x.grace_out} min grace`)}${box('HALF / FULL DAY', `${fmtMin(x.min_half)} / ${fmtMin(x.min_full)} hrs`)}</div>
      <div class="note">ℹ️ Punch in up to ${addMin(x.start, x.grace_in)} is on time. Working less than ${fmtMin(x.min_half)} hrs is marked Absent.</div>
      <div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn sm" onclick="A.shiftForm(${x.id})">Edit</button>${meta.shifts.length > 1 ? `<button class="btn sm bad" onclick="A.del('shifts',${x.id})">Delete</button>` : ''}</div></div>`; }).join('')}</div>`);
};

// ---- Geofence offices ----
V.offices = async () => {
  if (!ADMIN()) return go('home');
  S.meta = await api('GET', '/meta');
  main(`<div class="gap">${pageHead('Geofence Locations', 'Employees assigned to an office can punch only within its radius', `<button class="btn pri sm" onclick="A.officeForm()">+ Add Office</button>`, true)}
    <div class="card row"><i class="ficon sm">${icon('pin')}</i><div><b>🌐 Open Location / Anywhere (Field, Sales)</b><div class="muted small">Employees without an assigned office can punch from anywhere</div></div></div>
    ${S.meta.offices.map((o) => `<div class="card row between wrap"><div class="row"><i class="ficon sm">${icon('pin')}</i><div><b>${esc(o.name)}</b><div class="muted small">${o.lat}, ${o.lng} · ${o.radius} m</div></div></div><div class="row"><button class="btn sm" onclick="A.officeForm(${o.id})">Edit</button><button class="btn sm bad" onclick="A.del('offices',${o.id})">Delete</button></div></div>`).join('')}</div>`);
};

// ---- Settings ----
V.settings = async () => {
  if (!ADMIN()) return go('home');
  S.meta = await api('GET', '/meta'); const m = S.meta, s = m.settings;
  main(`<div class="gap">${pageHead('Settings', '', '', true)}
    <div class="card"><h3>Company &amp; Policy</h3>
      <label>Company Name</label><input id="s_co" value="${esc(s.company_name)}">
      <div class="grid2"><div><label>Max employees</label><input id="s_max" type="number" min="1" value="${esc(s.max_employees)}"></div>
      <div><label>Weekly off</label><select id="s_wo">${WDL.map((d, i) => `<option value="${i}" ${Number(s.weekly_off) === i ? 'selected' : ''}>${d}</option>`).join('')}</select></div>
      <div><label>Paid leave per month (CL + PL)</label><input id="s_lv" type="number" min="0" value="${esc(s.leave_per_month)}"></div>
      <div><label>Late arrivals per half day</label><input id="s_late" type="number" min="1" value="${esc(s.late_count_for_halfday)}"></div></div>
      <button class="btn pri full" style="margin-top:12px" onclick="A.saveSettings()">Save</button></div>
    <div class="card"><h3>Departments</h3><div class="row" style="margin:8px 0"><input id="dep_n" placeholder="New department"><button class="btn amb" onclick="A.addDept()">Add</button></div>
      <div class="list">${m.departments.map((d) => `<div class="row between"><span>${esc(d.name)}</span><button class="btn sm bad" onclick="A.del('departments',${d.id})">Delete</button></div>`).join('') || '<p class="muted">No departments yet</p>'}</div></div></div>`);
};

// ---- Audit ----
V.audit = async () => {
  if (!ADMIN()) return go('home');
  const r = await api('GET', '/audit?limit=300');
  main(`<div class="gap">${pageHead('Company Logs & Audit', 'Who changed what, and when', '', true)}
    <div class="card tscroll"><table><tr><th>Time (UTC)</th><th>Changed By</th><th>Action</th><th>Old → New</th></tr>${r.rows.map((a) => `<tr><td class="small">${esc(a.at)}</td><td class="small">${esc(a.actor_name)}</td><td><b class="small">${esc(sentence(a.action))}</b><div class="muted small">${esc(sentence(a.entity))} ${esc(a.entity_id || '')}</div></td>
    <td class="small muted" style="max-width:320px;word-break:break-all">${esc(a.old_value || '')}${a.old_value && a.new_value ? ' → ' : ''}${esc(a.new_value || '')}</td></tr>`).join('')}</table></div></div>`);
};

// ---- Profile ----
V.profile = async () => {
  const me = (await api('GET', '/me')).user; S.user = me;
  const line = (k, v) => `<div class="row between"><span class="muted">${k}:</span><span class="right">${esc(v || '-')}</span></div>`;
  main(`<div class="gap">${pageHead('Profile & KYC', '', '', true)}
    <div class="card center">${avatar(me.name, 'xl')}<h2>${esc(me.name)}</h2><div class="muted small">${esc(me.designation || '')}${me.dept ? ' · ' + esc(me.dept) : ''}</div>${chip(ROLE[me.role].toUpperCase(), 'amber')} ${chip(esc(me.emp_id), 'blue')}</div>
    <div class="card"><div class="row between"><h3>Identity &amp; Bank Details</h3><button class="btn sm amb" onclick="A.kycForm()">Edit KYC</button></div>
      <div class="list">${line('Email', me.email)}${line('Phone', me.phone)}${me.role !== 'owner' ? line('Base Salary', inr(me.base_salary) + ' / month') : ''}${line('Bank Name', me.bank_name)}${line('Account No', me.account_no)}${line('IFSC Code', me.ifsc)}</div></div>
    <div class="card"><h3>Change Password</h3><label>Current Password</label><input id="pw_old" type="password"><label>New Password</label><input id="pw_new" type="password">
      <button class="btn full" style="margin-top:12px" onclick="A.password()">Update Password</button></div>
    <button class="btn bad full" onclick="A.logout()">Log Out of Session</button></div>`);
};

// ====== camera / punch ======
let camStream = null;
function stopCam() { if (camStream) { camStream.getTracks().forEach((t) => t.stop()); camStream = null; } }
function getPos() {
  return new Promise((res) => {
    if (!navigator.geolocation) return res(null);
    navigator.geolocation.getCurrentPosition((p) => res({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }), () => res(null), { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
  });
}

// ====== actions ======
const A = {
  month(v) { S.month = v; V.logs(); },
  logTab(k) { S.sub.logs = k; V.logs(); },
  payTab(k) { S.sub.payroll = k; V.payroll(); },
  weeklyOff() { act(async () => { await api('PUT', '/settings', { weekly_off: val('wo_day') }); toast('Weekly off updated'); V.leaves(); }); },
  kycForm() {
    const me = S.user;
    modal(`<h3>KYC / Bank details</h3><label>Name (as per bank account)</label><input id="k_name" value="${esc(me.name)}">
      <label>Phone</label><input id="k_phone" value="${esc(me.phone || '')}" inputmode="tel">
      <label>Bank Name</label><input id="k_bank" value="${esc(me.bank_name || '')}">
      <label>Account number</label><input id="k_acc" value="${esc(me.account_no || '')}" inputmode="numeric">
      <label>IFSC code</label><input id="k_ifsc" value="${esc(me.ifsc || '')}" autocapitalize="characters">
      <div class="row" style="margin-top:14px"><button class="btn grow" onclick="closeModal()">Cancel</button><button class="btn pri grow" onclick="A.kyc()">Save</button></div>`);
  },
  loginId(id) {
    const e = S.team.find((x) => x.id === id);
    modal(`<h3>Login ID · ${esc(e.name)}</h3><div class="card" style="margin:10px 0"><div class="row between"><span class="muted">Employee ID</span><b>${esc(e.emp_id)}</b></div></div>
      <p class="muted small">Existing passwords cannot be viewed. If it has been forgotten, generate a new one.</p>
      <div class="row"><button class="btn grow" onclick="closeModal()">Close</button><button class="btn amb grow" onclick="A.resetPw(${id})">Generate New Password</button></div>`);
  },
  deactivate(id) {
    const e = S.team.find((x) => x.id === id);
    if (!confirm(`Deactivate ${e.name}? Their login will be disabled. All records will be retained.`)) return;
    act(async () => { await api('PUT', '/employees/' + id, { ...e, active: false }); toast('Member deactivated'); V.team(); });
  },
  purge(id) {
    const e = S.team.find((x) => x.id === id);
    const typed = prompt(`Permanently delete ${e.name}?\n\nAttendance, leave, pay slip and selfie records will be erased and cannot be recovered.\n\nType the Employee ID (${e.emp_id}) to confirm:`);
    if (typed === null) return;
    if (typed.trim().toLowerCase() !== e.emp_id.toLowerCase()) return toast('Employee ID does not match. Nothing was deleted.', true);
    act(async () => { await api('DELETE', '/employees/' + id); toast('Member permanently deleted'); V.team(); });
  },
  apprTab(k) { S.sub.approvals = k; V.approvals(); },
  logout() { act(async () => { await api('POST', '/logout'); logoutLocal(); }); },

  async punch(type) {
    modal(`<h3>${type === 'in' ? 'Punch In' : 'Punch Out'} – Take a Selfie</h3><p class="muted small" id="gps">📍 Getting your location…</p>
      <video class="cam" id="cam" autoplay playsinline muted></video><div class="err" id="cam_err"></div>
      <div class="row" style="margin-top:12px"><button class="btn grow" onclick="closeModal()">Cancel</button><button class="btn pri grow" id="snap" disabled>📸 Capture &amp; Punch</button></div>`);
    let pos = null;
    getPos().then((p) => { pos = p; const g = $('#gps'); if (g) g.textContent = p ? `📍 Location found (±${Math.round(p.acc)} m)` : '⚠️ Location unavailable. Turn on GPS and allow location access.'; });
    try {
      camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 640, height: 480 }, audio: false });
      const v = $('#cam'); v.srcObject = camStream; $('#snap').disabled = false;
    } catch { $('#cam_err').textContent = 'Unable to start the camera. Allow camera access in your browser (HTTPS or localhost is required).'; return; }
    $('#snap').onclick = () => act(async () => {
      const v = $('#cam'), c = document.createElement('canvas'), w = 320, h = Math.round((v.videoHeight / v.videoWidth) * w) || 240;
      c.width = w; c.height = h; c.getContext('2d').drawImage(v, 0, 0, w, h);
      const selfie = c.toDataURL('image/jpeg', 0.7);
      $('#snap').disabled = true; $('#snap').textContent = 'Submitting…';
      try {
        const r = await api('POST', '/punch', { type, lat: pos ? pos.lat : null, lng: pos ? pos.lng : null, selfie });
        closeModal(); toast(`${type === 'in' ? 'Punch In' : 'Punch Out'} recorded at ${r.time.slice(0, 5)}`); go('home');
      } catch (e) { $('#snap').disabled = false; $('#snap').textContent = '📸 Try Again'; $('#cam_err').textContent = e.message; }
    });
  },

  day(date) {
    const d = S.cur.days.find((x) => x.date === date); if (!d) return;
    const uid = S.cur.user.id, mine = uid === S.user.id;
    modal(`<div class="row between"><h3>${dmyFull(date)} · ${WD[d.dow]}</h3>${d.status !== '-' ? pill(d.status) : ''}</div>
      <div class="list"><div class="row between"><span class="muted">In</span><b>${hm(d.in)}</b></div><div class="row between"><span class="muted">Out</span><b>${hm(d.out)}</b></div>
      <div class="row between"><span class="muted">Working hours</span><b>${fmtMin(d.wh)}</b></div>
      ${d.late ? `<div class="row between"><span class="muted">Late</span><b style="color:var(--amber)">${d.lateMin} min${d.lateNo ? ' (' + ord(d.lateNo) + ' this month)' : ''}</b></div>` : ''}
      ${d.note ? `<div class="muted small">${esc(d.note)}</div>` : ''}</div>
      ${d.breakMin ? `<div class="row between" style="margin-top:6px"><span class="muted">Total Break Time</span><b>${fmtMin(d.breakMin)}</b></div>` : ''}
      ${(d.sessions || []).length ? `<h3 style="margin-top:12px">Punch sessions</h3><div class="list">${d.sessions.map((x) => `<div class="row between"><span>${x.n}. <b>${hm(x.in)}</b> → <b>${x.out ? hm(x.out) : 'In Office'}</b></span><span class="row">${thumbs(x, uid, date)}</span></div>`).join('')}</div>` : ''}
      <div class="row" style="margin-top:14px"><button class="btn grow" onclick="closeModal()">Close</button>
      ${ADMIN() ? `<button class="btn amb grow" onclick="A.edit(${uid},'${date}')">Edit (HR)</button>` : ''}
      ${mine && date <= todayStr() ? `<button class="btn pri grow" onclick="S.corrDate='${date}';closeModal();go('corrections')">Correction request</button>` : ''}</div>`);
    document.querySelectorAll('#modal img.selfie-thumb').forEach(loadThumb);
  },
  async selfie(img) {
    const r = await fetch(`/api/selfie/${img.dataset.k}/${img.dataset.u}/${img.dataset.d}`, { headers: { Authorization: 'Bearer ' + S.token } });
    if (!r.ok) return toast('Selfie not found', true);
    const url = URL.createObjectURL(await r.blob());
    modal(`<img src="${url}" style="width:100%;border-radius:12px"><button class="btn full" style="margin-top:10px" onclick="closeModal()">Close</button>`);
  },
  async edit(uid, date) {
    try { S.cur = await api('GET', `/attendance?month=${date.slice(0, 7)}&user_id=${uid}`); } catch (e) { return toast(e.message, true); }
    const cur = S.cur.days.find((x) => x.date === date);
    modal(`<h3>Edit Attendance · ${dmyFull(date)}</h3><p class="muted small">All changes are recorded in the audit log.</p>
      <label>Status</label><select id="e_st"><option value="">Auto (based on punch records)</option>${['P', 'A', 'HD', 'WO', 'PL', 'CL'].map((x) => `<option value="${x}">${ST[x]} (${x})</option>`).join('')}</select>
      <label class="row" style="color:var(--text)"><input type="checkbox" id="e_wl"> Waive late mark (exclude from late count)</label>
      <div class="grid2"><div><label>In time</label><input type="time" id="e_in" value="${cur && cur.in ? cur.in.slice(0, 5) : ''}"></div><div><label>Out time</label><input type="time" id="e_out" value="${cur && cur.out ? cur.out.slice(0, 5) : ''}"></div></div>
      <label>Note / Reason</label><input id="e_note">
      <div class="row" style="margin-top:14px"><button class="btn grow" onclick="closeModal()">Cancel</button><button class="btn pri grow" onclick="A.saveEdit(${uid},'${date}')">Save</button></div>`);
  },
  saveEdit(uid, date) {
    act(async () => {
      const body = { user_id: uid, date, status: val('e_st'), waive_late: val('e_wl'), note: val('e_note') || undefined };
      const oi = S.cur && S.cur.user.id === uid ? S.cur.days.find((x) => x.date === date) : null;
      const i = val('e_in'), o = val('e_out');
      if (i && (!oi || i !== (oi.in || '').slice(0, 5))) body.in_time = i;
      if (o && (!oi || o !== (oi.out || '').slice(0, 5))) body.out_time = o;
      await api('POST', '/attendance/edit', body); closeModal(); toast('Changes saved'); V.logs();
    });
  },
  muster() { const m = $('#mm').value || thisMonth(); download('/muster?month=' + m, `Attendance_Muster_Roll_${m}.xlsx`); },

  leave() { act(async () => { await api('POST', '/leaves', { type: val('lv_type'), date: val('lv_date'), reason: val('lv_reason') }); toast('Request submitted'); V.leaves(); }); },
  cancelLeave(id) { act(async () => { await api('POST', `/leaves/${id}/cancel`); V.leaves(); }); },
  correction() { act(async () => { await api('POST', '/corrections', { date: val('co_date'), in_time: val('co_in'), out_time: val('co_out'), reason: val('co_reason') }); toast('Request submitted'); V.corrections(); }); },
  payReq() { act(async () => { const months = [...document.querySelectorAll('.psm:checked')].map((c) => c.value); const r = await api('POST', '/payslips/request', { months }); toast(`${plural(r.created, 'pay slip request')} submitted`); V.payroll(); }); },
  decide(kind, id, decision) {
    const note = decision === 'rejected' ? prompt('Reason for rejection (optional):') : '';
    if (note === null) return;
    act(async () => { await api('POST', `/${kind === 'leaves' ? 'leaves' : kind === 'corrections' ? 'corrections' : 'payslips'}/${id}/decide`, { decision, note }); toast(decision === 'approved' ? 'Request approved' : 'Request rejected'); V[S.tab](); });
  },

  wish(id, name) { const t = prompt(`Write your wish for ${name}:`, 'Happy Birthday! 🎂'); if (t) act(async () => { await api('POST', '/wishes', { to_id: id, text: t }); toast('Wish sent'); V.wall(); }); },
  post() { act(async () => { await api('POST', '/posts', { text: val('post_t') }); V.wall(); }); },
  delPost(id) { if (confirm('Delete this post?')) act(async () => { await api('DELETE', '/posts/' + id); V.wall(); }); },
  kyc() { act(async () => { await api('PUT', '/profile', { name: val('k_name'), phone: val('k_phone'), bank_name: val('k_bank'), account_no: val('k_acc'), ifsc: val('k_ifsc') }); closeModal(); toast('Changes saved'); shell(); }); },
  password() { act(async () => { await api('POST', '/password', { old_password: $('#pw_old').value, new_password: $('#pw_new').value }); toast('Password updated'); $('#pw_old').value = $('#pw_new').value = ''; }); },

  empForm(id) {
    const e = id ? S.team.find((x) => x.id === id) : {};
    const opt = (arr, cur, nm = 'name') => '<option value="">-</option>' + arr.map((x) => `<option value="${x.id}" ${x.id === cur ? 'selected' : ''}>${esc(x[nm])}</option>`).join('');
    modal(`<h3>${id ? 'Edit Member' : 'Add Member'}</h3>
      ${!id && S.user.role === 'owner' ? `<div class="authbox"><label class="row" style="margin:0;color:var(--text)"><input type="checkbox" id="f_auth" onchange="document.getElementById('f_rolebox').classList.toggle('hidden', !this.checked)"> <b>Authorize as HR / Manager</b></label>
        <div class="muted tiny">Grants access to team, leave, attendance, shifts and payroll. HR/Managers cannot create other HR/Managers.</div>
        <div id="f_rolebox" class="hidden"><label>Role</label><select id="f_role"><option value="hr">HR</option><option value="manager">Manager</option></select></div></div>` : ''}
      ${id && S.user.role === 'owner' ? `<label>Role (controls permissions)</label><select id="f_role">${['employee', 'hr', 'manager'].map((r) => `<option value="${r}" ${e.role === r ? 'selected' : ''}>${ROLE[r]}</option>`).join('')}</select>` : ''}
      <label>Full Name *</label><input id="f_name" value="${esc(e.name || '')}">
      ${id ? '' : `<label>Employee ID (blank = auto)</label><input id="f_eid"><label>Password (blank = auto)</label><input id="f_pw">`}
      <div class="grid2"><div><label>Phone</label><input id="f_phone" value="${esc(e.phone || '')}"></div><div><label>Email</label><input id="f_email" value="${esc(e.email || '')}"></div>
      <div><label>Designation</label><input id="f_des" value="${esc(e.designation || '')}"></div><div><label>Department</label><select id="f_dep">${opt(S.meta.departments, e.department_id)}</select></div>
      <div><label>Shift</label><select id="f_shift">${opt(S.meta.shifts, e.shift_id)}</select></div><div><label>Office (GPS)</label><select id="f_off">${opt(S.meta.offices, e.office_id)}</select></div>
      <div><label>Monthly salary (₹)</label><input id="f_sal" type="number" value="${e.base_salary || ''}"></div><div></div>
      <div><label>Date of birth</label><input id="f_dob" type="date" value="${esc(e.dob || '')}"></div><div><label>Date of joining</label><input id="f_doj" type="date" value="${esc(e.doj || todayStr())}"></div></div>
      ${id ? `<div class="grid2"><div><label>Bank</label><input id="f_bank" value="${esc(e.bank_name || '')}"></div><div><label>Account no.</label><input id="f_acc" value="${esc(e.account_no || '')}"></div><div><label>IFSC</label><input id="f_ifsc" value="${esc(e.ifsc || '')}"></div></div>
      <label class="row" style="color:var(--text)"><input type="checkbox" id="f_act" ${e.active ? 'checked' : ''}> Active</label>` : ''}
      <div class="err" id="f_err"></div>
      <div class="row" style="margin-top:14px"><button class="btn grow" onclick="closeModal()">Cancel</button><button class="btn pri grow" onclick="A.saveEmp(${id || 0})">Save</button></div>`);
  },
  async saveEmp(id) {
    const b = { name: val('f_name'), phone: val('f_phone'), email: val('f_email'), designation: val('f_des'), department_id: Number(val('f_dep')) || null, shift_id: Number(val('f_shift')) || null, office_id: Number(val('f_off')) || null, base_salary: val('f_sal'), dob: val('f_dob'), doj: val('f_doj') };
    try {
      if (id) { Object.assign(b, { bank_name: val('f_bank'), account_no: val('f_acc'), ifsc: val('f_ifsc'), active: val('f_act') }); if (document.getElementById('f_role')) b.role = val('f_role'); await api('PUT', '/employees/' + id, b); closeModal(); toast('Changes saved'); }
      else {
        b.role = val('f_auth') ? val('f_role') : 'employee'; b.emp_id = val('f_eid'); b.password = val('f_pw');
        const r = await api('POST', '/employees', b); closeModal();
        modal(`<h3>Account Created ✅</h3><div class="card" style="margin:10px 0"><div class="row between"><span class="muted">Employee ID</span><b>${esc(r.emp_id)}</b></div><div class="row between"><span class="muted">Password</span><b>${esc(r.password)}</b></div></div><p class="muted small">This password is shown only once. Share it with the employee, who can change it later from Profile.</p><button class="btn pri full" onclick="closeModal()">Done</button>`);
      }
      go(S.tab);
    } catch (e) { $('#f_err').textContent = e.message; }
  },
  resetPw(id) { if (!confirm('Generate a new password?')) return; act(async () => { const r = await api('POST', `/employees/${id}/reset-password`, {}); modal(`<h3>New Password</h3><div class="card" style="margin:10px 0;text-align:center;font-size:24px;font-weight:700">${esc(r.password)}</div><button class="btn pri full" onclick="closeModal()">Done</button>`); }); },

  saveSettings() { act(async () => { await api('PUT', '/settings', { company_name: val('s_co'), max_employees: val('s_max'), weekly_off: val('s_wo'), leave_per_month: val('s_lv'), late_count_for_halfday: val('s_late') }); toast('Changes saved'); V.settings(); }); },
  addDept() { act(async () => { await api('POST', '/departments', { name: val('dep_n') }); V.settings(); }); },
  del(kind, id) { if (confirm('Are you sure you want to delete this?')) act(async () => { await api('DELETE', `/${kind}/${id}`); go(S.tab); }); },
  shiftForm(id) {
    const x = id ? S.meta.shifts.find((s) => s.id === id) : { name: '', start: '09:30', end: '18:30', grace_in: 15, grace_out: 15, min_half: 270, min_full: 480 };
    modal(`<h3>${id ? 'Edit Shift' : 'New Shift'}</h3><label>Shift Name</label><input id="sh_n" value="${esc(x.name)}">
      <div class="grid2"><div><label>Start</label><input type="time" id="sh_s" value="${x.start}"></div><div><label>End</label><input type="time" id="sh_e" value="${x.end}"></div>
      <div><label>Late grace (min)</label><input type="number" id="sh_gi" value="${x.grace_in}"></div><div><label>Out grace (min)</label><input type="number" id="sh_go" value="${x.grace_out}"></div>
      <div><label>Min. minutes for half day</label><input type="number" id="sh_mh" value="${x.min_half}"></div><div><label>Min. minutes for full day</label><input type="number" id="sh_mf" value="${x.min_full}"></div></div>
      <p class="muted small">Below the half day minimum is marked Absent, at or above it Half Day, and at or above the full day minimum Present.</p>
      <div class="err" id="sh_err"></div><div class="row" style="margin-top:12px"><button class="btn grow" onclick="closeModal()">Cancel</button><button class="btn pri grow" onclick="A.saveShift(${id || 0})">Save</button></div>`);
  },
  async saveShift(id) { try { await api('POST', '/shifts', { id: id || undefined, name: val('sh_n'), start: val('sh_s'), end: val('sh_e'), grace_in: val('sh_gi'), grace_out: val('sh_go'), min_half: val('sh_mh'), min_full: val('sh_mf') }); closeModal(); V.shifts(); } catch (e) { $('#sh_err').textContent = e.message; } },
  officeForm(id) {
    const o = id ? S.meta.offices.find((x) => x.id === id) : { name: '', lat: '', lng: '', radius: 200 };
    modal(`<h3>${id ? 'Edit Office' : 'New Office'}</h3><label>Office Name</label><input id="of_n" value="${esc(o.name)}">
      <div class="grid2"><div><label>Latitude</label><input id="of_la" value="${o.lat}"></div><div><label>Longitude</label><input id="of_lo" value="${o.lng}"></div></div>
      <button class="btn sm" style="margin-top:8px" onclick="A.here()">📍 Use My Current Location</button>
      <label>Radius (metres)</label><input id="of_r" type="number" value="${o.radius}"><div class="err" id="of_err"></div>
      <div class="row" style="margin-top:12px"><button class="btn grow" onclick="closeModal()">Cancel</button><button class="btn pri grow" onclick="A.saveOffice(${id || 0})">Save</button></div>`);
  },
  async here() { const p = await getPos(); if (!p) return toast('Location unavailable', true); $('#of_la').value = p.lat.toFixed(6); $('#of_lo').value = p.lng.toFixed(6); },
  async saveOffice(id) { try { await api('POST', '/offices', { id: id || undefined, name: val('of_n'), lat: val('of_la'), lng: val('of_lo'), radius: val('of_r') }); closeModal(); V.offices(); } catch (e) { $('#of_err').textContent = e.message; } },
};
async function loadThumb(img) {
  try {
    const r = await fetch(`/api/selfie/${img.dataset.k}/${img.dataset.u}/${img.dataset.d}`, { headers: { Authorization: 'Bearer ' + S.token } });
    if (r.ok) img.src = URL.createObjectURL(await r.blob());
  } catch { /* ignore */ }
}
boot();
