/* Litpax Expo CRM — app.js */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = u => (/^https?:\/\//i.test(String(u || '')) ? String(u) : '');

const State = { token: null, user: null, boot: null, view: null };
const ROLE_LABEL = { Admin: 'Super Admin', Manager: 'Expo Manager', Sales: 'Sales Employee', Collector: 'Lead Collector', Desk: 'WhatsApp Desk' };
const isMgr = () => ['Admin', 'Manager'].includes(State.user?.role);
const isSales = () => ['Admin', 'Manager', 'Sales'].includes(State.user?.role);

const LS = {
  get(k, d = null) { try { const v = localStorage.getItem('ecc_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('ecc_' + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  del(k) { try { localStorage.removeItem('ecc_' + k); } catch (e) {} }
};

/* ---------- API ---------- */
const API = {
  async call(action, data = {}, { timeout = 45000 } = {}) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeout);
    try {
      const res = await fetch(CONFIG.API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, data, token: State.token }),
        signal: ctrl.signal
      });
      let json;
      try { json = await res.json(); }
      catch (e) { throw new Error('Server returned an invalid response. Check API_URL and that Web App access is "Anyone".'); }
      if (!json.ok) {
        if (json.error === 'SESSION_EXPIRED') Auth.logout('Session expired. Please log in again.');
        throw new Error(json.error || 'Request failed');
      }
      return json;
    } finally { clearTimeout(t); }
  }
};
function isNetErr(e) { return !!e && (e.name === 'AbortError' || e.name === 'TypeError'); }
async function run(fn, text = 'Please wait…') {
  UI.loading(true, text);
  try { return await fn(); }
  catch (e) { UI.toast(isNetErr(e) ? 'No connection — please try again' : e.message, 'error', 5000); return null; }
  finally { UI.loading(false); }
}

/* ---------- FORMAT HELPERS ---------- */
function normPhone(p) {
  const s = String(p || '').trim();
  if (!s) return '';
  const intl = s.startsWith('+') || s.startsWith('00');
  let d = s.replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (!intl || d.startsWith('91')) {
    if (d.length === 11 && d[0] === '0') d = d.slice(1);
    if (d.length === 10) d = '91' + d;
  }
  return d.length >= 10 && d.length <= 15 ? d : '';
}
function fmtPhone(d) {
  d = String(d || '');
  return /^91\d{10}$/.test(d) ? `+91 ${d.slice(2, 7)} ${d.slice(7)}` : (d ? '+' + d : '');
}
function fmtDur(s) {
  s = Math.round(Number(s) || 0);
  if (s < 60) return s + 's';
  const m = Math.floor(s / 60);
  return m < 60 ? `${m}m ${s % 60}s` : `${Math.floor(m / 60)}h ${m % 60}m`;
}
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function parseD(s) {
  if (!s) return null;
  if (s instanceof Date) return s;
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
  if (!m) { const d = new Date(s); return isNaN(d) ? null : d; }
  return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0));
}
const p2 = n => String(n).padStart(2, '0');
function fmtDate(s, withTime = true) {
  const d = parseD(s);
  if (!d) return '';
  const base = `${p2(d.getDate())} ${MON[d.getMonth()]} ${d.getFullYear()}`;
  if (!withTime || !/\d{2}:\d{2}/.test(String(s))) return base;
  const h = d.getHours();
  return `${base}, ${(h % 12) || 12}:${p2(d.getMinutes())} ${h < 12 ? 'AM' : 'PM'}`;
}
function relTime(s) {
  const d = parseD(s);
  if (!d) return '';
  const diff = (d - Date.now()) / 60000, a = Math.abs(diff);
  const t = a < 1 ? 'now' : a < 60 ? Math.round(a) + 'm' : a < 1440 ? Math.round(a / 60) + 'h' : Math.round(a / 1440) + 'd';
  return t === 'now' ? 'just now' : diff < 0 ? t + ' ago' : 'in ' + t;
}
const ymd = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const localDT = d => `${ymd(d)}T${p2(d.getHours())}:${p2(d.getMinutes())}`;
const dtMs = v => { const d = parseD(String(v || '').replace('T', ' ')); return d ? d.getTime() : 0; };
function money(n, dec = 0) {
  const c = State.boot?.settings?.CURRENCY || 'INR';
  try { return new Intl.NumberFormat('en-IN', { style: 'currency', currency: c, maximumFractionDigits: dec, minimumFractionDigits: dec }).format(Number(n) || 0); }
  catch (e) { return c + ' ' + (Number(n) || 0).toLocaleString('en-IN'); }
}
const num = v => { const n = Number(String(v ?? '').replace(/[, ]/g, '')); return isFinite(n) ? n : 0; };
const initials = n => String(n || '?').trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase();
function compressImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, CONFIG.IMAGE_MAX_PX / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', CONFIG.IMAGE_QUALITY));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read this photo')); };
    img.src = url;
  });
}
function statusKind(name) { return ((State.boot?.statuses || []).find(s => s.name === name) || {}).kind || 'open'; }
function prioPill(p) { return p ? `<span class="pill pr-${esc(String(p).toLowerCase())}">${esc(p)}</span>` : ''; }
function statusPill(s) { return s ? `<span class="pill st-${statusKind(s)}">${esc(s)}</span>` : ''; }
function opts(type) { return (State.boot?.options || {})[type] || []; }
function selectHtml(name, list, cur = '', { blank = 'Select…', req = false, attrs = '' } = {}) {
  const all = cur && !list.includes(cur) ? [cur, ...list] : list;
  return `<select name="${name}" ${req ? 'data-req="1"' : ''} ${attrs}>${blank !== null ? `<option value="">${esc(blank)}</option>` : ''}${all.map(v => `<option ${v === cur ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>`;
}
function userOptions(cur = '', { roles = ['Admin', 'Manager', 'Sales'], blank = 'Select employee…' } = {}) {
  return `<option value="">${esc(blank)}</option>` + (State.boot.users || []).filter(u => roles.includes(u.role))
    .map(u => `<option value="${esc(u.id)}" ${u.id === cur ? 'selected' : ''}>${esc(u.name)}</option>`).join('');
}
function expoOptions(cur = '', blank = 'All expos') {
  return `<option value="">${esc(blank)}</option>` + (State.boot.allExpos || State.boot.expos || [])
    .map(e => `<option value="${esc(e.id)}" ${e.id === cur ? 'selected' : ''}>${esc(e.name)}${e.active === false ? ' (closed)' : ''}</option>`).join('');
}
function fill(tpl, map) { return String(tpl || '').replace(/\{(\w+)\}/g, (m, k) => (k in map ? (map[k] || '') : m)); }
function waLink(phone, text) {
  const t = encodeURIComponent(text || '');
  return State.boot.settings.WA_MODE === 'app' || window.innerWidth < 820 ? `https://wa.me/${phone}?text=${t}` : `https://web.whatsapp.com/send?phone=${phone}&text=${t}`;
}
function csvDownload(name, headers, rows) {
  const q = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const csv = '﻿' + [headers, ...rows].map(r => r.map(q).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = name.replace(/[^\w\- .]/g, '_') + '.csv';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  add: '<path d="M12 5v14M5 12h14"/>',
  leads: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  followups: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M9 16l2 2 4-4"/>',
  deals: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M9 13h6M9 17h6"/>',
  expos: '<path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6"/>',
  reports: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>',
  desk: '<path d="M21 11.5a8.4 8.4 0 0 1-12.6 7.3L3 21l2.2-5.4A8.5 8.5 0 1 1 21 11.5z"/>',
  admin: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  more: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
  back: '<path d="M15 18l-6-6 6-6"/>'
};
const icon = (k, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[k] || ''}</svg>`;

/* ---------- UI ---------- */
const UI = {
  toast(msg, type = 'info', ms = 3200) {
    const el = document.createElement('div');
    el.className = 'toast ' + type;
    el.textContent = msg;
    $('#toasts').appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, ms);
  },
  loading(on, text = 'Please wait…') {
    $('#loaderText').textContent = text;
    $('#loader').classList.toggle('hidden', !on);
  },
  /* buttons: [{label, cls, onClick}] — onClick may return false (keep open) or a Promise resolving to false */
  modal({ title, html, buttons = [], wide = false, onOpen }) {
    $('#modalTitle').textContent = title;
    const old = $('#modalBody'), body = old.cloneNode(false);   // fresh node = no listeners left from the previous modal
    old.replaceWith(body);
    body.innerHTML = html;
    $('#modalBox').classList.toggle('wide', !!wide);
    const foot = $('#modalFoot');
    foot.innerHTML = '';
    const close = () => $('#modal').classList.add('hidden');
    buttons.forEach(b => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = b.cls || 'btn-ghost';
      btn.textContent = b.label;
      btn.onclick = async () => {
        if (!b.onClick) return close();
        btn.disabled = true;
        try { const r = await b.onClick(); if (r !== false) close(); }
        finally { btn.disabled = false; }
      };
      foot.appendChild(btn);
    });
    $('#modal').classList.remove('hidden');
    $('#modalBody').scrollTop = 0;
    if (onOpen) onOpen($('#modalBody'));
    const first = $('#modalBody input:not([type=hidden]):not([readonly]), #modalBody select, #modalBody textarea');
    if (first && window.innerWidth > 820) setTimeout(() => first.focus(), 50);
    return close;
  },
  confirm(title, html, okLabel = 'Confirm') {
    return new Promise(res => this.modal({
      title, html,
      buttons: [{ label: 'Cancel', onClick: () => { res(false); } }, { label: okLabel, cls: 'btn-primary', onClick: () => { res(true); } }]
    }));
  },
  prompt(title, label, { okLabel = 'Save', placeholder = '', required = true, area = true } = {}) {
    return new Promise(res => this.modal({
      title,
      html: `<div class="fld"><label>${esc(label)}</label>${area ? `<textarea id="pmVal" rows="3" placeholder="${esc(placeholder)}"></textarea>` : `<input id="pmVal" placeholder="${esc(placeholder)}">`}</div>`,
      buttons: [{ label: 'Cancel', onClick: () => res(null) }, {
        label: okLabel, cls: 'btn-primary', onClick: () => {
          const v = $('#pmVal').value.trim();
          if (required && !v) { UI.toast('This is required', 'error'); return false; }
          res(v);
        }
      }]
    }));
  },
  formData(form) {
    const o = {};
    $$('input[name], select[name], textarea[name]', form).forEach(el => {
      if (el.type === 'checkbox') o[el.name] = el.checked;
      else o[el.name] = el.value.trim();
    });
    return o;
  },
  missing(form) {
    const el = $$('[data-req]', form).find(x => !String(x.value || '').trim());
    if (!el) return '';
    el.focus();
    const lab = el.closest('.fld')?.querySelector('label')?.textContent || 'A required field';
    return lab.replace(/\s*\*$/, '') + ' is required';
  }
};
function bars(list, { max = 0, fmt = v => v, limit = 10, cls = '' } = {}) {
  list = (list || []).filter(x => x.v > 0).slice(0, limit);
  if (!list.length) return '<p class="muted small empty-mini">No data yet</p>';
  const m = max || Math.max(...list.map(x => x.v));
  return `<div class="bars ${cls}">${list.map(x => `<div class="bar-row"><span class="bar-k" title="${esc(x.k)}">${esc(x.k)}</span><span class="bar-t"><i style="width:${Math.max(2, x.v / m * 100)}%"></i></span><b>${esc(fmt(x.v))}</b></div>`).join('')}</div>`;
}
function columns(list) {
  if (!list || !list.length) return '';
  const m = Math.max(1, ...list.map(x => x.v));
  return `<div class="cols">${list.map(x => { const d = parseD(x.k); return `<div class="col" title="${esc(fmtDate(x.k, false))}: ${x.v}"><span class="col-v">${x.v || ''}</span><i style="height:${x.v / m * 100}%"></i><span class="col-k">${d ? d.getDate() : ''}</span></div>`; }).join('')}</div>`;
}
function emptyState(title, text, ic = '✓') { return `<div class="empty"><div class="empty-ic">${ic}</div><b>${esc(title)}</b><p>${esc(text)}</p></div>`; }

/* ---------- AUTH ---------- */
const Auth = {
  pin: '', busy: false, LEN: 4,
  initLogin() {
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back'];
    $('#keypad').innerHTML = keys.map(k => k === ''
      ? '<span class="key blank"></span>'
      : `<button type="button" data-k="${k}" class="key ${k === 'back' ? 'fn' : ''}" aria-label="${k === 'back' ? 'Delete' : k}">${k === 'back' ? '⌫' : k}</button>`).join('');
    $('#keypad').onclick = e => {
      const b = e.target.closest('.key[data-k]');
      if (!b) return;
      this.press(b.dataset.k);
    };
    document.addEventListener('keydown', e => {
      if ($('#view-login').classList.contains('hidden')) return;
      if (/^\d$/.test(e.key)) this.press(e.key);
      else if (e.key === 'Backspace') this.press('back');
    });
    this.renderDots();
  },
  press(k) {
    if (this.busy) return;
    $('#loginError').textContent = '';
    $('#pinDots').classList.remove('err');
    if (k === 'back') this.pin = this.pin.slice(0, -1);
    else if (this.pin.length < this.LEN) this.pin += k;
    this.renderDots();
    if (this.pin.length === this.LEN) setTimeout(() => this.submit(), 150);
  },
  renderDots() {
    $('#pinDots').innerHTML = Array.from({ length: this.LEN }, (_, i) => `<i style="--k:${i}" class="${i < this.pin.length ? 'on' : ''}"></i>`).join('');
  },
  async submit() {
    if (this.busy || this.pin.length !== this.LEN) return;
    this.busy = true;
    $('#keypad').classList.add('busy');
    $('#pinDots').classList.add('busy');
    try {
      const r = await API.call('login', { pin: this.pin });
      $('#pinDots').classList.remove('busy');
      $('#pinDots').classList.add('ok');
      State.token = r.token; State.user = r.user;
      LS.set('session', { token: r.token, user: r.user });
      await new Promise(res => setTimeout(res, 300));
      this.pin = ''; this.renderDots();
      $('#pinDots').classList.remove('ok');
      await App.start();
      Queue.flush();
    } catch (e) {
      $('#loginError').textContent = isNetErr(e) ? 'No internet connection' : e.message;
      $('#pinDots').classList.remove('busy', 'ok');
      $('#pinDots').classList.add('err', 'shake');
      setTimeout(() => { $('#pinDots').classList.remove('shake'); this.pin = ''; this.renderDots(); }, 450);
    } finally {
      this.busy = false;
      $('#keypad').classList.remove('busy');
    }
  },
  logout(msg) {
    LS.del('session');
    State.token = null; State.user = null;
    Sender.stop(); Notif.stop();
    $('#modal').classList.add('hidden');
    $('#app').classList.add('hidden');
    $('#view-login').classList.remove('hidden');
    $('#loginError').textContent = msg || '';
    history.replaceState(null, '', location.pathname);
  }
};

/* ---------- APP SHELL & ROUTER ---------- */
const App = {
  NAV: [
    ['home', 'Dashboard', 'home', ['Admin', 'Manager', 'Sales']],
    ['add', 'Add Lead', 'add', ['Admin', 'Manager', 'Sales', 'Collector']],
    ['leads', 'Leads', 'leads', ['Admin', 'Manager', 'Sales', 'Collector']],
    ['followups', 'Follow-ups', 'followups', ['Admin', 'Manager', 'Sales']],
    ['deals', 'Quotes & Orders', 'deals', ['Admin', 'Manager', 'Sales']],
    ['expos', 'Expos', 'expos', ['Admin', 'Manager']],
    ['reports', 'Reports', 'reports', ['Admin', 'Manager']],
    ['desk', 'WhatsApp Desk', 'desk', ['Admin', 'Manager', 'Desk', 'Sales', 'Collector']],
    ['admin', 'Administration', 'admin', ['Admin']]
  ],
  TITLES: { home: 'Dashboard', add: 'Add Lead', leads: 'Leads', lead: 'Lead', followups: 'Follow-ups', deals: 'Quotes & Orders', expos: 'Expos', reports: 'Reports', desk: 'WhatsApp Desk', admin: 'Administration' },
  allowed: [],
  async start() {
    UI.loading(true, 'Loading…');
    try {
      State.boot = await API.call('bootstrap');
      LS.set('boot', State.boot);
    } catch (e) {
      if (isNetErr(e) && LS.get('boot')) {
        State.boot = LS.get('boot');
        UI.toast('Offline — using saved setup', 'warn');
      } else { UI.loading(false); throw e; }
    }
    UI.loading(false);
    $('#view-login').classList.add('hidden');
    $('#app').classList.remove('hidden');
    const u = State.user, role = u.role;
    $('#sbName').textContent = u.name;
    $('#sbRole').textContent = ROLE_LABEL[role] || role;
    $('#sbAvatar').textContent = initials(u.name);
    const nav = this.NAV.filter(n => n[3].includes(role));
    this.allowed = nav.map(n => n[0]).concat(nav.some(n => n[0] === 'leads') ? ['lead'] : []);
    $('#sbNav').innerHTML = nav.filter(n => n[0] !== 'add').map(([k, l, ic]) => `<a href="#/${k}" data-v="${k}">${icon(ic)}<span>${l}</span></a>`).join('');
    $('#sbAdd').classList.toggle('hidden', !this.allowed.includes('add'));
    $('#sbAdd').onclick = () => this.go('add');
    // bottom nav: up to 4 + centre add + more
    const bn = nav.filter(n => n[0] !== 'add');
    const main = bn.slice(0, 4), more = bn.slice(4);
    const hasAdd = this.allowed.includes('add');
    const items = main.map(([k, l, ic]) => `<a href="#/${k}" data-v="${k}">${icon(ic)}<span>${l.replace('Quotes & Orders', 'Deals').replace('Administration', 'Admin').replace('WhatsApp Desk', 'Desk')}</span></a>`);
    if (hasAdd) items.splice(Math.min(2, items.length), 0, `<a href="#/add" data-v="add" class="bn-add" aria-label="Add Lead">${icon('add')}</a>`);
        items.push(`<button type="button" id="bnMore">${icon('more')}<span>More</span></button>`);
    $('#bottomNav').innerHTML = items.join('');
    $('#bottomNav').classList.toggle('hidden', items.length < 2);
    const bm = $('#bnMore');
    if (bm) bm.onclick = () => {
            const close = UI.modal({ title: 'More', html: `<div class="more-user"><span class="avatar">${esc(initials(u.name))}</span><div><b>${esc(u.name)}</b><small>${esc(ROLE_LABEL[role] || role)}</small></div></div>
        <div class="more-list">${more.map(([k, l, ic]) => `<a href="#/${k}" data-v="${k}">${icon(ic)}<span>${l}</span></a>`).join('')}<button type="button" class="logout-row" id="mLogout">Log out</button></div>` });
      $('#modalBody').onclick = e => { if (e.target.closest('a')) close(); if (e.target.closest('#mLogout')) { close(); Auth.logout(); } };
    };
    if (this.allowed.includes('add')) Capture.init();
    Notif.start();
    const want = (location.hash || '').replace(/^#\/?/, '');
    const last = LS.get('view_' + u.id);
    const home = role === 'Collector' ? 'add' : role === 'Desk' ? 'desk' : 'home';
    if (want && this.allowed.includes(want.split('/')[0])) this.route();
    else this.go(this.allowed.includes(last) ? last : home, true);
  },
  go(path, replace = false) {
    const h = '#/' + path;
    if (location.hash === h) return this.route();
    if (replace) { history.replaceState(null, '', h); this.route(); }
    else location.hash = h;
  },
  route() {
    if (!State.user) return;
    const [v, ...rest] = (location.hash || '').replace(/^#\/?/, '').split('/');
    const arg = decodeURIComponent(rest.join('/'));
    if (!this.allowed.includes(v)) return this.go(this.allowed[0], true);
    State.view = v;
    if (v !== 'lead') LS.set('view_' + State.user.id, v);
    $$('#main > .view').forEach(s => s.classList.toggle('hidden', s.id !== 'view-' + v));
    $$('#sbNav a, #bottomNav a').forEach(a => a.classList.toggle('active', a.dataset.v === v || (v === 'lead' && a.dataset.v === 'leads')));
    $('#tbTitle').textContent = this.TITLES[v] || '';
    document.title = (this.TITLES[v] || 'Expo CRM') + ' · Litpax Expo CRM';
    if (v === 'desk') Sender.start(); else Sender.stop();
    window.scrollTo(0, 0);
    ({ home: () => Home.show(), add: () => Capture.show(), leads: () => Leads.show(), lead: () => Lead.open(arg), followups: () => FU.show(),
       deals: () => Deals.show(), expos: () => Expos.show(arg), reports: () => Reports.show(), admin: () => Admin.show() }[v] || (() => {}))();
  },
  async refreshBoot() {
    try { State.boot = await API.call('bootstrap'); LS.set('boot', State.boot); } catch (e) {}
  }
};

/* ---------- NOTIFICATIONS ---------- */
const Notif = {
  timer: null,
  start() {
    this.stop();
    this.ping();
    this.timer = setInterval(() => this.ping(), 60000);
  },
  stop() { clearInterval(this.timer); },
  async ping() {
    if (!State.token || document.hidden) return;
    try {
      const r = await API.call('ping', {}, { timeout: 20000 });
      const n = r.unread || 0;
      $('#bellCount').textContent = n > 99 ? '99+' : n;
      $('#bellCount').classList.toggle('hidden', !n);
      const fuLink = $$('[data-v="followups"]');
      fuLink.forEach(a => { let b = a.querySelector('.nav-badge'); const c = (r.overdue || 0) + (r.due || 0); if (!b && c) { b = document.createElement('i'); b.className = 'nav-badge'; a.appendChild(b); } if (b) { b.textContent = c; b.classList.toggle('hidden', !c); b.classList.toggle('bad', !!r.overdue); } });
    } catch (e) {}
  },
  async open() {
    $('#notifDrawer').classList.remove('hidden');
    $('#notifList').innerHTML = '<div class="spin center-spin"></div>';
    try {
      const r = await API.call('notifications');
      $('#notifList').innerHTML = r.list.length ? r.list.map(n => `<button class="notif ${n.read ? '' : 'unread'}" data-lead="${esc(n.leadId)}">
          <span class="n-type">${esc(n.type)}</span><span class="n-msg">${esc(n.msg)}</span><small>${esc(relTime(n.at))}</small></button>`).join('')
        : emptyState('No notifications', 'Assignments, alerts and reminders will show here.', '🔔');
    } catch (e) { $('#notifList').innerHTML = `<p class="muted pad">${esc(e.message)}</p>`; }
  },
  close() { $('#notifDrawer').classList.add('hidden'); },
  async readAll() {
    try { await API.call('readNotifs', {}); $$('#notifList .unread').forEach(x => x.classList.remove('unread')); this.ping(); } catch (e) { UI.toast(e.message, 'error'); }
  },
  bind() {
    $('#btnBell').onclick = () => this.open();
    $('#notifClose').onclick = () => this.close();
    $('#notifReadAll').onclick = () => this.readAll();
    $('#notifDrawer').onclick = e => {
      if (e.target.id === 'notifDrawer') return this.close();
      const b = e.target.closest('.notif');
      if (!b) return;
      if (b.dataset.lead && App.allowed.includes('lead')) { this.close(); App.go('lead/' + encodeURIComponent(b.dataset.lead)); }
    };
  }
};

/* ---------- OFFLINE QUEUE ---------- */
const Queue = {
  busy: false,
  all() { return LS.get('queue', []); },
  add(p) {
    const a = this.all(); a.push(p);
    if (!LS.set('queue', a)) { UI.toast('Phone storage full — could not save offline', 'error', 6000); return false; }
    this.badge(); return true;
  },
  remove(ref) { LS.set('queue', this.all().filter(x => x.clientRef !== ref)); this.badge(); },
  badge() {
    const a = this.all(), failed = a.filter(x => x._error).length, b = $('#queueBadge');
    b.classList.toggle('hidden', !a.length);
    b.classList.toggle('bad', !!failed);
    b.textContent = this.busy ? `Syncing ${a.length}…` : failed ? `${a.length} not synced · ${failed} failed` : `${a.length} offline · waiting`;
  },
  async flush() {
    if (this.busy || !navigator.onLine || !State.token) return;
    const items = this.all().filter(x => !x._error);
    if (!items.length) return;
    this.busy = true; this.badge();
    let done = 0;
    try {
      for (const p of items) {
        try {
          await API.call('saveLead', Object.assign({}, p, { force: true }), { timeout: 60000 });
          this.remove(p.clientRef); done++;
        } catch (e) {
          if (isNetErr(e)) break;
          const all = this.all(), it = all.find(x => x.clientRef === p.clientRef);
          if (it) { it._error = e.message; LS.set('queue', all); }
        }
      }
    } finally {
      this.busy = false; this.badge();
      if (done) UI.toast(`${done} offline lead(s) synced ✓`, 'success');
    }
  },
  showList() {
    const a = this.all();
    if (!a.length) return;
    const close = UI.modal({
      title: 'Leads saved on this phone',
      html: `<p class="muted small">These leads were saved without network. They sync automatically; failed ones need a fix.</p>` +
        a.map(p => `<div class="q-item"><div><b>${esc(p.fields.Name || '(no name)')}</b> <small>${esc(p.fields.Mobile)}</small>${p._error ? `<div class="q-err">Sync failed: ${esc(p._error)}</div>` : '<div class="muted small">Waiting for network</div>'}</div><button class="btn-ghost sm" data-ref="${esc(p.clientRef)}">Edit</button></div>`).join(''),
      buttons: [{ label: 'Close' }, { label: 'Retry Sync', cls: 'btn-primary', onClick: () => { this.all().forEach(x => delete x._error); LS.set('queue', this.all().map(x => { delete x._error; return x; })); this.flush(); } }]
    });
    $('#modalBody').onclick = e => {
      const b = e.target.closest('[data-ref]');
      if (!b) return;
      const p = this.all().find(x => x.clientRef === b.dataset.ref);
      if (!p) return;
      this.remove(p.clientRef);
      close();
      App.go('add');
      setTimeout(() => Capture.loadQueued(p), 50);
    };
  }
};

/* ---------- ALERTS (desk) ---------- */
const Alerts = {
  ctx: null,
  enable() {
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); this.beep(); } catch (e) {}
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
  },
  beep() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [880, 1320].forEach((freq, i) => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain(), t = now + i * 0.18;
      o.type = 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.3, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.connect(g).connect(this.ctx.destination);
      o.start(t); o.stop(t + 0.4);
    });
  },
  notify(title, body) {
    if (!('Notification' in window) || Notification.permission !== 'granted' || !document.hidden) return;
    try {
      const n = new Notification(title, { body, icon: CONFIG.LOGO_URL || undefined, tag: 'ecc-new' });
      n.onclick = () => { window.focus(); n.close(); };
    } catch (e) {}
  }
};

/* ---------- SNAP & GO QUEUE (uploads card photos in the background) ---------- */
const SnapQ = {
  busy: false,
  all() { return LS.get('snapq', []); },
  recent() { return LS.get('snapRecent', []); },
  add(p) {
    const a = this.all(); a.push(p);
    if (!LS.set('snapq', a)) { UI.toast('Phone storage full — wait for uploads to finish, then snap again', 'error', 6000); return false; }
    this.render(); return true;
  },
  remove(ref) { LS.set('snapq', this.all().filter(x => x.clientRef !== ref)); },
  pushRecent(x) { const r = [x].concat(this.recent().filter(y => y.clientRef !== x.clientRef)).slice(0, 8); LS.set('snapRecent', r); },
  async flush() {
    if (this.busy || !navigator.onLine || !State.token) return;
    const items = this.all().filter(x => !x._error);
    if (!items.length) return;
    this.busy = true; this.render();
    let netDown = false;
    try {
      for (const p of items) {
        this.render(p.clientRef);
        try {
          const r = await API.call('snapLead', p, { timeout: 120000 });
          const cur = (LS.get('snapq', []).find(x => x.clientRef === p.clientRef) || p);
          this.remove(p.clientRef);
          this.pushRecent({ clientRef: p.clientRef, thumb: cur.thumb || p.thumb, leadId: r.leadId, name: r.name || '', mobile: r.mobile || '', scan: r.scan || '', at: Date.now() });
        } catch (e) {
          if (isNetErr(e)) { netDown = true; break; }
          const all = this.all(), it = all.find(x => x.clientRef === p.clientRef);
          if (it) { it._error = e.message; LS.set('snapq', all); }
        }
        this.render();
      }
    } finally {
      this.busy = false; this.render();
      if (!netDown && this.all().some(x => !x._error)) setTimeout(() => this.flush(), 300);   // cards snapped while uploading
    }
  },
  render(uploading) {
    const box = $('#snapQ'); if (!box) return;
    const q = this.all(), rec = this.recent();
    const st = s => /done/i.test(s) ? '<span class="sq-st ok">Saved ✓</span>' : /check/i.test(s) ? '<span class="sq-st warn">Desk will check</span>' : '<span class="sq-st run">AI reading…</span>';
    const qi = q.map(p => `<div class="sq-item"><img src="${esc(p.thumb || '')}" alt=""><div class="sq-t"><b>Card ${new Date(p.capturedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</b><small>${p._error ? esc(p._error) : (p.clientRef === uploading ? 'Uploading + reading…' : navigator.onLine ? 'Waiting to upload' : 'Offline — saved on phone')}</small></div>${p._error ? `<button class="btn-link" data-retry="${esc(p.clientRef)}">Retry</button>` : `<span class="sq-st${p.clientRef === uploading ? ' run' : ''}">${p.clientRef === uploading ? 'Uploading' : 'Queued'}</span>`}</div>`).join('');
    const ri = rec.slice(0, 5).map(x => `<div class="sq-item"><img src="${esc(x.thumb || '')}" alt=""><div class="sq-t"><b>${esc(x.name || 'Card')}</b><small>${esc(x.leadId)}${x.mobile ? ' · +' + esc(x.mobile) : ''}</small></div>${st(x.scan)}</div>`).join('');
    box.innerHTML = (q.length ? `<div class="sq-head"><span>${q.length} card(s) not uploaded yet</span></div>` + qi : '') + (rec.length ? `<div class="sq-head"><span>Recent</span></div>` + ri : '');
    box.onclick = e => { const b = e.target.closest('[data-retry]'); if (!b) return; LS.set('snapq', this.all().map(x => { if (x.clientRef === b.dataset.retry) delete x._error; return x; })); this.flush(); };
  }
};
function thumbOf(dataUrl) {
  return new Promise(res => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = 88; c.height = Math.round(88 * i.height / i.width); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', .6)); }; i.onerror = () => res(''); i.src = dataUrl; });
}

/* ---------- ADD LEAD (Snap & Go + Quick + Scan) ---------- */
const Capture = {
  imgs: { front: null, back: null }, snap: { front: null, back: null }, bound: false, scanId: 0,
  sel: { qType: '', qInterest: [], qTemp: '', leadType: '', interest: [], temp: '', source: '' },
  init() {
    const expos = State.boot.expos || [];
    $('#capExpo').innerHTML = expos.map(e => `<option value="${esc(e.id)}">${esc(e.name)}${e.city ? ' — ' + esc(e.city) : ''}</option>`).join('') +
      '<option value="">Not from an expo (direct enquiry)</option>';
    const saved = LS.get('expo');
    $('#capExpo').value = saved !== null && [...$('#capExpo').options].some(o => o.value === saved) ? saved : (expos[0] ? expos[0].id : '');
    const srcs = opts('Source').filter(s => !/expo|visiting card|qr self/i.test(s));
    this.chips('#chipSource', srcs, 'source', false);
    this.chips('#qType', opts('LeadType'), 'qType', false);
    this.chips('#qInterest', opts('Interest'), 'qInterest', true);
    this.chips('#qTemp', opts('Temperature'), 'qTemp', false);
    this.chips('#chipLeadType', opts('LeadType'), 'leadType', false);
    this.chips('#chipInterest', opts('Interest'), 'interest', true);
    this.chips('#chipTemp', opts('Temperature'), 'temp', false);
    this.paintChips();
    this.syncSource();
    const temps = opts('Temperature').length ? opts('Temperature') : ['Hot', 'Warm', 'Cold'];
    $('#snapBtns').innerHTML = temps.map(t => `<button type="button" data-t="${esc(t)}" data-p="${esc(String(t).toLowerCase())}">${/hot/i.test(t) ? '🔥 ' : ''}${esc(t)}</button>`).join('');
    $('#snapAuto').checked = LS.get('snapAuto', true);
    this.snapCount(); SnapQ.render();
    this.setMode(LS.get('capMode', 'snap'));
    if (this.bound) return;
    this.bound = true;
    $('#inSnap').onchange = e => this.snapPick(e, 'front');
    $('#inSnapBack').onchange = e => this.snapPick(e, 'back');
    $('#snapRetake').onclick = () => { this.snapReset(); $('#inSnap').click(); };
    $('#snapBtns').onclick = e => { const b = e.target.closest('[data-t]'); if (b) this.snapSave(b.dataset.t); };
    $('#snapPlain').onclick = () => this.snapSave('');
    $('#snapAuto').onchange = e => LS.set('snapAuto', e.target.checked);
    $('#capMode').onclick = e => { const b = e.target.closest('[data-m]'); if (b) this.setMode(b.dataset.m); };
    $('#quickForm').onsubmit = e => { e.preventDefault(); this.save(false, this.quickPayload()); };
    $('#quickReset').onclick = () => this.resetQuick();
    $('#capExpo').onchange = e => { LS.set('expo', e.target.value); this.syncSource(); };
    $('#inFront').onchange = e => this.pick(e, 'front');
    $('#inBack').onchange = e => this.pick(e, 'back');
    $('#btnScan').onclick = () => this.scan();
    $('#btnManual').onclick = () => this.showForm(false);
    $('#btnReset').onclick = () => this.reset();
    $('#capForm').onsubmit = e => { e.preventDefault(); this.save(false, this.payload()); };
  },
  show() { if (!$('#quickForm').classList.contains('hidden')) setTimeout(() => window.innerWidth > 820 && $('#quickForm').elements.Name.focus(), 60); },
  syncSource() { $('#srcBar').classList.toggle('hidden', !!$('#capExpo').value); },
  chips(sel, values, key, multi) {
    const box = $(sel);
    box.innerHTML = values.map(v => `<button type="button" class="chip" data-v="${esc(v)}">${esc(v)}</button>`).join('');
    box.onclick = e => {
      const c = e.target.closest('.chip');
      if (!c) return;
      const v = c.dataset.v;
      if (multi) { const a = this.sel[key]; const i = a.indexOf(v); i > -1 ? a.splice(i, 1) : a.push(v); }
      else this.sel[key] = this.sel[key] === v ? '' : v;
      this.paintChips();
    };
  },
  paintChips() {
    [['#qType', 'qType'], ['#qInterest', 'qInterest'], ['#qTemp', 'qTemp'], ['#chipLeadType', 'leadType'], ['#chipInterest', 'interest'], ['#chipTemp', 'temp'], ['#chipSource', 'source']].forEach(([s, k]) =>
      $$('.chip', $(s)).forEach(c => {
        const v = this.sel[k];
        c.classList.toggle('on', Array.isArray(v) ? v.includes(c.dataset.v) : v === c.dataset.v);
        if (k === 'qTemp' || k === 'temp') c.dataset.p = c.dataset.v.toLowerCase();
      }));
  },
  setShot(side, src) {
    const box = $(side === 'front' ? '#shotFront' : '#shotBack');
    const img = box.querySelector('img');
    if (src) { img.src = src; box.classList.add('has'); }
    else { img.removeAttribute('src'); box.classList.remove('has'); }
  },
  async pick(e, side) {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    UI.loading(true, 'Preparing photo…');
    try {
      this.imgs[side] = await compressImage(f);
      this.setShot(side, this.imgs[side]);
      $('#btnScan').disabled = !this.imgs.front;
    } catch (err) { UI.toast(err.message, 'error'); }
    finally { UI.loading(false); }
  },
  async scan() {
    if (!this.imgs.front) return;
    if (!navigator.onLine) { UI.toast('Offline — please enter details manually', 'warn'); return this.showForm(false); }
    const id = ++this.scanId;
    UI.loading(true, 'Reading card with AI…');
    const slow = setTimeout(() => {
      if (id !== this.scanId) return;
      UI.loading(false);
      this.showForm(false);
      UI.toast('AI is taking longer — start typing, empty fields will fill in when ready', 'warn', 5000);
    }, 15000);
    try {
      const r = await API.call('scan', { front: this.imgs.front, back: this.imgs.back }, { timeout: 120000 });
      if (id !== this.scanId) return;
      this.fill(r.fields, true);
      this.showForm(true);
      $$('#capForm .fld').forEach(f => f.classList.remove('low'));
      (r.lowConfidence || []).forEach(k => { const el = $('#capForm').elements[k]; if (el && !el.value) el.closest('.fld').classList.add('low'); });
      if (r.duplicate) UI.toast(`Already in CRM: ${r.duplicate.name} (${r.duplicate.leadId}) — ${r.duplicate.expo || 'no expo'}`, 'warn', 6000);
    } catch (e) {
      if (id !== this.scanId) return;
      UI.toast(isNetErr(e) ? 'AI did not respond — please enter details manually' : e.message, 'error', 4500);
      this.showForm(false);
    } finally { clearTimeout(slow); if (id === this.scanId) UI.loading(false); }
  },
  fill(f, onlyEmpty = false) {
    const fe = $('#capForm').elements;
    Object.keys(f || {}).forEach(k => { if (fe[k] && (!onlyEmpty || !fe[k].value.trim())) fe[k].value = f[k] || ''; });
  },
  showForm(ai) {
    $('#capForm').classList.remove('hidden');
    $('#aiTag').classList.toggle('hidden', !ai);
    setTimeout(() => $('#capForm').scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  },
  reset() {
    this.scanId++;
    $('#capForm').reset();
    $('#capForm').classList.add('hidden');
    $$('#capForm .fld').forEach(f => f.classList.remove('low'));
    this.imgs = { front: null, back: null };
    this.setShot('front', null); this.setShot('back', null);
    Object.assign(this.sel, { leadType: '', interest: [], temp: '' });
    this.paintChips();
    $('#btnScan').disabled = true;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  },
  resetQuick() {
    $('#quickForm').reset();
    Object.assign(this.sel, { qType: '', qInterest: [], qTemp: '' });
    this.paintChips();
    if (window.innerWidth > 820) $('#quickForm').elements.Name.focus();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  },
  /* ---- Snap & Go ---- */
  async snapPick(e, side) {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      this.snap[side] = await compressImage(f);
      if (side === 'front') {
        const box = $('#snapShot'); box.querySelector('img').src = this.snap.front; box.classList.add('has');
        $('#snapAfter').classList.remove('hidden');
      } else { $('#snapBackLbl').textContent = '✓ Back side added'; $('#snapBackLbl').parentElement.classList.add('ok'); }
    } catch (err) { UI.toast(err.message, 'error'); }
  },
  snapReset() {
    this.snap = { front: null, back: null };
    const box = $('#snapShot'); box.querySelector('img').removeAttribute('src'); box.classList.remove('has');
    $('#snapAfter').classList.add('hidden');
    $('#snapBackLbl').textContent = '+ Add back side'; $('#snapBackLbl').parentElement.classList.remove('ok');
  },
  snapCount(add) {
    const today = ymd(new Date()); let c = LS.get('snapCount', { d: today, n: 0 });
    if (c.d !== today) c = { d: today, n: 0 };
    if (add) { c.n++; LS.set('snapCount', c); }
    $('#snapCount').textContent = c.n + ' today';
  },
  snapSave(temp) {     // kept synchronous so the same tap can open the camera for the next card
    if (!this.snap.front) return;
    const expoId = $('#capExpo').value;
    if (!expoId && !this.sel.source) return UI.toast('Select the lead source (or choose an expo)', 'error');
    const p = Object.assign(this.base(), { source: expoId ? 'Visiting Card' : this.sel.source, front: this.snap.front, back: this.snap.back, temperature: temp, thumb: '' });
    if (!SnapQ.add(p)) return;
    this.snapCount(true);
    this.snapReset();
    if (navigator.vibrate) navigator.vibrate(40);
    UI.toast('Card saved ✓ — next visitor', 'success', 1500);
    if ($('#snapAuto').checked) $('#inSnap').click();
    thumbOf(p.front).then(t => {
      const a = SnapQ.all(), it = a.find(x => x.clientRef === p.clientRef);
      if (it) { it.thumb = t; LS.set('snapq', a); }
      p.thumb = t; SnapQ.render(); SnapQ.flush();
    });
  },
  setMode(m) {
    m = ['snap', 'scan', 'quick'].includes(m) ? m : 'snap';
    LS.set('capMode', m);
    $$('#capMode button').forEach(b => b.classList.toggle('on', b.dataset.m === m));
    $('#quickForm').classList.toggle('hidden', m !== 'quick');
    $('#scanCard').classList.toggle('hidden', m !== 'scan');
    $('#snapCard').classList.toggle('hidden', m !== 'snap');
    if (m === 'quick') $('#capForm').classList.add('hidden');
  },
  base() {
    const expoId = $('#capExpo').value;
    return { expoId, source: expoId ? '' : this.sel.source, clientRef: 'C' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), capturedAt: Date.now() };
  },
  quickPayload() {
    const fe = $('#quickForm').elements;
    return Object.assign(this.base(), {
      quick: true,
      fields: { Name: fe.Name.value.trim(), Mobile: fe.Mobile.value.trim(), Company: fe.Company.value.trim(), City: fe.City.value.trim() },
      leadType: this.sel.qType, interest: [...this.sel.qInterest], temperature: this.sel.qTemp, note: fe.Note.value.trim(), front: null, back: null
    });
  },
  payload() {
    const fe = $('#capForm').elements, fields = {};
    ['Name', 'Mobile', 'Company', 'Designation', 'AltPhone', 'Email', 'Website', 'City', 'State', 'PinCode', 'Address'].forEach(k => fields[k] = fe[k].value.trim());
    return Object.assign(this.base(), {
      fields, leadType: this.sel.leadType, interest: [...this.sel.interest], temperature: this.sel.temp,
      note: fe.Note.value.trim(), front: this.imgs.front, back: this.imgs.back
    });
  },
  validate(p) {
    if (!p.expoId && !p.source) return 'Select the lead source (or choose an expo)';
    if (!p.fields.Name) return 'Visitor name is required';
    if (!normPhone(p.fields.Mobile)) return 'Enter a valid mobile number';
    if (!p.leadType) return 'Select the customer type';
    if (p.fields.Email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(p.fields.Email)) return 'Email looks invalid';
    return '';
  },
  async save(force = false, p, dupReason = '') {
    const err = this.validate(p);
    if (err) return UI.toast(err, 'error');
    const btn = p.quick ? $('#quickSave') : $('#btnSave');
    btn.disabled = true;
    UI.loading(true, 'Saving…');
    try {
      const r = await API.call('saveLead', Object.assign({}, p, { force, dupReason }), { timeout: 60000 });
      if (r.duplicate) {
        UI.loading(false);
        const d = r.duplicate;
        UI.modal({
          title: 'Possible duplicate',
          html: `<div class="dup-box"><b>${esc(d.name)}</b>${d.company ? ' · ' + esc(d.company) : ''}<br><small>${esc(d.leadId)} · ${esc(d.expo || 'No expo')} · ${esc(d.when)}<br>Captured by ${esc(d.capturedBy)}${d.owner ? ' · Owner ' + esc(d.owner) : ''}${d.status ? ' · ' + esc(d.status) : ''}</small></div>
                 <p>The same mobile or email is already in the CRM. Open the existing lead, or save a new one with a reason.</p>
                 <div class="fld mt"><label>Reason for saving again</label><input id="dupReason" placeholder="e.g. different company, colleague of the visitor"></div>`,
          buttons: [
            { label: 'Cancel' },
            ...(App.allowed.includes('lead') ? [{ label: 'Open Existing', onClick: () => { App.go('lead/' + encodeURIComponent(d.leadId)); } }] : []),
            { label: 'Save Anyway', cls: 'btn-primary', onClick: () => {
              const reason = $('#dupReason').value.trim();
              if (!reason) { UI.toast('Enter the reason', 'error'); return false; }
              setTimeout(() => this.save(true, p, reason), 0);
            } }
          ]
        });
        return;
      }
      p.quick ? this.resetQuick() : this.reset();
      this.saved(r.leadId, p.fields.Name, r.existed);
    } catch (e) {
      if (isNetErr(e)) {
        if (Queue.add(p)) { UI.toast('No network — lead saved on this phone, it will sync automatically', 'warn', 5000); p.quick ? this.resetQuick() : this.reset(); }
      } else UI.toast(e.message, 'error', 4500);
    } finally {
      UI.loading(false);
      btn.disabled = false;
    }
  },
  saved(id, name, existed) {
    const canLead = App.allowed.includes('lead');
    const go = (extra) => { Lead.next = extra; App.go('lead/' + encodeURIComponent(id)); };
    UI.modal({
      title: existed ? 'Already saved' : 'Lead saved',
      html: `<div class="saved"><div class="saved-ic">✓</div><b>${esc(name)}</b><p>${esc(id)}${existed ? ' (this lead was already synced)' : ' · sent to the WhatsApp desk'}</p></div>`,
      buttons: [
        ...(canLead ? [{ label: 'View Lead', onClick: () => go('') }, { label: 'Add Details', onClick: () => go('edit') }] : []),
        ...(canLead && isSales() ? [{ label: 'Add Follow-up', onClick: () => go('followup') }] : []),
        { label: 'Next Lead', cls: 'btn-primary', onClick: () => { this.show(); } }
      ]
    });
  },
  loadQueued(p) {
    if (p.expoId !== undefined) $('#capExpo').value = p.expoId;
    this.syncSource();
    this.sel.source = p.source || '';
    if (p.quick) {
      this.setMode('quick');
      const fe = $('#quickForm').elements;
      ['Name', 'Mobile', 'Company', 'City'].forEach(k => fe[k].value = p.fields[k] || '');
      fe.Note.value = p.note || '';
      Object.assign(this.sel, { qType: p.leadType || '', qInterest: [...(p.interest || [])], qTemp: p.temperature || '' });
    } else {
      this.setMode('scan');
      this.reset();
      this.imgs = { front: p.front || null, back: p.back || null };
      this.setShot('front', this.imgs.front); this.setShot('back', this.imgs.back);
      $('#btnScan').disabled = !this.imgs.front;
      this.fill(p.fields);
      $('#capForm').elements.Note.value = p.note || '';
      Object.assign(this.sel, { leadType: p.leadType || '', interest: [...(p.interest || [])], temp: p.temperature || '' });
      this.showForm(false);
    }
    this.paintChips();
    if (p._error) UI.toast('Sync failed: ' + p._error, 'error', 6000);
  }
};

/* ---------- WHATSAPP DESK ---------- */
function buildMessage(lead, lang) {
  const T = State.boot.templates || [];
  const tpl = T.find(t => t.LeadType === lead.leadType && t.Language === lang)
           || T.find(t => t.LeadType === 'Default' && t.Language === lang)
           || T.find(t => t.LeadType === 'Default') || { Message: '' };
  const s = State.boot.settings;
  const link = s.WELCOME_URL ? s.WELCOME_URL + (s.WELCOME_URL.includes('?') ? '&' : '?') + 'id=' + lead.id : '';
  const map = {
    Name: lead.name, FirstName: (lead.name || '').split(' ')[0], Company: lead.company || 'your company',
    Expo: lead.expo || 'our meeting', City: lead.city || 'your city', Link: link, Website: s.WEBSITE, Catalogue: s.CATALOGUE_URL,
    Phone: s.TOLL_FREE, CapturedBy: lead.capturedBy
  };
  return String(tpl.Message)
    .split('\n')
    .filter(line => [...line.matchAll(/\{(\w+)\}/g)].every(m => !(m[1] in map) || String(map[m[1]] || '').trim() !== ''))
    .map(line => line.replace(/\{(\w+)\}/g, (m, k) => (k in map ? map[k] : m)))
    .join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
function deskUrl(phone, text) {
  const t = encodeURIComponent(text);
  return State.boot.settings.WA_MODE === 'app' ? `https://wa.me/${phone}?text=${t}` : `https://web.whatsapp.com/send?phone=${phone}&text=${t}`;
}
const Sender = {
  timer: null, tick: null, gen: 0, ver: '', known: new Set(), first: true, opened: {},
  data: { pending: [], recent: [], stats: {} }, bound: false,
  byUser: '',                                   // Admin/Manager filter: '' = all users
  isMgr() { return ['Admin', 'Manager'].includes((State.user || {}).role); },
  byName(l) { return String(l.capturedBy || '').trim() || 'Unknown'; },
  lang() { return LS.get('lang', State.boot.settings.DEFAULT_LANGUAGE || 'English'); },
  init() {
    if (this.bound) return;
    this.bound = true;
    this.filters();
    $('#sndExpo').onchange = () => { this.ver = ''; this.poll(); };
    $('#sndLang').onclick = e => { const b = e.target.closest('button'); if (!b) return; LS.set('lang', b.dataset.l); this.paintLang(); this.render(); };
    $('#btnAlerts').onclick = () => { Alerts.enable(); $('#alertBanner').classList.add('hidden'); };
    $('#sndList').onclick = e => this.onAction(e);
    $('#sndUsers').onclick = e => { const b = e.target.closest('[data-u]'); if (!b) return; this.byUser = b.dataset.u; this.render(); };
    document.addEventListener('visibilitychange', () => { if (!document.hidden && State.view === 'desk') this.poll(); });
  },
  filters() {
    const cur = $('#sndExpo').value;
    $('#sndExpo').innerHTML = '<option value="">All expos & enquiries</option>' +
      (State.boot.expos || []).map(e => `<option value="${esc(e.name)}">${esc(e.name)}</option>`).join('');
    if ([...$('#sndExpo').options].some(o => o.value === cur)) $('#sndExpo').value = cur;
    const langs = opts('Language').length ? opts('Language') : ['English', 'Hindi'];
    $('#sndLang').innerHTML = langs.map(l => `<button data-l="${esc(l)}">${esc(l)}</button>`).join('');
    this.paintLang();
  },
  paintLang() { $$('#sndLang button').forEach(b => b.classList.toggle('on', b.dataset.l === this.lang())); },
  start() {
    this.init();
    if (Alerts.ctx) $('#alertBanner').classList.add('hidden');
    this.stop();
    this.poll(this.gen);
    this.tick = setInterval(() => this.updateTimers(), 1000);
  },
  stop() { this.gen++; clearTimeout(this.timer); clearInterval(this.tick); },
  async poll(gen = this.gen) {
    if (gen !== this.gen) return;
    clearTimeout(this.timer);
    try {
      const r = await API.call('pending', { expo: $('#sndExpo').value, ver: this.ver }, { timeout: 20000 });
      if (gen !== this.gen) return;
      if (!r.unchanged) { this.ver = r.ver; this.data = r; this.detectNew(r.pending); this.render(); }
    } catch (e) { if (!isNetErr(e)) UI.toast(e.message, 'error'); }
    if (gen === this.gen && State.view === 'desk' && State.token) {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.poll(gen), Math.max(3, Number(State.boot.settings.POLL_SECONDS) || 5) * 1000);
    }
  },
  detectNew(list) {
    const fresh = list.filter(l => !this.known.has(l.id));
    list.forEach(l => this.known.add(l.id));
    if (!this.first && fresh.length) {
      Alerts.beep();
      Alerts.notify(fresh.length === 1 ? `New visitor: ${fresh[0].name}` : `${fresh.length} new visitors`, fresh.map(f => f.company || f.name).join(', '));
    }
    this.first = false;
  },
  render() {
    const { pending = [], recent = [], stats = {} } = this.data;
    $('#stPending').textContent = pending.length;
    $('#stSent').textContent = stats.sent || 0;
    $('#stAvg').textContent = stats.avgSec ? fmtDur(stats.avgSec) : '–';
    document.title = pending.length ? `(${pending.length}) WhatsApp Desk · Expo CRM` : 'WhatsApp Desk · Litpax Expo CRM';
    const mgr = this.isMgr();
    // Admin / Manager: filter + group the pending leads by the user who captured them
    const counts = {};
    pending.forEach(l => { const n = this.byName(l); counts[n] = (counts[n] || 0) + 1; });
    const names = Object.keys(counts).sort((a, b) => counts[b] - counts[a] || a.localeCompare(b));
    if (this.byUser && !counts[this.byUser]) this.byUser = '';
    const own = ['Sales', 'Collector'].includes((State.user || {}).role);   // these users only get their own leads from the server
    $('#sndUsers').classList.toggle('hidden', !(mgr && pending.length) && !own);
    if (own) $('#sndUsers').innerHTML = '<span class="by-own">👤 Showing only your leads — captured by you or assigned to you</span>';
    else if (mgr) $('#sndUsers').innerHTML = `<button data-u="" class="${this.byUser ? '' : 'on'}">All users<b>${pending.length}</b></button>` +
      names.map(n => `<button data-u="${esc(n)}" class="${this.byUser === n ? 'on' : ''}">${esc(n)}<b>${counts[n]}</b></button>`).join('');
    const shown = mgr && this.byUser ? pending.filter(l => this.byName(l) === this.byUser) : pending;
    let html = '';
    if (!shown.length) html = emptyState('All caught up', 'New visitors will appear here automatically.');
    else if (mgr && !this.byUser && names.length > 1)
      html = names.map(n => `<div class="by-group">${esc(n)} <span>${counts[n]} pending</span></div>` +
        pending.filter(l => this.byName(l) === n).map(l => this.cardHtml(l)).join('')).join('');
    else html = shown.map(l => this.cardHtml(l)).join('');
    $('#sndList').innerHTML = html;
    $('#sndRecent').innerHTML = `<thead><tr><th>Visitor</th><th>Mobile</th><th>Expo</th>${mgr ? '<th>Captured By</th>' : ''}<th>Status</th><th>Sent By</th><th>Response</th><th>Link Opened</th></tr></thead><tbody>${
      recent.length ? recent.map(r => `<tr>
        <td><b>${esc(r.name)}</b><br><small>${esc(r.company)}</small></td>
        <td>${esc(fmtPhone(r.mobile))}</td><td>${esc(r.expo || r.source)}</td>${mgr ? `<td><b>${esc(this.byName(r))}</b></td>` : ''}
        <td><span class="pill ${r.status === 'Sent' ? 'ok' : 'bad'}">${esc(r.status)}</span></td>
        <td>${esc(r.sentBy)}</td>
        <td>${r.responseSec !== '' && r.responseSec != null ? fmtDur(r.responseSec) : '–'}</td>
        <td>${r.openedAt ? '👁 ' + esc(r.openedAt) : '–'}</td></tr>`).join('')
      : `<tr><td colspan="${mgr ? 8 : 7}" class="muted center">No messages sent yet</td></tr>`}</tbody>`;
    this.updateTimers();
  },
  cardHtml(l) {
    const opened = this.opened[l.id];
    const sub = esc([l.designation, l.company].filter(Boolean).join(' · '));
    return `<article class="lead ${opened ? 'opened' : ''}" data-id="${esc(l.id)}">
      <div class="lead-main">
        <div class="lead-top"><h3>${l.name ? esc(l.name) : '<span class="muted">Visitor (no name)</span>'}</h3>${this.isMgr() ? `<span class="by-badge">👤 ${esc(this.byName(l))}</span>` : ''}<span class="timer" data-ts="${Number(l.ts)}"></span></div>
        <p class="lead-sub">${sub || '<span class="muted">No company</span>'}</p>
        <div class="lead-meta"><span class="phone">${esc(fmtPhone(l.mobile))}</span>${l.city ? `<span>${esc(l.city)}</span>` : ''}<span>${esc(l.expo || l.source)}</span><span>by ${esc(l.capturedBy)}</span></div>
        <div class="lead-tags">${l.leadType ? `<span class="pill">${esc(l.leadType)}</span>` : ''}${prioPill(l.temperature)}${l.interest ? `<span class="pill soft">${esc(l.interest)}</span>` : ''}</div>
        ${l.note ? `<p class="lead-note">“${esc(l.note)}”</p>` : ''}
        <details class="msg"><summary>Message preview</summary><pre>${esc(buildMessage(l, this.lang()))}</pre></details>
      </div>
      <div class="lead-actions">
        ${opened
          ? `<button class="btn-success" data-a="sent">✓ Mark as Sent</button>
             <button class="btn-ghost sm" data-a="send">Open again</button>
             <button class="btn-ghost sm danger" data-a="invalid">Not on WhatsApp</button>`
          : `<button class="btn-wa" data-a="send">Send on WhatsApp</button>`}
        <div class="lead-links">${l.cardFront ? '<button class="btn-link" data-a="card">View card</button>' : ''}<button class="btn-link" data-a="edit">Edit</button></div>
      </div>
    </article>`;
  },
  async onAction(e) {
    const b = e.target.closest('[data-a]');
    if (!b) return;
    const id = b.closest('.lead').dataset.id;
    const l = this.data.pending.find(x => x.id === id);
    if (!l) return;
    const a = b.dataset.a;
    if (a === 'send') {
      window.open(deskUrl(l.mobile, buildMessage(l, this.lang())), 'litpax_wa', 'width=1000,height=860');
      this.opened[id] = true;
      this.render();
    } else if (a === 'sent' || a === 'invalid') {
      b.disabled = true;
      try {
        const r = await API.call('markLead', { leadId: id, status: a === 'sent' ? 'Sent' : 'Invalid', language: this.lang() });
        delete this.opened[id];
        if (r.already) UI.toast(`Already sent by ${r.sentBy}`, 'warn');
        else UI.toast(a === 'sent' ? `Marked sent — ${l.name}` : 'Marked as not on WhatsApp', a === 'sent' ? 'success' : 'info');
        this.ver = '';
        this.poll();
      } catch (err) { UI.toast(err.message, 'error'); b.disabled = false; }
    } else if (a === 'card') showCardImages(l.id, l.name, l.cardFront, l.cardBack);
    else if (a === 'edit') this.edit(l);
  },
  edit(l) {
    const f = [['Name', 'name'], ['Mobile', 'mobile'], ['Company', 'company'], ['Designation', 'designation'], ['City', 'city'], ['Email', 'email']];
    UI.modal({
      title: 'Edit Visitor',
      html: `<form id="editForm" class="grid2">${f.map(([k, p]) => `<div class="fld"><label>${k}</label><input name="${k}" value="${esc(l[p] || '')}"></div>`).join('')}</form>`,
      buttons: [{ label: 'Cancel' }, {
        label: 'Save', cls: 'btn-primary', onClick: async () => {
          const fields = UI.formData($('#editForm'));
          if (!normPhone(fields.Mobile)) { UI.toast('Enter a valid mobile number', 'error'); return false; }
          try { await API.call('updateLead', { leadId: l.id, fields }); UI.toast('Visitor updated', 'success'); this.ver = ''; this.poll(); }
          catch (err) { UI.toast(err.message, 'error'); return false; }
        }
      }]
    });
  },
  updateTimers() {
    const now = Date.now();
    $$('.timer[data-ts]').forEach(t => {
      const s = Math.max(0, Math.floor((now - Number(t.dataset.ts)) / 1000));
      t.textContent = '⏱ ' + fmtDur(s);
      t.classList.toggle('late', s > 120);
      t.classList.toggle('warn', s > 45 && s <= 120);
    });
  }
};
async function showCardImages(id, name, front, back) {
  UI.modal({ title: `${name} — Visiting Card`, html: '<div class="card-imgs" id="cardImgs"><div class="spin"></div></div>', buttons: [{ label: 'Close' }] });
  try {
    const sides = ['front', 'back'].filter(s => (s === 'front' ? front : back));
    const urls = await Promise.all(sides.map(s => API.call('cardImage', { leadId: id, side: s }).then(r => r.dataUrl)));
    const box = $('#cardImgs');
    if (box) box.innerHTML = urls.filter(u => /^data:image\//.test(u)).map(u => `<img src="${u}" alt="">`).join('');
  } catch (e) {
    const box = $('#cardImgs');
    if (box) box.innerHTML = `<p class="muted">${esc(e.message)}</p>`;
  }
}

/* ---------- DATE RANGE FILTER (shared) ---------- */
const RANGES = [['today', 'Today'], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['all', 'All time'], ['custom', 'Custom']];
function rangeToDates(f) {
  const t = new Date();
  if (f.range === 'today') return { from: ymd(t), to: ymd(t) };
  if (f.range === 'custom') return { from: f.from || '', to: f.to || '' };
  if (f.range === 'all' || !f.range) return { from: '', to: '' };
  return { from: ymd(new Date(t.getTime() - (Number(f.range) - 1) * 864e5)), to: ymd(t) };
}
function filterBar(id, f, { owner = true, more = '' } = {}) {
  return `<div class="filters fbar" id="${id}">
    <select data-f="expoId">${expoOptions(f.expoId || '')}</select>
    <select data-f="range">${RANGES.map(([v, l]) => `<option value="${v}" ${f.range === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <input type="date" data-f="from" value="${esc(f.from || '')}" class="${f.range === 'custom' ? '' : 'hidden'}">
    <input type="date" data-f="to" value="${esc(f.to || '')}" class="${f.range === 'custom' ? '' : 'hidden'}">
    ${owner && isMgr() ? `<select data-f="ownerId">${userOptions(f.ownerId || '', { blank: 'All employees' })}</select>` : ''}
    ${more}
  </div>`;
}
function bindFilterBar(id, f, onChange) {
  $('#' + id).onchange = e => {
    const el = e.target.closest('[data-f]');
    if (!el) return;
    f[el.dataset.f] = el.value;
    if (el.dataset.f === 'range') $$('#' + id + ' [data-f=from], #' + id + ' [data-f=to]').forEach(x => x.classList.toggle('hidden', el.value !== 'custom'));
    if (el.dataset.f === 'range' && el.value === 'custom') return;
    onChange();
  };
}

/* ---------- DASHBOARD ---------- */
const Home = {
  f: null,
  show() {
    this.f = this.f || LS.get('hf_' + State.user.id, { range: '30', expoId: '', ownerId: '' });
    const v = $('#view-home');
    v.innerHTML = `<div class="page-head"><div><h2>Hello, ${esc(State.user.name.split(' ')[0])}</h2><p class="muted">${esc(fmtDate(ymd(new Date()), false))} · ${esc(ROLE_LABEL[State.user.role])}</p></div></div>
      ${filterBar('homeF', this.f)}<div id="homeBody"><div class="skeleton-grid">${'<div class="sk-card"></div>'.repeat(8)}</div></div>`;
    bindFilterBar('homeF', this.f, () => { LS.set('hf_' + State.user.id, this.f); this.load(); });
    this.load();
  },
  async load() {
    const p = Object.assign({ expoId: this.f.expoId, ownerId: this.f.ownerId }, rangeToDates(this.f));
    try { this.data = await API.call('analytics', p); this.render(); }
    catch (e) { $('#homeBody').innerHTML = `<div class="card pad">${esc(isNetErr(e) ? 'No connection — dashboard could not load.' : e.message)} <button class="btn-link" onclick="Home.load()">Retry</button></div>`; }
  },
  render() {
    const r = this.data, k = r.kpi, mgr = isMgr();
    const kc = (label, val, sub = '', act = '', cls = '') => `<button class="kpi ${cls}" ${act ? `data-act='${esc(act)}'` : 'disabled'}><small>${label}</small><b>${val}</b>${sub ? `<span>${sub}</span>` : ''}</button>`;
    const pf = JSON.stringify;
    const dr = rangeToDates(this.f), base = { expoId: this.f.expoId, ownerId: this.f.ownerId, from: dr.from, to: dr.to };
    $('#homeBody').innerHTML = `
      <div class="kpis">
        ${kc('Total Leads', k.total, `${k.today} today`, pf(base))}
        ${kc('Hot', k.hot, `Warm ${k.warm} · Cold ${k.cold}`, pf(Object.assign({}, base, { priority: 'Hot' })), 'k-hot')}
        ${mgr ? kc('Unassigned', k.unassigned, 'open leads', pf(Object.assign({}, base, { ownerId: 'none', status: '_open' })), k.unassigned ? 'k-warn' : '') : ''}
        ${kc('Follow-ups Due Today', k.dueToday, `${k.completedToday} done today`, 'fu', '')}
        ${kc('Overdue', k.overdue, 'follow-ups', 'fu', k.overdue ? 'k-bad' : '')}
        ${kc('No Next Action', k.unscheduled, 'active leads', pf(Object.assign({}, base, { followDue: 'none' })), k.unscheduled ? 'k-warn' : '')}
        ${kc('Quotations', k.quotesSent, `${k.quotesAccepted} accepted · ${k.quotesPending} open`, 'deals')}
        ${kc('Won Orders', k.won, money(k.orderValue), pf(Object.assign({}, base, { status: (State.boot.statuses.find(s => s.kind === 'won') || {}).name })), 'k-ok')}
        ${kc('Conversion', k.conversion + '%', `Lost ${k.lost}`)}
        ${kc('Open Pipeline', money(k.pipeline), 'latest open quotes')}
      </div>
      <div class="dash-grid">
        <div class="card panel span2"><div class="panel-head"><h3>Follow-ups due ${mgr && !this.f.ownerId ? '(team)' : '(yours)'}</h3><a href="#/followups" class="btn-link">Open Follow-ups</a></div>
          ${r.tasks.length ? `<div class="task-list">${r.tasks.map(t => `<div class="task ${t.overdue ? 'od' : ''}">
              <button class="task-main" data-lead="${esc(t.leadId)}"><b>${esc(t.name)}</b><small>${esc(t.company || '')}${t.company ? ' · ' : ''}${esc(t.type)} · ${esc(fmtDate(t.due))}${mgr ? ' · ' + esc(t.assignedTo) : ''}</small></button>
              ${prioPill(t.priority)}
              <a class="icon-btn sm" href="tel:+${esc(t.mobile)}" title="Call">${icon('phone')}</a>
            </div>`).join('')}</div>` : '<p class="muted small empty-mini">Nothing due. 🎉</p>'}
        </div>
        <div class="card panel"><div class="panel-head"><h3>Lead Funnel</h3></div>${bars(r.funnel, { max: Math.max(1, k.total), limit: 12, cls: 'funnel' })}</div>
        <div class="card panel span2"><div class="panel-head"><h3>Leads by Date</h3></div>${columns(r.byDate)}</div>
        <div class="card panel"><div class="panel-head"><h3>Pipeline Status</h3></div>${bars(r.byStatus, { limit: 12 })}</div>
        <div class="card panel"><div class="panel-head"><h3>Customer Type</h3></div>${bars(r.byType)}</div>
        <div class="card panel"><div class="panel-head"><h3>Product Interest</h3></div>${bars(r.byProduct)}</div>
        <div class="card panel"><div class="panel-head"><h3>Lead Source</h3></div>${bars(r.bySource)}</div>
        ${mgr ? `<div class="card panel"><div class="panel-head"><h3>Leads by Expo</h3></div>${bars(r.byExpo)}</div>
        <div class="card panel"><div class="panel-head"><h3>Leads by Employee</h3></div>${bars(r.byOwner)}</div>` : ''}
        <div class="card panel"><div class="panel-head"><h3>Top Cities</h3></div>${bars(r.byCity)}</div>
        <div class="card panel"><div class="panel-head"><h3>Top States</h3></div>${bars(r.byState)}</div>
        <div class="card panel"><div class="panel-head"><h3>Lost Reasons</h3></div>${bars(r.lostReasons)}</div>
        <div class="card panel span2"><div class="panel-head"><h3>Recent Activity</h3></div>
          ${(r.recent || []).length ? `<ul class="feed">${r.recent.map(a => `<li><button data-lead="${esc(a.leadId)}"><b>${esc(a.name)}</b> · ${esc(a.desc)}</button><small>${esc(a.user)} · ${esc(relTime(a.at))}</small></li>`).join('')}</ul>` : '<p class="muted small empty-mini">No activity yet</p>'}
        </div>
      </div>`;
    $('#homeBody').onclick = e => {
      const l = e.target.closest('[data-lead]');
      if (l) return App.go('lead/' + encodeURIComponent(l.dataset.lead));
      const kp = e.target.closest('[data-act]');
      if (!kp) return;
      const a = kp.dataset.act;
      if (a === 'fu') return App.go('followups');
      if (a === 'deals') return App.go('deals');
      Leads.preset(JSON.parse(a));
    };
  }
};

/* ---------- LEADS LIST ---------- */
const LEAD_F0 = { q: '', expoId: '', status: '', priority: '', leadType: '', product: '', source: '', ownerId: '', followDue: '', from: '', to: '', place: '', sort: 'new', mine: false, archived: false };
const Leads = {
  f: null, page: 1, sel: new Set(), rows: [], total: 0, open: false,
  init() { if (!this.f) this.f = Object.assign({}, LEAD_F0, LS.get('lf_' + State.user.id, {})); },
  preset(o) { this.f = Object.assign({}, LEAD_F0, o); this.page = 1; this.save(); App.go('leads'); },
  save() { LS.set('lf_' + State.user.id, this.f); },
  activeCount() { return ['expoId', 'status', 'priority', 'leadType', 'product', 'source', 'ownerId', 'followDue', 'from', 'to', 'place'].filter(k => this.f[k]).length + (this.f.archived ? 1 : 0); },
  show() {
    this.init();
    const f = this.f, mgr = isMgr(), st = State.boot.statuses;
    const quick = [['all', 'All'], ['mine', State.user.role === 'Collector' ? 'Captured by me' : 'My Leads'], ...(mgr ? [['none', 'Unassigned']] : []), ['hot', 'Hot'], ...(isSales() ? [['overdue', 'Overdue'], ['nonext', 'No next action']] : [])];
    $('#view-leads').innerHTML = `
      <div class="page-head"><div><h2>Leads</h2><p class="muted" id="ldCount"></p></div>
        <div class="ph-actions">${mgr ? '<button class="btn-ghost" id="ldExport">Export CSV</button>' : ''}<button class="btn-primary" onclick="App.go('add')">＋ Add Lead</button></div></div>
      <div class="ld-search">
        <input id="ldQ" placeholder="Search by name, mobile, company, email, city or Lead ID…" value="${esc(f.q)}">
        <button class="btn-ghost" id="ldFBtn">Filters${this.activeCount() ? ` <i class="cnt">${this.activeCount()}</i>` : ''}</button>
      </div>
      <div class="qtabs" id="ldQuick">${quick.map(([k, l]) => `<button data-q="${k}">${l}</button>`).join('')}</div>
      <div class="card fpanel ${this.open ? '' : 'hidden'}" id="ldPanel">
        <div class="fgrid">
          <label>Expo<select data-f="expoId">${expoOptions(f.expoId)}</select></label>
          <label>Status<select data-f="status"><option value="">All statuses</option><option value="_open" ${f.status === '_open' ? 'selected' : ''}>Open (not won / lost)</option>${st.map(s => `<option ${s.name === f.status ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
          <label>Priority${selectHtml('', opts('Temperature'), f.priority, { blank: 'All', attrs: 'data-f="priority"' })}</label>
          <label>Customer Type${selectHtml('', opts('LeadType'), f.leadType, { blank: 'All', attrs: 'data-f="leadType"' })}</label>
          <label>Product${selectHtml('', opts('Interest'), f.product, { blank: 'All', attrs: 'data-f="product"' })}</label>
          <label>Source${selectHtml('', opts('Source'), f.source, { blank: 'All', attrs: 'data-f="source"' })}</label>
          ${mgr ? `<label>Owner<select data-f="ownerId"><option value="">All</option><option value="none" ${f.ownerId === 'none' ? 'selected' : ''}>Unassigned</option>${userOptions(f.ownerId, { blank: '—' }).replace('<option value="">—</option>', '')}</select></label>` : ''}
          ${isSales() ? `<label>Follow-up<select data-f="followDue"><option value="">Any</option>${[['overdue', 'Overdue'], ['today', 'Due today'], ['none', 'No next action']].map(([v, l]) => `<option value="${v}" ${f.followDue === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>` : ''}
          <label>From<input type="date" data-f="from" value="${esc(f.from)}"></label>
          <label>To<input type="date" data-f="to" value="${esc(f.to)}"></label>
          <label>City / State<input data-f="place" value="${esc(f.place)}" placeholder="e.g. Rohtak"></label>
          <label>Sort<select data-f="sort">${[['new', 'Newest first'], ['old', 'Oldest first'], ['next', 'Next follow-up'], ['score', 'Lead score']].map(([v, l]) => `<option value="${v}" ${f.sort === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          ${State.user.role === 'Admin' ? `<label class="chk"><input type="checkbox" data-f="archived" ${f.archived ? 'checked' : ''}> Show archived only</label>` : ''}
        </div>
        <div class="form-actions"><button class="btn-ghost" id="ldReset">Reset filters</button><button class="btn-primary" id="ldApply">Apply</button></div>
      </div>
      <div class="bulk hidden" id="ldBulk"><span id="ldSelN"></span><button class="btn-primary sm" id="ldAssign">Assign…</button><button class="btn-ghost sm" id="ldClear">Clear</button></div>
      <div id="ldList"><div class="spin center-spin"></div></div>
      <div class="pager" id="ldPager"></div>`;
    this.paintQuick();
    let t;
    $('#ldQ').oninput = () => { clearTimeout(t); t = setTimeout(() => { this.f.q = $('#ldQ').value.trim(); this.page = 1; this.save(); this.load(); }, 350); };
    $('#ldFBtn').onclick = () => { this.open = !this.open; $('#ldPanel').classList.toggle('hidden', !this.open); };
    $('#ldApply').onclick = () => { this.readPanel(); this.page = 1; this.save(); this.show(); };
    $('#ldReset').onclick = () => { this.f = Object.assign({}, LEAD_F0, { q: this.f.q }); this.page = 1; this.save(); this.show(); };
    $('#ldQuick').onclick = e => {
      const b = e.target.closest('[data-q]'); if (!b) return;
      const q = b.dataset.q, keep = { q: this.f.q, sort: this.f.sort };
      this.f = Object.assign({}, LEAD_F0, keep, { all: {}, mine: { mine: true }, none: { ownerId: 'none', status: '_open' }, hot: { priority: 'Hot', status: '_open' }, overdue: { followDue: 'overdue' }, nonext: { followDue: 'none' } }[q]);
      this.page = 1; this.save(); this.show();
    };
    if ($('#ldExport')) $('#ldExport').onclick = () => this.exportCsv();
    $('#ldPager').onclick = e => { const b = e.target.closest('[data-p]'); if (b && !b.disabled) { this.page = Number(b.dataset.p); this.load(); window.scrollTo(0, 0); } };
    $('#ldList').onclick = e => {
      const cb = e.target.closest('input[data-sel]');
      if (cb) { cb.checked ? this.sel.add(cb.dataset.sel) : this.sel.delete(cb.dataset.sel); return this.paintBulk(); }
      if (e.target.closest('#ldAll')) { const on = e.target.checked; this.rows.forEach(r => on ? this.sel.add(r.id) : this.sel.delete(r.id)); $$('input[data-sel]').forEach(c => c.checked = on); return this.paintBulk(); }
      if (e.target.closest('a,button,input,label')) return;
      const row = e.target.closest('[data-id]');
      if (row) App.go('lead/' + encodeURIComponent(row.dataset.id));
    };
    $('#ldAssign').onclick = () => LeadActions.assign([...this.sel], () => { this.sel.clear(); this.load(); });
    $('#ldClear').onclick = () => { this.sel.clear(); $$('input[data-sel]').forEach(c => c.checked = false); this.paintBulk(); };
    this.load();
  },
  paintQuick() {
    const f = this.f, cur = f.mine ? 'mine' : f.ownerId === 'none' ? 'none' : f.priority === 'Hot' && f.status === '_open' ? 'hot' : f.followDue === 'overdue' ? 'overdue' : f.followDue === 'none' ? 'nonext' : this.activeCount() ? '' : 'all';
    $$('#ldQuick button').forEach(b => b.classList.toggle('on', b.dataset.q === cur));
  },
  readPanel() {
    $$('#ldPanel [data-f]').forEach(el => { this.f[el.dataset.f] = el.type === 'checkbox' ? el.checked : el.value.trim(); });
  },
  paintBulk() {
    $('#ldBulk').classList.toggle('hidden', !this.sel.size);
    $('#ldSelN').textContent = `${this.sel.size} selected`;
  },
  async load() {
    try {
      const r = await API.call('listLeads', Object.assign({}, this.f, { page: this.page, pageSize: 50 }));
      this.rows = r.rows; this.total = r.total;
      this.render(r);
    } catch (e) { $('#ldList').innerHTML = `<div class="card pad">${esc(isNetErr(e) ? 'No connection.' : e.message)} <button class="btn-link" onclick="Leads.load()">Retry</button></div>`; }
  },
  render(r) {
    $('#ldCount').textContent = `${r.total} lead${r.total === 1 ? '' : 's'}`;
    const mgr = isMgr(), wide = window.innerWidth > 900;
    if (!r.rows.length) { $('#ldList').innerHTML = emptyState('No leads found', this.activeCount() || this.f.q ? 'Try changing the search or filters.' : 'Captured leads will appear here.', '🔍'); $('#ldPager').innerHTML = ''; return; }
    const next = x => x.next ? `<span class="${parseD(x.next) < new Date() ? 'od-text' : ''}">${esc(fmtDate(x.next))}</span>` : '<span class="muted">—</span>';
    if (wide) {
      $('#ldList').innerHTML = `<div class="card table-wrap"><table class="tbl hover"><thead><tr>${mgr ? '<th class="w1"><input type="checkbox" id="ldAll"></th>' : ''}<th>Lead</th><th>Mobile</th><th>Type</th><th>Product</th><th>Priority</th><th>Status</th><th>Owner</th><th>Next Follow-up</th><th>Source</th><th>Created</th></tr></thead><tbody>${
        r.rows.map(x => `<tr data-id="${esc(x.id)}" class="${x.archived ? 'arch' : ''}">${mgr ? `<td><input type="checkbox" data-sel="${esc(x.id)}" ${this.sel.has(x.id) ? 'checked' : ''}></td>` : ''}
          <td><b>${esc(x.name)}</b>${x.dupOf ? ' <span class="pill warn" title="Possible duplicate of ' + esc(x.dupOf) + '">dup</span>' : ''}<br><small>${esc(x.company || '—')} · ${esc(x.id)}</small></td>
          <td class="nowrap">${esc(fmtPhone(x.mobile))}</td><td>${esc(x.leadType)}</td><td><small>${esc(x.interest)}</small></td>
          <td>${prioPill(x.priority)}</td><td>${statusPill(x.status)}</td><td>${x.owner ? esc(x.owner) : '<span class="pill warn">Unassigned</span>'}</td>
          <td class="nowrap">${next(x)}</td><td><small>${esc(x.expo || x.source)}</small></td><td class="nowrap"><small>${esc(fmtDate(x.date, false))}</small></td></tr>`).join('')
      }</tbody></table></div>`;
    } else {
      $('#ldList').innerHTML = `<div class="lcards">${r.rows.map(x => `<div class="lcard ${x.archived ? 'arch' : ''}" data-id="${esc(x.id)}">
          ${mgr ? `<label class="lc-sel"><input type="checkbox" data-sel="${esc(x.id)}" ${this.sel.has(x.id) ? 'checked' : ''}></label>` : ''}
          <div class="lc-main"><div class="lc-top"><b>${esc(x.name)}</b>${prioPill(x.priority)}</div>
          <small>${esc(x.company || '—')} · ${esc(x.leadType)}${x.city ? ' · ' + esc(x.city) : ''}</small>
          <div class="lc-meta">${statusPill(x.status)}<span>${x.owner ? esc(x.owner) : '<b class="warn-text">Unassigned</b>'}</span>${x.next ? `<span>⏰ ${next(x)}</span>` : ''}</div></div>
          <a class="icon-btn" href="tel:+${esc(x.mobile)}" title="Call">${icon('phone')}</a></div>`).join('')}</div>`;
    }
    const pages = Math.max(1, Math.ceil(r.total / r.pageSize));
    $('#ldPager').innerHTML = pages > 1 ? `<button class="btn-ghost sm" data-p="${this.page - 1}" ${this.page <= 1 ? 'disabled' : ''}>‹ Prev</button><span>Page ${this.page} / ${pages}</span><button class="btn-ghost sm" data-p="${this.page + 1}" ${this.page >= pages ? 'disabled' : ''}>Next ›</button>` : '';
    this.paintBulk();
  },
  async exportCsv() {
    const r = await run(() => API.call('exportLeads', this.f, { timeout: 90000 }), 'Preparing export…');
    if (!r) return;
    csvDownload('Litpax Expo CRM leads ' + ymd(new Date()), r.headers, r.rows);
    UI.toast(`${r.rows.length} leads exported`, 'success');
  }
};
window.addEventListener('resize', (() => { let t, w = window.innerWidth > 900; return () => { clearTimeout(t); t = setTimeout(() => { const n = window.innerWidth > 900; if (n !== w && State.view === 'leads' && Leads.rows) Leads.render({ rows: Leads.rows, total: Leads.total, pageSize: 50 }); w = n; }, 200); }; })());

/* ---------- LEAD DETAIL ---------- */
const DETAIL_SECTIONS = [
  { t: 'Contact & Company', f: [['Name', 'Full Name', 'text', 1], ['Mobile', 'Mobile', 'tel', 1], ['WhatsApp', 'WhatsApp (if different)', 'tel'], ['AltPhone', 'Other Phones', 'tel'], ['Email', 'Email', 'email'],
    ['Company', 'Company / Firm', 'text'], ['Designation', 'Designation', 'dl:Designation'], ['Website', 'Website', 'text'], ['City', 'City', 'text'], ['State', 'State', 'text'],
    ['Country', 'Country', 'text'], ['PinCode', 'PIN Code', 'text'], ['ContactMethod', 'Preferred Contact', 'sel:ContactMethod'], ['Address', 'Address', 'area']] },
  { t: 'Business Profile', f: [['LeadType', 'Customer Type', 'sel:LeadType', 1], ['Industry', 'Industry / Application', 'dl:Industry'], ['ExistingBrand', 'Existing Battery Brand', 'text'],
    ['MonthlyReq', 'Monthly Requirement (qty + unit)', 'text'], ['Coverage', 'Business Coverage (city / district / state)', 'text'], ['DealershipInt', 'Dealership Interest', 'yn3'], ['ExistingSupplier', 'Existing Supplier', 'text']] },
  { t: 'Product Interest & Technical Requirement', products: true },
  { t: 'Commercial Opportunity', f: [['ReqType', 'Requirement Type', 'sel:ReqType'], ['ExpectedQty', 'Expected Quantity (number + unit)', 'text'], ['Timeline', 'Purchase Timeline', 'sel:Timeline'],
    ['Budget', 'Expected Budget / Price Range', 'text'], ['QuoteReq', 'Quotation Required', 'yn'], ['SampleReq', 'Sample Required', 'yn'], ['DecisionMaker', 'Visitor is Decision Maker', 'ynk'],
    ['Competitor', 'Competitor / Existing Brand', 'text'], ['DetailNotes', 'Detailed Discussion Notes', 'area'], ['Note', 'Short Note (from capture)', 'area']] }
];
function fieldHtml([k, label, type, req], v) {
  v = v ?? '';
  const r = req ? ' *' : '', dr = req ? 'data-req="1"' : '';
  let input;
  if (type === 'area') input = `<textarea name="${k}" rows="3" ${dr}>${esc(v)}</textarea>`;
  else if (type.startsWith('sel:')) input = selectHtml(k, opts(type.slice(4)), v, { req });
  else if (type.startsWith('dl:')) input = `<input name="${k}" value="${esc(v)}" list="dl_${k}" ${dr}><datalist id="dl_${k}">${opts(type.slice(3)).map(o => `<option value="${esc(o)}">`).join('')}</datalist>`;
  else if (type === 'yn') input = selectHtml(k, ['Yes', 'No'], v, { blank: '—' });
  else if (type === 'yn3') input = selectHtml(k, ['Yes', 'No', 'Maybe'], v, { blank: '—' });
  else if (type === 'ynk') input = selectHtml(k, ['Yes', 'No', 'Not Known'], v, { blank: '—' });
  else input = `<input name="${k}" type="${type === 'email' ? 'email' : 'text'}" ${type === 'tel' ? 'inputmode="tel"' : ''} value="${esc(v)}" ${dr}>`;
  return `<div class="fld ${type === 'area' ? 'full' : ''}"><label>${esc(label)}${r}</label>${input}</div>`;
}
function productRowHtml(p = {}) {
  const cats = opts('Interest');
  return `<div class="prow">
    <div class="grid4">
      <div class="fld"><label>Category</label>${selectHtml('Category', cats, p.Category || '', { blank: 'Select…' })}</div>
      <div class="fld"><label>Product / Model</label><input name="Model" list="dlModels" value="${esc(p.Model || '')}" placeholder="Catalogue model or custom"></div>
      <div class="fld"><label>Voltage (V)</label><input name="Voltage" inputmode="decimal" value="${esc(p.Voltage || '')}"></div>
      <div class="fld"><label>Capacity (Ah)</label><input name="CapacityAh" inputmode="decimal" value="${esc(p.CapacityAh || '')}"></div>
      <div class="fld"><label>Quantity</label><input name="Quantity" inputmode="numeric" value="${esc(p.Quantity || '')}"></div>
      <div class="fld"><label>Unit</label>${selectHtml('Unit', opts('Unit').length ? opts('Unit') : ['Nos'], p.Unit || 'Nos', { blank: null })}</div>
      <div class="fld"><label>Application</label><input name="Application" value="${esc(p.Application || '')}"></div>
      <div class="fld"><label>Sample / Testing</label>${selectHtml('SampleReq', ['Yes', 'No'], p.SampleReq || '', { blank: '—' })}</div>
      <div class="fld"><label>Customization</label>${selectHtml('Customization', ['Yes', 'No'], p.Customization || '', { blank: '—' })}</div>
      <div class="fld span3"><label>Customization Details</label><input name="CustomDetails" value="${esc(p.CustomDetails || '')}"></div>
      <div class="fld full"><label>Technical Specification (BMS, dimensions, connector, communication…)</label><textarea name="TechSpec" rows="2">${esc(p.TechSpec || '')}</textarea></div>
    </div>
    <button type="button" class="btn-link danger" data-rm>Remove product</button>
  </div>`;
}

const Lead = {
  id: '', d: null, tab: 'overview', next: '', tlFilter: '',
  async open(id) {
    if (!id) return App.go('leads', true);
    const same = this.id === id;
    this.id = id;
    if (!same) { this.tab = 'overview'; this.tlFilter = ''; }
    if (this.next === 'edit') this.tab = 'edit';
    $('#view-lead').innerHTML = '<div class="spin center-spin"></div>';
    await this.reload();
    const n = this.next; this.next = '';
    if (n === 'followup' && this.d && this.d.perms.sales) LeadActions.followup();
  },
  async reload() {
    try {
      this.d = await API.call('getLead', { leadId: this.id });
      $('#tbTitle').textContent = this.d.lead.Name || this.id;
      this.render();
    } catch (e) {
      $('#view-lead').innerHTML = `<div class="card pad"><p>${esc(isNetErr(e) ? 'No connection — could not open this lead.' : e.message)}</p><p class="mt"><a class="btn-ghost" href="#/leads">Back to leads</a> <button class="btn-link" onclick="Lead.reload()">Retry</button></p></div>`;
    }
  },
  render() {
    const { lead: L, perms: P } = this.d;
    const pend = this.d.followups.filter(f => f.Status === 'Pending').sort((a, b) => String(a.DueAt).localeCompare(String(b.DueAt)));
    const nx = pend[0];
    const kind = statusKind(L.Status);
    const tabs = [['overview', 'Overview'], ...(P.edit ? [['edit', 'Edit Details']] : []), ['timeline', `Timeline (${this.d.activities.length})`],
      ...(P.sales ? [['followups', `Follow-ups (${pend.length})`], ['deals', `Quotes & Orders (${this.d.quotes.length + this.d.orders.length})`]] : [])];
    if (!tabs.some(t => t[0] === this.tab)) this.tab = 'overview';
    $('#view-lead').innerHTML = `
      <div class="lh card">
        <div class="lh-top">
          <button class="icon-btn" id="lBack" title="Back">${icon('back')}</button>
          <div class="avatar lg">${esc(initials(L.Name))}</div>
          <div class="lh-who">
            <h2>${esc(L.Name)}</h2>
            <p>${esc([L.Designation, L.Company].filter(Boolean).join(' · ') || 'No company')}</p>
            <div class="lh-pills">${prioPill(L.Temperature)}${statusPill(L.Status)}<span class="pill soft">${esc(L.LeadID)}</span>${L.Score !== '' ? `<span class="pill soft" title="Lead score (system suggests ${esc(L.SuggestedPriority)})">Score ${esc(L.Score)}</span>` : ''}</div>
          </div>
        </div>
        <div class="lh-meta">
          <span><small>Owner</small><b>${L.OwnerName ? esc(L.OwnerName) : '<span class="warn-text">Unassigned</span>'}</b></span>
          <span><small>Source</small><b>${esc(L.Source || '—')}</b></span>
          <span><small>Expo</small><b>${esc(L.Expo || '—')}</b></span>
          <span><small>Captured</small><b>${esc(fmtDate(L.Timestamp))}</b><small>by ${esc(L.CapturedBy)}</small></span>
          <span><small>Next follow-up</small><b class="${nx && parseD(nx.DueAt) < new Date() ? 'od-text' : ''}">${nx ? esc(fmtDate(nx.DueAt)) + ' · ' + esc(nx.Type) : (kind === 'won' || kind === 'lost' ? '—' : '<span class="warn-text">Not scheduled</span>')}</b></span>
        </div>
        <div class="lh-actions">
          <a class="btn-ghost" href="tel:+${esc(L.Mobile)}" data-log="Call">${icon('phone')} Call</a>
          <a class="btn-wa" href="#" data-wa>${icon('desk')} WhatsApp</a>
          ${L.Email ? `<a class="btn-ghost" href="mailto:${esc(L.Email)}" data-log="Email">${icon('mail')} Email</a>` : ''}
          ${P.sales ? '<button class="btn-ghost" data-a="status">Change Status</button><button class="btn-ghost" data-a="followup">＋ Follow-up</button>' : ''}
          <button class="btn-ghost" data-a="note">＋ Note</button>
          ${P.assign ? '<button class="btn-ghost" data-a="assign">Assign</button>' : ''}
          ${P.sales ? '<button class="btn-ghost" data-a="quote">＋ Quotation</button><button class="btn-ghost" data-a="order">＋ Order</button>' : ''}
          ${P.admin ? `<button class="btn-ghost" data-a="merge">Merge</button><button class="btn-ghost danger" data-a="archive">${L.Archived === 'Yes' ? 'Restore' : 'Archive'}</button>` : ''}
        </div>
      </div>
      ${L.Archived === 'Yes' ? `<div class="banner bad">This lead is archived${L.DupOf ? ' (merged into ' + esc(L.DupOf) + ')' : ''}.</div>` : ''}
      ${L.DupOf && L.Archived !== 'Yes' ? `<div class="banner warn">Possible duplicate of <a href="#/lead/${encodeURIComponent(L.DupOf)}">${esc(L.DupOf)}</a>.${P.admin ? ' Use Merge to combine them.' : ''}</div>` : ''}
      ${kind === 'lost' && L.LostReason ? `<div class="banner bad">Lost — ${esc(L.LostReason)}</div>` : ''}
      <div class="tabs" id="lTabs">${tabs.map(([k, l]) => `<button data-t="${k}" class="${this.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div id="lBody"></div>`;
    $('#lBack').onclick = () => (history.length > 1 ? history.back() : App.go('leads'));
    $('#lTabs').onclick = e => { const b = e.target.closest('[data-t]'); if (b) { this.tab = b.dataset.t; $$('#lTabs button').forEach(x => x.classList.toggle('on', x === b)); this.renderTab(); } };
    $('#view-lead .lh-actions').onclick = e => {
      const lg = e.target.closest('[data-log]');
      if (lg) { API.call('logContact', { leadId: L.LeadID, channel: lg.dataset.log }).catch(() => {}); return; }
      if (e.target.closest('[data-wa]')) {
        e.preventDefault();
        const prod = this.d.products.map(p => p.Model || p.Category).filter(Boolean)[0] || (L.Interest || '').split(',')[0] || 'our lithium batteries';
        const msg = fill(State.boot.settings.FOLLOWUP_MSG || 'Hello {Name},', { Name: L.Name, FirstName: (L.Name || '').split(' ')[0], Me: State.user.name, Product: prod.trim(), Company: L.Company });
        window.open(waLink(L.WhatsApp || L.Mobile, msg), '_blank');
        API.call('logContact', { leadId: L.LeadID, channel: 'WhatsApp' }).catch(() => {});
        return;
      }
      const b = e.target.closest('[data-a]');
      if (!b) return;
      const a = b.dataset.a;
      ({ status: () => LeadActions.status(), followup: () => LeadActions.followup(), note: () => LeadActions.note(), assign: () => LeadActions.assign([L.LeadID], () => this.reload()),
         quote: () => LeadActions.quote(), order: () => LeadActions.order(), merge: () => LeadActions.merge(), archive: () => LeadActions.archive() }[a] || (() => {}))();
    };
    this.renderTab();
  },
  renderTab() {
    const b = $('#lBody');
    b.onclick = null; b.onsubmit = null;
    ({ overview: () => this.tabOverview(b), edit: () => this.tabEdit(b), timeline: () => this.tabTimeline(b), followups: () => this.tabFollowups(b), deals: () => this.tabDeals(b) }[this.tab])();
  },
  tabOverview(b) {
    const L = this.d.lead;
    const row = (k, v) => v ? `<div class="kv"><small>${esc(k)}</small><span>${v}</span></div>` : '';
    b.innerHTML = `<div class="ov-grid">
      <div class="card panel"><div class="panel-head"><h3>Contact</h3>${L.CardFront ? '<button class="btn-link" id="lCard">View visiting card</button>' : ''}</div>
        <div class="kvs">${row('Mobile', `<a href="tel:+${esc(L.Mobile)}">${esc(fmtPhone(L.Mobile))}</a>`)}${row('WhatsApp', L.WhatsApp && esc(fmtPhone(L.WhatsApp)))}${row('Other phones', esc(L.AltPhone))}
          ${row('Email', L.Email && `<a href="mailto:${esc(L.Email)}">${esc(L.Email)}</a>`)}${row('Website', safeUrl(L.Website) || L.Website ? esc(L.Website) : '')}
          ${row('Location', esc([L.City, L.State, L.Country, L.PinCode].filter(Boolean).join(', ')))}${row('Address', esc(L.Address))}${row('Preferred contact', esc(L.ContactMethod))}
          ${row('WhatsApp welcome', esc(L.WAStatus) + (L.SentBy ? ' by ' + esc(L.SentBy) : '') + (L.LinkOpenedAt ? ' · page opened ' + esc(fmtDate(L.LinkOpenedAt)) : ''))}</div></div>
      <div class="card panel"><div class="panel-head"><h3>Business & Requirement</h3></div>
        <div class="kvs">${row('Customer type', esc(L.LeadType))}${row('Industry', esc(L.Industry))}${row('Interested in', esc(L.Interest))}${row('Existing brand', esc(L.ExistingBrand))}
          ${row('Monthly requirement', esc(L.MonthlyReq))}${row('Coverage', esc(L.Coverage))}${row('Dealership interest', esc(L.DealershipInt))}
          ${row('Requirement type', esc(L.ReqType))}${row('Expected quantity', esc(L.ExpectedQty))}${row('Timeline', esc(L.Timeline))}${row('Budget', esc(L.Budget))}
          ${row('Quotation required', esc(L.QuoteReq))}${row('Sample required', esc(L.SampleReq))}${row('Decision maker', esc(L.DecisionMaker))}${row('Competitor', esc(L.Competitor))}
          ${row('Priority reason', esc(L.PriorityReason))}</div>
        ${L.Note ? `<p class="note-box">“${esc(L.Note)}”</p>` : ''}${L.DetailNotes ? `<p class="note-box">${esc(L.DetailNotes)}</p>` : ''}
        ${!L.Industry && !L.Timeline && !L.ReqType && this.d.perms.edit ? '<button class="btn-link" data-goedit>＋ Add detailed requirement</button>' : ''}</div>
      <div class="card panel span2"><div class="panel-head"><h3>Products (${this.d.products.length})</h3></div>
        ${this.d.products.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Category</th><th>Model</th><th>Voltage</th><th>Ah</th><th>Qty</th><th>Application</th><th>Custom</th><th>Sample</th><th>Tech spec</th></tr></thead><tbody>${this.d.products.map(p => `<tr><td>${esc(p.Category)}</td><td>${esc(p.Model)}</td><td>${esc(p.Voltage)}</td><td>${esc(p.CapacityAh)}</td><td>${esc(p.Quantity)} ${esc(p.Unit)}</td><td>${esc(p.Application)}</td><td>${esc(p.Customization)}${p.CustomDetails ? '<br><small>' + esc(p.CustomDetails) + '</small>' : ''}</td><td>${esc(p.SampleReq)}</td><td><small>${esc(p.TechSpec)}</small></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted small empty-mini">No product lines yet.</p>'}</div>
      <div class="card panel"><div class="panel-head"><h3>Customer History</h3></div>
        ${this.d.history.length ? `<ul class="feed">${this.d.history.map(h => `<li><a href="#/lead/${encodeURIComponent(h.id)}"><b>${esc(h.id)}</b> · ${esc(h.expo || h.source)} · ${esc(h.status)}${h.archived ? ' (archived)' : ''}</a><small>${esc(fmtDate(h.date, false))}${h.owner ? ' · ' + esc(h.owner) : ''}</small></li>`).join('')}</ul>` : '<p class="muted small empty-mini">No other enquiries from this mobile / email.</p>'}</div>
      <div class="card panel"><div class="panel-head"><h3>Assignment History</h3></div>
        ${this.d.assignments.length ? `<ul class="feed">${this.d.assignments.map(a => `<li><span>${a.FromName ? esc(a.FromName) + ' → ' : ''}<b>${esc(a.ToName)}</b>${a.Active === 'Yes' ? ' <span class="pill ok">current</span>' : ''}</span><small>${esc(a.AssignedBy)} · ${esc(fmtDate(a.AssignedAt))}${a.Reason ? ' · ' + esc(a.Reason) : ''}</small></li>`).join('')}</ul>` : '<p class="muted small empty-mini">Never assigned.</p>'}</div>
    </div>`;
    b.onclick = e => {
      if (e.target.closest('#lCard')) showCardImages(L.LeadID, L.Name, L.CardFront, L.CardBack);
      if (e.target.closest('[data-goedit]')) $('#lTabs [data-t=edit]').click();
    };
  },
  tabEdit(b) {
    const L = this.d.lead, mgr = isMgr();
    const models = State.boot.products || [];
    b.innerHTML = `<form class="card edit-form" id="ldForm" novalidate>
      <datalist id="dlModels">${models.map(m => `<option value="${esc(m.model)}">${esc(m.category)}</option>`).join('')}</datalist>
      ${DETAIL_SECTIONS.map(s => `<section class="fsec"><h3>${esc(s.t)}</h3>${s.products
        ? `<div class="fld"><label>Interested Product (categories)</label><div class="chips" id="edInterest">${opts('Interest').map(o => `<button type="button" class="chip ${String(L.Interest).split(/,\s*/).includes(o) ? 'on' : ''}" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div></div>
           <div id="prodRows">${this.d.products.map(p => productRowHtml(p)).join('')}</div><button type="button" class="btn-ghost sm" id="addProd">＋ Add product line</button>`
        : `<div class="grid2">${s.f.map(f => fieldHtml(f, L[f[0]])).join('')}</div>`}</section>`).join('')}
      ${mgr ? `<section class="fsec"><h3>Source</h3><div class="grid2">
        <div class="fld"><label>Lead Source</label>${selectHtml('Source', opts('Source'), L.Source, { blank: '—' })}</div>
        <div class="fld"><label>Expo</label><select name="ExpoID">${expoOptions(L.ExpoID, 'No expo')}</select></div></div></section>` : ''}
      <section class="fsec"><h3>Priority</h3>
        <div class="prio-box"><div><small>System suggestion</small><b>${esc(L.SuggestedPriority || '—')}</b><span class="muted small">score ${esc(L.Score || 0)} / 100</span></div>
        <div class="fld"><label>Priority</label>${selectHtml('_priority', opts('Temperature'), L.Temperature, { blank: null })}</div>
        <div class="fld grow"><label>Reason (needed when you differ from the suggestion)</label><input name="_reason" value="${esc(L.PriorityReason || '')}"></div></div>
      </section>
      <div class="form-actions sticky"><button type="button" class="btn-ghost" id="edCancel">Cancel</button><button type="submit" class="btn-primary">Save Details</button></div>
    </form>`;
    const form = $('#ldForm');
    $('#addProd').onclick = () => { $('#prodRows').insertAdjacentHTML('beforeend', productRowHtml()); };
    form.onclick = e => {
      const c = e.target.closest('#edInterest .chip'); if (c) c.classList.toggle('on');
      const rm = e.target.closest('[data-rm]'); if (rm) rm.closest('.prow').remove();
    };
    form.onchange = e => {
      if (e.target.name !== 'Model') return;
      const m = models.find(x => x.model === e.target.value);
      if (!m) return;
      const row = e.target.closest('.prow');
      const set = (n, v) => { const el = row.querySelector(`[name=${n}]`); if (el && !el.value && v) el.value = v; };
      set('Category', m.category); set('Voltage', m.voltage); set('CapacityAh', m.ah);
    };
    $('#edCancel').onclick = () => $('#lTabs [data-t=overview]').click();
    form.onsubmit = async e => {
      e.preventDefault();
      const miss = UI.missing(form);
      if (miss) return UI.toast(miss, 'error');
      const fields = {};
      DETAIL_SECTIONS.forEach(s => (s.f || []).forEach(f => { const el = form.elements[f[0]]; if (el) fields[f[0]] = el.value.trim(); }));
      if (!normPhone(fields.Mobile)) return UI.toast('Enter a valid mobile number', 'error');
      fields.Interest = $$('#edInterest .chip.on').map(c => c.dataset.v);
      if (mgr) { fields.Source = form.elements.Source.value; fields.ExpoID = form.elements.ExpoID.value; }
      const products = $$('#prodRows .prow').map(row => { const o = {}; $$('[name]', row).forEach(el => o[el.name] = el.value.trim()); return o; });
      await this.saveDetail({ fields, products, priority: form.elements._priority.value, priorityReason: form.elements._reason.value.trim() });
    };
  },
  async saveDetail(p, force = false) {
    const r = await run(() => API.call('saveDetail', Object.assign({ leadId: this.id, updatedAt: this.d.lead.UpdatedAt, force }, p)), 'Saving…');
    if (!r) return;
    if (r.duplicate) {
      const d = r.duplicate;
      const ok = await UI.confirm('Same contact exists', `<p>${esc(d.leadId)} — <b>${esc(d.name)}</b>${d.company ? ' (' + esc(d.company) + ')' : ''} already has this mobile / email.</p><p>Save anyway?</p>`, 'Save Anyway');
      if (ok) return this.saveDetail(p, true);
      return;
    }
    if (r.needReason) {
      UI.toast(`System suggests ${r.suggested} (score ${r.score}). Enter a reason to set a different priority.`, 'warn', 6000);
      const el = $('#ldForm [name=_reason]'); if (el) el.focus();
      return;
    }
    UI.toast('Details saved ✓', 'success');
    this.tab = 'overview';
    await this.reload();
  },
  tabTimeline(b) {
    const types = [...new Set(this.d.activities.map(a => a.Type))];
    const list = this.d.activities.filter(a => !this.tlFilter || a.Type === this.tlFilter);
    b.innerHTML = `<div class="card panel">
      <div class="qtabs sm">${['', ...types].map(t => `<button data-tl="${esc(t)}" class="${t === this.tlFilter ? 'on' : ''}">${t ? esc(t) : 'All'}</button>`).join('')}</div>
      ${list.length ? `<ol class="timeline">${list.map(a => `<li class="tl-${esc(String(a.Type).toLowerCase().replace(/[^a-z]/g, ''))}"><i></i><div><b>${esc(a.Type)}</b><p>${linkify(a.Description)}</p><small>${esc(a.User)} · ${esc(fmtDate(a.Timestamp))}</small></div></li>`).join('')}</ol>` : '<p class="muted small empty-mini">No activity.</p>'}
    </div>`;
    b.onclick = e => { const t = e.target.closest('[data-tl]'); if (t) { this.tlFilter = t.dataset.tl; this.tabTimeline(b); } };
  },
  tabFollowups(b) {
    const pend = this.d.followups.filter(f => f.Status === 'Pending').sort((x, y) => String(x.DueAt).localeCompare(String(y.DueAt)));
    const fus = pend.concat(this.d.followups.filter(f => f.Status !== 'Pending').sort((x, y) => String(y.DueAt).localeCompare(String(x.DueAt))));
    b.innerHTML = `<div class="card panel"><div class="panel-head"><h3>Follow-ups</h3><button class="btn-primary sm" data-new>＋ Schedule</button></div>
      ${fus.length ? `<div class="fu-list">${fus.map(f => fuCard(f)).join('')}</div>` : '<p class="muted small empty-mini">No follow-ups yet. Every active lead should have a next action.</p>'}</div>`;
    b.onclick = e => {
      if (e.target.closest('[data-new]')) return LeadActions.followup();
      const x = e.target.closest('[data-fu]'); if (!x) return;
      const f = this.d.followups.find(z => z.FollowUpID === x.dataset.fu);
      if (x.dataset.op === 'done') LeadActions.complete(f, this.d.lead);
      if (x.dataset.op === 'edit') LeadActions.editFu(f);
    };
  },
  tabDeals(b) {
    const Q = this.d.quotes.slice().sort((x, y) => String(y.QuoteDate).localeCompare(String(x.QuoteDate)));
    const O = this.d.orders.slice().sort((x, y) => String(y.OrderDate).localeCompare(String(x.OrderDate)));
    b.innerHTML = `<div class="ov-grid">
      <div class="card panel span2"><div class="panel-head"><h3>Quotations</h3><button class="btn-primary sm" data-a="q">＋ New Quotation</button></div>
        ${Q.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Quote</th><th>Date</th><th>Valid Until</th><th>Items</th><th>Total</th><th>Status</th><th>Sent</th><th></th></tr></thead><tbody>${Q.map(q => `<tr>
          <td><b>${esc(q.QuoteID)}</b></td><td>${esc(fmtDate(q.QuoteDate, false))}</td><td>${esc(fmtDate(q.ValidUntil, false))}</td><td>${q.items.length}</td><td><b>${money(q.Total, 2)}</b></td>
          <td><span class="pill qs-${esc(String(q.Status).toLowerCase().replace(/\s/g, ''))}">${esc(q.Status)}</span></td><td><small>${q.SentDate ? esc(fmtDate(q.SentDate, false)) + ' · ' + esc(q.SentChannel || '') + ' · ' + esc(q.SentBy) : '—'}</small></td>
          <td class="nowrap"><button class="btn-link" data-q="${esc(q.QuoteID)}" data-op="edit">Edit</button><button class="btn-link" data-q="${esc(q.QuoteID)}" data-op="status">Status</button><button class="btn-link" data-q="${esc(q.QuoteID)}" data-op="print">Print / PDF</button>${safeUrl(q.FileUrl) ? `<a class="btn-link" href="${esc(q.FileUrl)}" target="_blank" rel="noopener">File</a>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted small empty-mini">No quotations yet.</p>'}</div>
      <div class="card panel span2"><div class="panel-head"><h3>Orders</h3><button class="btn-primary sm" data-a="o">＋ Record Order</button></div>
        ${O.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Order</th><th>Date</th><th>Value</th><th>Advance</th><th>Payment</th><th>Status</th><th>Delivery</th><th>ERP Ref</th><th></th></tr></thead><tbody>${O.map(o => `<tr>
          <td><b>${esc(o.OrderID)}</b>${o.QuoteID ? `<br><small>from ${esc(o.QuoteID)}</small>` : ''}</td><td>${esc(fmtDate(o.OrderDate, false))}</td><td><b>${money(o.Value, 2)}</b></td><td>${money(o.Advance)}</td><td>${esc(o.PaymentStatus)}</td>
          <td><span class="pill ${o.Status === 'Cancelled' ? 'bad' : o.Status === 'Completed' ? 'ok' : ''}">${esc(o.Status)}</span></td><td>${esc(fmtDate(o.ExpectedDelivery, false))}</td><td>${esc(o.ERPRef)}</td>
          <td><button class="btn-link" data-o="${esc(o.OrderID)}">Edit</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted small empty-mini">No orders yet. Recording an order marks the lead Won.</p>'}</div></div>`;
    b.onclick = e => {
      const a = e.target.closest('[data-a]');
      if (a) return a.dataset.a === 'q' ? LeadActions.quote() : LeadActions.order();
      const q = e.target.closest('[data-q]');
      if (q) { const qq = this.d.quotes.find(x => x.QuoteID === q.dataset.q); return { edit: () => LeadActions.quote(qq), status: () => LeadActions.quoteStatus(qq), print: () => printQuote(qq, this.d.lead) }[q.dataset.op](); }
      const o = e.target.closest('[data-o]');
      if (o) LeadActions.order(this.d.orders.find(x => x.OrderID === o.dataset.o));
    };
  }
};
function linkify(t) { return esc(t).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>'); }
function fuCard(f, withLead = false) {
  const due = parseD(f.DueAt || f.due), pend = (f.Status || f.status) === 'Pending';
  const od = pend && due < new Date();
  const g = k => f[k] ?? f[k.charAt(0).toLowerCase() + k.slice(1)];
  const id = g('FollowUpID') || f.id;
  return `<div class="fu ${od ? 'od' : ''} ${pend ? '' : 'done'}">
    <div class="fu-when"><b>${esc(fmtDate(f.DueAt || f.due))}</b><small>${od ? 'Overdue · ' + esc(relTime(f.DueAt || f.due)) : pend ? esc(relTime(f.DueAt || f.due)) : esc(g('Status'))}</small></div>
    <div class="fu-main">${withLead ? `<button class="fu-lead" data-lead="${esc(f.leadId)}"><b>${esc(f.name)}</b> ${prioPill(f.priority)}<small>${esc(f.company || '')} · ${esc(f.leadStatus)}</small></button>` : ''}
      <span><b>${esc(g('Type'))}</b> · ${esc(g('AssignedTo'))}</span>${g('Agenda') ? `<small>${esc(g('Agenda'))}</small>` : ''}
      ${!pend && (g('Outcome') || g('Notes')) ? `<small class="fu-out">${esc(g('Outcome'))}${g('Notes') ? ': ' + esc(g('Notes')) : ''}${g('CompletedBy') ? ' — ' + esc(g('CompletedBy')) : ''}</small>` : ''}</div>
    ${pend ? `<div class="fu-act">${withLead ? `<a class="icon-btn sm" href="tel:+${esc(f.mobile)}" title="Call">${icon('phone')}</a>` : ''}<button class="btn-ghost sm" data-fu="${esc(id)}" data-op="edit">Reschedule</button><button class="btn-primary sm" data-fu="${esc(id)}" data-op="done">Complete</button></div>` : ''}
  </div>`;
}

/* ---------- LEAD ACTIONS (modals) ---------- */
function afterChange() {
  if (State.view === 'lead') return Lead.reload();
  if (State.view === 'followups') return FU.load();
  if (State.view === 'home') return Home.load();
  if (State.view === 'leads') return Leads.load();
}
function tomorrowAt(h = 11) { const d = new Date(Date.now() + 864e5); d.setHours(h, 0, 0, 0); return d; }
function itemsEditor(items) {
  return `<div class="items" id="qItems"><div class="it-head"><span>Product / Model</span><span>Specification</span><span>Qty</span><span>Unit</span><span>Rate</span><span>Amount</span><span></span></div>
    ${(items.length ? items : [{}]).map(itemRow).join('')}</div><button type="button" class="btn-ghost sm" id="qAddItem">＋ Add line</button>`;
}
function itemRow(i = {}) {
  return `<div class="it-row"><input name="Product" list="dlModels" value="${esc(i.Product || '')}" placeholder="Product"><input name="Spec" value="${esc(i.Spec || '')}" placeholder="Spec / notes">
    <input name="Qty" inputmode="decimal" value="${esc(i.Qty || '')}" placeholder="0"><input name="Unit" value="${esc(i.Unit || 'Nos')}"><input name="Price" inputmode="decimal" value="${esc(i.Price || '')}" placeholder="0.00">
    <output>${money(num(i.Qty) * num(i.Price), 2)}</output><button type="button" class="x-del" data-rmi title="Remove">×</button></div>`;
}
function readItems(box) { return $$('.it-row', box).map(r => { const o = {}; $$('input', r).forEach(i => o[i.name] = i.value.trim()); return o; }).filter(i => i.Product); }
function bindItems(box, onCalc) {
  const models = State.boot.products || [];
  box.addEventListener('click', e => {
    if (e.target.closest('#qAddItem')) { $('#qItems').insertAdjacentHTML('beforeend', itemRow()); }
    if (e.target.closest('[data-rmi]')) { e.target.closest('.it-row').remove(); onCalc(); }
  });
  box.addEventListener('input', e => {
    const r = e.target.closest('.it-row');
    if (r && e.target.name === 'Product') {
      const m = models.find(x => x.model === e.target.value);
      if (m) { const p = r.querySelector('[name=Price]'), s = r.querySelector('[name=Spec]'); if (!p.value && m.price) p.value = m.price; if (!s.value) s.value = [m.voltage && m.voltage + 'V', m.ah && m.ah + 'Ah'].filter(Boolean).join(' '); r.querySelector('[name=Unit]').value = m.unit || 'Nos'; }
    }
    if (r) r.querySelector('output').textContent = money(num(r.querySelector('[name=Qty]').value) * num(r.querySelector('[name=Price]').value), 2);
    onCalc();
  });
}
const LeadActions = {
  lid() { return Lead.id; },
  status() {
    const L = Lead.d.lead, st = State.boot.statuses, mgr = isMgr();
    UI.modal({
      title: 'Change Status',
      html: `<p class="muted small">Current: ${statusPill(L.Status)}</p>
        <div class="fld mt"><label>New status</label><select id="msSt">${st.map(s => `<option ${s.name === L.Status ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>
        <div id="msExtra"></div>`,
      onOpen: () => {
        const paint = () => {
          const k = statusKind($('#msSt').value);
          $('#msExtra').innerHTML =
            k === 'lost' ? `<div class="fld"><label>Loss reason *</label>${selectHtml('lost', opts('LostReason'), '', { attrs: 'id="msLost"' })}</div><div class="fld"><label>Notes</label><textarea id="msNote" rows="2"></textarea></div>`
          : k === 'hold' ? `<div class="grid2"><div class="fld"><label>Next follow-up *</label><input type="datetime-local" id="msAt" value="${localDT(tomorrowAt())}"></div><div class="fld"><label>Type</label>${selectHtml('t', opts('FollowUpType'), 'Call', { blank: null, attrs: 'id="msType"' })}</div></div><div class="fld"><label>Why on hold?</label><textarea id="msNote" rows="2"></textarea></div>`
          : k === 'won' && !L.WonOrderID ? (mgr ? `<div class="banner warn">No order is linked. Prefer <b>Record Order</b>. To override, give a reason (it is audit-logged).</div><div class="fld"><label>Override reason *</label><textarea id="msNote" rows="2"></textarea></div>` : `<div class="banner warn">Record the order (Quotes & Orders → Record Order) to mark this lead Won.</div>`)
          : `<div class="fld"><label>Notes (optional)</label><textarea id="msNote" rows="2"></textarea></div>`;
        };
        $('#msSt').onchange = paint; paint();
      },
      buttons: [{ label: 'Cancel' }, {
        label: 'Update Status', cls: 'btn-primary', onClick: async () => {
          const status = $('#msSt').value, k = statusKind(status);
          const p = { leadId: L.LeadID, status, note: $('#msNote')?.value.trim() || '' };
          if (k === 'lost') { p.lostReason = $('#msLost').value; if (!p.lostReason) { UI.toast('Select the loss reason', 'error'); return false; } }
          if (k === 'hold') { p.followUpAt = dtMs($('#msAt').value); p.followUpType = $('#msType').value; if (!p.followUpAt) { UI.toast('Select the follow-up date', 'error'); return false; } }
          if (k === 'won' && !L.WonOrderID && !mgr) return false;
          if (status === L.Status) return;
          const r = await run(() => API.call('setStatus', p), 'Updating…');
          if (!r) return false;
          UI.toast('Status updated', 'success'); afterChange();
        }
      }]
    });
  },
  followup(leadId = Lead.id, ownerId = Lead.d?.lead?.OwnerID) {
    UI.modal({
      title: 'Schedule Follow-up',
      html: `<div class="grid2"><div class="fld"><label>Date & time *</label><input type="datetime-local" id="fuAt" value="${localDT(tomorrowAt())}"></div>
        <div class="fld"><label>Type</label>${selectHtml('t', opts('FollowUpType'), 'Call', { blank: null, attrs: 'id="fuType"' })}</div>
        ${isMgr() ? `<div class="fld full"><label>Assign to</label><select id="fuWho">${userOptions(ownerId || State.user.id, { blank: 'Lead owner' })}</select></div>` : ''}</div>
        <div class="quick-dates">${[['Today 5 PM', 0, 17], ['Tomorrow 11 AM', 1, 11], ['In 3 days', 3, 11], ['Next week', 7, 11]].map(([l, d, h]) => `<button type="button" class="chip" data-d="${d}" data-h="${h}">${l}</button>`).join('')}</div>
        <div class="fld mt"><label>Agenda</label><textarea id="fuAg" rows="2" placeholder="What to discuss?"></textarea></div>`,
      onOpen: b => { b.onclick = e => { const c = e.target.closest('[data-d]'); if (!c) return; const d = new Date(); d.setDate(d.getDate() + Number(c.dataset.d)); d.setHours(Number(c.dataset.h), 0, 0, 0); $('#fuAt').value = localDT(d); }; },
      buttons: [{ label: 'Cancel' }, {
        label: 'Schedule', cls: 'btn-primary', onClick: async () => {
          const at = dtMs($('#fuAt').value);
          if (!at) { UI.toast('Select the date and time', 'error'); return false; }
          const r = await run(() => API.call('addFollowUp', { leadId, dueAt: at, type: $('#fuType').value, assignedToId: $('#fuWho')?.value || '', agenda: $('#fuAg').value.trim() }), 'Scheduling…');
          if (!r) return false;
          UI.toast('Follow-up scheduled', 'success'); afterChange();
        }
      }]
    });
  },
  complete(f, lead) {
    const id = f.FollowUpID || f.id, type = f.Type || f.type, curStatus = lead ? lead.Status : f.leadStatus;
    let outcome = '';
    UI.modal({
      title: `Complete ${type} follow-up`,
      html: `<div class="fld"><label>Outcome *</label><div class="chips" id="cfOut">${opts('Outcome').map(o => `<button type="button" class="chip" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div></div>
        <div class="fld"><label>Discussion notes *</label><textarea id="cfNotes" rows="3" placeholder="What was discussed?"></textarea></div>
        <div class="grid2"><div class="fld"><label>Next follow-up</label><input type="datetime-local" id="cfNext"></div><div class="fld"><label>Next type</label>${selectHtml('t', opts('FollowUpType'), type, { blank: null, attrs: 'id="cfType"' })}</div></div>
        <div class="fld"><label>Update lead status</label><select id="cfSt"><option value="">Keep: ${esc(curStatus || '')}</option>${State.boot.statuses.filter(s => s.kind !== 'won' && s.name !== curStatus).map(s => `<option>${esc(s.name)}</option>`).join('')}</select></div>
        <div id="cfLost" class="hidden fld"><label>Loss reason *</label>${selectHtml('l', opts('LostReason'), '', { attrs: 'id="cfLostR"' })}</div>`,
      onOpen: b => {
        b.onclick = e => { const c = e.target.closest('#cfOut .chip'); if (!c) return; outcome = c.dataset.v; $$('#cfOut .chip').forEach(x => x.classList.toggle('on', x === c)); if (!$('#cfNext').value && /callback|meeting|interested/i.test(outcome)) $('#cfNext').value = localDT(tomorrowAt()); };
        $('#cfSt').onchange = () => $('#cfLost').classList.toggle('hidden', statusKind($('#cfSt').value) !== 'lost');
      },
      buttons: [{ label: 'Cancel' }, {
        label: 'Complete', cls: 'btn-primary', onClick: async () => {
          const notes = $('#cfNotes').value.trim(), st = $('#cfSt').value, nextAt = dtMs($('#cfNext').value);
          if (!outcome) { UI.toast('Select the outcome', 'error'); return false; }
          if (!notes) { UI.toast('Write short discussion notes', 'error'); return false; }
          const k = st ? statusKind(st) : '';
          if (k === 'lost' && !$('#cfLostR').value) { UI.toast('Select the loss reason', 'error'); return false; }
          if (k === 'hold' && !nextAt) { UI.toast('On Hold needs the next follow-up date', 'error'); return false; }
          const r = await run(() => API.call('completeFollowUp', { followUpId: id, outcome, notes, nextAt, nextType: $('#cfType').value, newStatus: st, lostReason: $('#cfLostR')?.value }), 'Saving…');
          if (!r) return false;
          UI.toast('Follow-up completed', 'success'); afterChange(); Notif.ping();
        }
      }]
    });
  },
  editFu(f) {
    const id = f.FollowUpID || f.id;
    UI.modal({
      title: 'Reschedule or Cancel',
      html: `<div class="grid2"><div class="fld"><label>New date & time</label><input type="datetime-local" id="efAt" value="${esc(String(f.DueAt || f.due).replace(' ', 'T'))}"></div>
        <div class="fld"><label>Type</label>${selectHtml('t', opts('FollowUpType'), f.Type || f.type, { blank: null, attrs: 'id="efType"' })}</div></div>
        <div class="fld"><label>Reason</label><input id="efWhy" placeholder="Required to cancel"></div>`,
      buttons: [{ label: 'Close' }, {
        label: 'Cancel Follow-up', cls: 'btn-ghost danger', onClick: async () => {
          const reason = $('#efWhy').value.trim();
          if (!reason) { UI.toast('Enter the reason for cancelling', 'error'); return false; }
          const r = await run(() => API.call('editFollowUp', { followUpId: id, cancel: true, reason }));
          if (!r) return false; UI.toast('Follow-up cancelled'); afterChange();
        }
      }, {
        label: 'Save New Time', cls: 'btn-primary', onClick: async () => {
          const at = dtMs($('#efAt').value);
          if (!at) { UI.toast('Select the date and time', 'error'); return false; }
          const r = await run(() => API.call('editFollowUp', { followUpId: id, dueAt: at, type: $('#efType').value, reason: $('#efWhy').value.trim() }));
          if (!r) return false; UI.toast('Rescheduled', 'success'); afterChange();
        }
      }]
    });
  },
  note() {
    UI.modal({
      title: 'Add to Timeline',
      html: `<div class="fld"><label>Type</label><div class="seg" id="ntCh">${['Note', 'Call', 'Meeting', 'Attachment'].map((c, i) => `<button type="button" data-c="${c}" class="${i ? '' : 'on'}">${c === 'Attachment' ? 'File Link' : c === 'Call' ? 'Call Log' : c}</button>`).join('')}</div></div>
        <div class="fld hidden" id="ntUrlF"><label>File link (Drive / PDF URL) *</label><input id="ntUrl" placeholder="https://…"></div>
        <div class="fld"><label>Details</label><textarea id="ntText" rows="4"></textarea></div>`,
      onOpen: b => { b.onclick = e => { const c = e.target.closest('[data-c]'); if (!c) return; $$('#ntCh button').forEach(x => x.classList.toggle('on', x === c)); $('#ntUrlF').classList.toggle('hidden', c.dataset.c !== 'Attachment'); }; },
      buttons: [{ label: 'Cancel' }, {
        label: 'Save', cls: 'btn-primary', onClick: async () => {
          const channel = $('#ntCh .on').dataset.c, note = $('#ntText').value.trim(), url = $('#ntUrl').value.trim();
          if (channel !== 'Attachment' && !note) { UI.toast('Write the details', 'error'); return false; }
          const r = await run(() => API.call('logContact', { leadId: Lead.id, channel, note, url }));
          if (!r) return false; UI.toast('Added to timeline', 'success'); afterChange();
        }
      }]
    });
  },
  async assign(ids, done) {
    if (!ids.length) return;
    const t = await run(() => API.call('team'), 'Loading team…');
    if (!t) return;
    const cur = ids.length === 1 && Lead.d && Lead.d.lead.LeadID === ids[0] ? Lead.d.lead.OwnerID : '';
    UI.modal({
      title: ids.length === 1 ? 'Assign Lead' : `Assign ${ids.length} Leads`,
      html: `<p class="muted small">${t.unassigned} open lead(s) are waiting in the unassigned queue.</p>
        <div class="team-list">${t.team.map(u => `<label class="team-row"><input type="radio" name="to" value="${esc(u.id)}" ${u.id === cur ? 'checked' : ''}><span class="avatar sm">${esc(initials(u.name))}</span><span class="tr-n"><b>${esc(u.name)}</b><small>${esc(ROLE_LABEL[u.role])}</small></span>
          <span class="tr-w"><b>${u.open}</b><small>open</small></span><span class="tr-w"><b>${u.hot}</b><small>hot</small></span><span class="tr-w ${u.overdue ? 'od-text' : ''}"><b>${u.overdue}</b><small>overdue</small></span></label>`).join('')}
          <label class="team-row"><input type="radio" name="to" value=""><span class="avatar sm">–</span><span class="tr-n"><b>Unassigned queue</b><small>Remove owner</small></span></label></div>
        <div class="fld mt"><label>Reason ${cur ? '*' : '(required when re-assigning)'}</label><input id="asWhy" placeholder="e.g. territory, workload, language"></div>`,
      buttons: [{ label: 'Cancel' }, {
        label: 'Assign', cls: 'btn-primary', onClick: async () => {
          const sel = $('input[name=to]:checked');
          if (!sel) { UI.toast('Select an employee', 'error'); return false; }
          const r = await run(() => API.call('assign', { leadIds: ids, toUserId: sel.value, reason: $('#asWhy').value.trim() }), 'Assigning…');
          if (!r) return false;
          UI.toast(`${r.count} lead(s) assigned`, 'success');
          done ? done() : afterChange();
        }
      }]
    });
  },
  quote(q) {
    const L = Lead.d.lead, s = State.boot.settings;
    const items = q ? q.items.map(i => ({ Product: i.Product, Spec: i.Spec, Qty: i.Qty, Unit: i.Unit, Price: i.Price }))
      : Lead.d.products.map(p => ({ Product: p.Model || p.Category, Spec: [p.Voltage && p.Voltage + 'V', p.CapacityAh && p.CapacityAh + 'Ah', p.TechSpec].filter(Boolean).join(' · '), Qty: p.Quantity, Unit: p.Unit || 'Nos',
        Price: ((State.boot.products || []).find(m => m.model === p.Model) || {}).price || '' }));
    const today = new Date(), valid = new Date(today.getTime() + num(s.QUOTE_VALID_DAYS || 15) * 864e5);
    UI.modal({
      title: q ? `Edit Quotation ${q.QuoteID}` : 'New Quotation', wide: true,
      html: `<datalist id="dlModels">${(State.boot.products || []).map(m => `<option value="${esc(m.model)}">${esc(m.category)}</option>`).join('')}</datalist>
        <p class="muted small">For <b>${esc(L.Name)}</b>${L.Company ? ' · ' + esc(L.Company) : ''}</p>
        <div class="grid4 mt"><div class="fld"><label>Quotation date</label><input type="date" id="qDate" value="${esc(q ? String(q.QuoteDate).slice(0, 10) : ymd(today))}"></div>
          <div class="fld"><label>Valid until</label><input type="date" id="qValid" value="${esc(q ? String(q.ValidUntil).slice(0, 10) : ymd(valid))}"></div>
          <div class="fld"><label>Status</label>${selectHtml('s', State.boot.quoteStatuses, q ? q.Status : 'Draft', { blank: null, attrs: 'id="qStatus"' })}</div>
          <div class="fld"><label>Sent via</label>${selectHtml('c', ['WhatsApp', 'Email', 'In person', 'Courier'], q ? q.SentChannel : '', { blank: '—', attrs: 'id="qCh"' })}</div></div>
        ${itemsEditor(items)}
        <div class="q-foot"><div class="grid2"><div class="fld"><label>Quotation file link (optional)</label><input id="qFile" value="${esc(q ? q.FileUrl : '')}" placeholder="https://drive.google.com/…"></div>
          <div class="fld"><label>Notes / terms</label><textarea id="qNotes" rows="2">${esc(q ? q.Notes : s.QUOTE_TERMS || '')}</textarea></div></div>
          <div class="totals"><div><span>Sub-total</span><b id="tSub"></b></div><div><span>Discount</span><input id="qDisc" inputmode="decimal" value="${esc(q ? q.Discount : 0)}"></div>
          <div><span>GST %</span><input id="qTax" inputmode="decimal" value="${esc(q ? q.TaxPct : s.DEFAULT_GST || 18)}"></div><div><span>Tax</span><b id="tTax"></b></div>
          <div><span>Freight</span><input id="qFrt" inputmode="decimal" value="${esc(q ? q.Freight : 0)}"></div><div class="grand"><span>Total</span><b id="tTot"></b></div></div></div>`,
      onOpen: b => {
        const calc = () => {
          const sub = readItems(b).reduce((a, i) => a + num(i.Qty) * num(i.Price), 0), disc = num($('#qDisc').value), tax = (sub - disc) * num($('#qTax').value) / 100;
          $('#tSub').textContent = money(sub, 2); $('#tTax').textContent = money(tax, 2); $('#tTot').textContent = money(sub - disc + tax + num($('#qFrt').value), 2);
        };
        bindItems(b, calc); calc();
      },
      buttons: [{ label: 'Cancel' }, {
        label: q ? 'Save Changes' : 'Create Quotation', cls: 'btn-primary', onClick: async () => {
          const items = readItems($('#modalBody'));
          if (!items.length) { UI.toast('Add at least one product line', 'error'); return false; }
          const r = await run(() => API.call('saveQuote', { leadId: L.LeadID, quoteId: q ? q.QuoteID : '', items, quoteDate: $('#qDate').value, validUntil: $('#qValid').value, status: $('#qStatus').value,
            channel: $('#qCh').value, discount: $('#qDisc').value, taxPct: $('#qTax').value, freight: $('#qFrt').value, fileUrl: $('#qFile').value.trim(), notes: $('#qNotes').value.trim() }), 'Saving quotation…');
          if (!r) return false;
          UI.toast(`Quotation ${r.quoteId} saved · ${money(r.total, 2)}`, 'success');
          Lead.tab = 'deals'; afterChange();
        }
      }]
    });
  },
  quoteStatus(q) {
    UI.modal({
      title: `Quotation ${q.QuoteID} status`,
      html: `<div class="grid2"><div class="fld"><label>Status</label>${selectHtml('s', State.boot.quoteStatuses, q.Status, { blank: null, attrs: 'id="qsS"' })}</div><div class="fld"><label>Sent via</label>${selectHtml('c', ['WhatsApp', 'Email', 'In person', 'Courier'], q.SentChannel, { blank: '—', attrs: 'id="qsC"' })}</div></div>`,
      buttons: [{ label: 'Cancel' }, {
        label: 'Update', cls: 'btn-primary', onClick: async () => {
          const r = await run(() => API.call('setQuoteStatus', { quoteId: q.QuoteID, status: $('#qsS').value, channel: $('#qsC').value }));
          if (!r) return false; UI.toast('Quotation updated', 'success'); afterChange();
        }
      }]
    });
  },
  order(o) {
    const L = Lead.d.lead, Q = Lead.d.quotes;
    const fromQ = qid => { const q = Q.find(x => x.QuoteID === qid); return q ? q.items.map(i => ({ Product: i.Product, Spec: i.Spec, Qty: i.Qty, Unit: i.Unit, Price: i.Price })) : []; };
    const acc = Q.find(q => q.Status === 'Accepted') || Q.slice().sort((a, b) => String(b.QuoteDate).localeCompare(String(a.QuoteDate)))[0];
    const items = o ? o.items : (acc ? fromQ(acc.QuoteID) : []);
    UI.modal({
      title: o ? `Edit Order ${o.OrderID}` : 'Record Order', wide: true,
      html: `<datalist id="dlModels">${(State.boot.products || []).map(m => `<option value="${esc(m.model)}">`).join('')}</datalist>
        ${o ? '' : '<div class="banner ok">Recording an order marks this lead <b>Won / Converted</b> and keeps it linked to the expo.</div>'}
        <div class="grid4 mt"><div class="fld"><label>From quotation</label><select id="oQ"><option value="">None</option>${Q.map(q => `<option value="${esc(q.QuoteID)}" ${(o ? o.QuoteID : acc?.QuoteID) === q.QuoteID ? 'selected' : ''}>${esc(q.QuoteID)} · ${money(q.Total)} · ${esc(q.Status)}</option>`).join('')}</select></div>
          <div class="fld"><label>Order date</label><input type="date" id="oDate" value="${esc(o ? String(o.OrderDate).slice(0, 10) : ymd(new Date()))}"></div>
          <div class="fld"><label>Order status</label>${selectHtml('s', State.boot.orderStatuses, o ? o.Status : 'Received', { blank: null, attrs: 'id="oSt"' })}</div>
          <div class="fld"><label>ERP / order ref</label><input id="oErp" value="${esc(o ? o.ERPRef : '')}"></div></div>
        ${itemsEditor(items)}
        <div class="grid4 mt"><div class="fld"><label>Order value</label><b id="oVal" class="big-num"></b></div>
          <div class="fld"><label>Advance received</label><input id="oAdv" inputmode="decimal" value="${esc(o ? o.Advance : 0)}"></div>
          <div class="fld"><label>Payment status</label>${selectHtml('p', opts('PaymentStatus'), o ? o.PaymentStatus : '', { blank: '—', attrs: 'id="oPay"' })}</div>
          <div class="fld"><label>Expected delivery</label><input type="date" id="oDel" value="${esc(o ? String(o.ExpectedDelivery).slice(0, 10) : '')}"></div></div>
        <div class="fld"><label>Notes</label><textarea id="oNotes" rows="2">${esc(o ? o.Notes : '')}</textarea></div>`,
      onOpen: b => {
        const calc = () => { $('#oVal').textContent = money(readItems(b).reduce((a, i) => a + num(i.Qty) * num(i.Price), 0), 2); };
        bindItems(b, calc); calc();
        $('#oQ').onchange = () => { const it = fromQ($('#oQ').value); if (it.length) { $('#qItems').innerHTML = $('#qItems .it-head').outerHTML + it.map(itemRow).join(''); calc(); } };
      },
      buttons: [{ label: 'Cancel' }, {
        label: o ? 'Save Changes' : 'Record Order', cls: 'btn-primary', onClick: async () => {
          const items = readItems($('#modalBody'));
          if (!items.length) { UI.toast('Add the ordered products', 'error'); return false; }
          const r = await run(() => API.call('saveOrder', { leadId: L.LeadID, orderId: o ? o.OrderID : '', quoteId: $('#oQ').value, items, orderDate: $('#oDate').value, status: $('#oSt').value,
            erpRef: $('#oErp').value.trim(), advance: $('#oAdv').value, paymentStatus: $('#oPay').value, expectedDelivery: $('#oDel').value, notes: $('#oNotes').value.trim() }), 'Saving order…');
          if (!r) return false;
          UI.toast(`Order ${r.orderId} saved · ${money(r.value, 2)}`, 'success');
          Lead.tab = 'deals'; afterChange();
        }
      }]
    });
  },
  merge() {
    const L = Lead.d.lead;
    UI.modal({
      title: 'Merge Duplicate Leads',
      html: `<p class="muted small">Follow-ups, timeline, products, quotations, orders and assignments of the other lead move into the lead you keep. Empty fields are filled from it. The other lead is archived. This is audit-logged.</p>
        <div class="fld mt"><label>Other Lead ID *</label><input id="mgOther" value="${esc(L.DupOf || (Lead.d.history[0] || {}).id || '')}" placeholder="EXP-000123"></div>
        <div class="fld"><label>Keep</label><select id="mgKeep"><option value="this">This lead (${esc(L.LeadID)})</option><option value="other">The other lead</option></select></div>
        <div class="fld"><label>Reason *</label><input id="mgWhy" placeholder="e.g. same person registered twice"></div>`,
      buttons: [{ label: 'Cancel' }, {
        label: 'Merge', cls: 'btn-primary', onClick: async () => {
          const other = $('#mgOther').value.trim().toUpperCase(), reason = $('#mgWhy').value.trim();
          if (!other || !reason) { UI.toast('Enter the other Lead ID and the reason', 'error'); return false; }
          const keep = $('#mgKeep').value === 'this' ? L.LeadID : other, drop = keep === L.LeadID ? other : L.LeadID;
          const r = await run(() => API.call('mergeLeads', { keepId: keep, dropId: drop, reason }), 'Merging…');
          if (!r) return false;
          UI.toast('Leads merged', 'success');
          App.go('lead/' + encodeURIComponent(keep));
          if (keep === L.LeadID) Lead.reload();
        }
      }]
    });
  },
  async archive() {
    const L = Lead.d.lead, restore = L.Archived === 'Yes';
    const reason = await UI.prompt(restore ? 'Restore lead' : 'Archive lead', 'Reason *', { okLabel: restore ? 'Restore' : 'Archive' });
    if (!reason) return;
    const r = await run(() => API.call('archiveLead', { leadId: L.LeadID, restore, reason }));
    if (r) { UI.toast(restore ? 'Lead restored' : 'Lead archived', 'success'); Lead.reload(); }
  }
};

function printQuote(q, L) {
  const s = State.boot.settings, w = window.open('', '_blank');
  if (!w) return UI.toast('Allow pop-ups to print the quotation', 'warn');
  const m = v => money(v, 2);
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(q.QuoteID)} — ${esc(L.Name)}</title><style>
    body{font-family:Inter,Arial,sans-serif;color:#0f172a;margin:32px;font-size:13px}h1{font-size:22px;margin:0}table{width:100%;border-collapse:collapse;margin-top:18px}
    th,td{border-bottom:1px solid #e5e7eb;padding:8px;text-align:left}th{background:#f5f5ff;font-size:11px;text-transform:uppercase;letter-spacing:.04em}td.r,th.r{text-align:right}
    .top{display:flex;justify-content:space-between;gap:24px;border-bottom:3px solid #635bff;padding-bottom:14px}.muted{color:#64748b}.box{margin-top:16px;display:flex;justify-content:space-between;gap:24px}
    .tot{margin-left:auto;width:300px;margin-top:12px}.tot div{display:flex;justify-content:space-between;padding:4px 0}.tot .g{font-size:16px;font-weight:700;border-top:2px solid #0f172a;margin-top:6px;padding-top:8px}
    .terms{margin-top:24px;white-space:pre-wrap}@media print{body{margin:12mm}}</style></head><body>
    <div class="top"><div><h1>${esc(s.COMPANY_NAME || 'Litpax Technology Pvt. Ltd.')}</h1><div class="muted">${esc(s.COMPANY_ADDRESS || '')}</div><div class="muted">${[s.TOLL_FREE && 'Ph: ' + s.TOLL_FREE, s.COMPANY_EMAIL, s.WEBSITE].filter(Boolean).map(esc).join(' · ')}</div>${s.GSTIN ? `<div class="muted">GSTIN: ${esc(s.GSTIN)}</div>` : ''}</div>
      <div style="text-align:right"><h1>QUOTATION</h1><div><b>${esc(q.QuoteID)}</b></div><div class="muted">Date: ${esc(fmtDate(q.QuoteDate, false))}</div>${q.ValidUntil ? `<div class="muted">Valid until: ${esc(fmtDate(q.ValidUntil, false))}</div>` : ''}</div></div>
    <div class="box"><div><div class="muted">To</div><b>${esc(L.Name)}</b><div>${esc(L.Company || '')}</div><div class="muted">${esc([L.Address, L.City, L.State, L.PinCode].filter(Boolean).join(', '))}</div><div class="muted">${esc(fmtPhone(L.Mobile))}${L.Email ? ' · ' + esc(L.Email) : ''}</div></div></div>
    <table><thead><tr><th>#</th><th>Product</th><th>Specification</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Amount</th></tr></thead><tbody>
    ${q.items.map((i, k) => `<tr><td>${k + 1}</td><td>${esc(i.Product)}</td><td>${esc(i.Spec)}</td><td class="r">${esc(i.Qty)} ${esc(i.Unit)}</td><td class="r">${m(i.Price)}</td><td class="r">${m(i.Amount)}</td></tr>`).join('')}</tbody></table>
    <div class="tot"><div><span>Sub-total</span><span>${m(q.SubTotal)}</span></div>${num(q.Discount) ? `<div><span>Discount</span><span>− ${m(q.Discount)}</span></div>` : ''}<div><span>GST ${esc(q.TaxPct)}%</span><span>${m(q.Tax)}</span></div>${num(q.Freight) ? `<div><span>Freight</span><span>${m(q.Freight)}</span></div>` : ''}<div class="g"><span>Total</span><span>${m(q.Total)}</span></div></div>
    ${q.Notes ? `<div class="terms"><b>Terms & notes</b><br>${esc(q.Notes)}</div>` : ''}
    <p class="muted" style="margin-top:40px">For ${esc(s.COMPANY_NAME || 'Litpax Technology Pvt. Ltd.')}<br><br><br>Authorised Signatory</p>
    <script>window.onload=()=>setTimeout(()=>window.print(),300)<\/script></body></html>`);
  w.document.close();
  API.call('logContact', { leadId: L.LeadID, channel: 'Note', note: 'Quotation ' + q.QuoteID + ' printed / saved as PDF' }).catch(() => {});
}

/* ---------- FOLLOW-UPS PAGE ---------- */
const FU = {
  f: { employeeId: '', priority: '', expoId: '' }, tab: 'overdue', data: null,
  show() {
    const f = this.f;
    $('#view-followups').innerHTML = `<div class="page-head"><div><h2>Follow-ups</h2><p class="muted">Every active lead should have a next action.</p></div></div>
      <div class="filters" id="fuF"><select data-f="expoId">${expoOptions(f.expoId)}</select>${selectHtml('', opts('Temperature'), f.priority, { blank: 'All priorities', attrs: 'data-f="priority"' })}
        ${isMgr() ? `<select data-f="employeeId">${userOptions(f.employeeId, { blank: 'Whole team' })}</select>` : ''}</div>
      <div class="qtabs" id="fuTabs"></div><div id="fuBody"><div class="spin center-spin"></div></div>`;
    $('#fuF').onchange = e => { const el = e.target.closest('[data-f]'); if (el) { this.f[el.dataset.f] = el.value; this.load(); } };
    $('#fuTabs').onclick = e => { const b = e.target.closest('[data-t]'); if (b) { this.tab = b.dataset.t; this.render(); } };
    $('#fuBody').onclick = e => {
      const l = e.target.closest('[data-lead]'); if (l) return App.go('lead/' + encodeURIComponent(l.dataset.lead));
      const s = e.target.closest('[data-sched]'); if (s) return LeadActions.followup(s.dataset.sched, s.dataset.owner);
      const x = e.target.closest('[data-fu]'); if (!x) return;
      const all = [...this.data.overdue, ...this.data.today, ...this.data.upcoming];
      const f = all.find(z => z.id === x.dataset.fu);
      if (x.dataset.op === 'done') LeadActions.complete(f);
      if (x.dataset.op === 'edit') LeadActions.editFu(f);
    };
    this.load();
  },
  async load() {
    try { this.data = await API.call('listFollowUps', this.f); this.render(); Notif.ping(); }
    catch (e) { $('#fuBody').innerHTML = `<div class="card pad">${esc(isNetErr(e) ? 'No connection.' : e.message)} <button class="btn-link" onclick="FU.load()">Retry</button></div>`; }
  },
  render() {
    const d = this.data, T = [['overdue', 'Overdue', d.overdue.length], ['today', 'Due Today', d.today.length], ['upcoming', 'Upcoming', d.upcoming.length], ['completed', 'Completed Today', d.completedToday.length], ['unscheduled', 'No Next Action', d.unscheduled.length]];
    $('#fuTabs').innerHTML = T.map(([k, l, n]) => `<button data-t="${k}" class="${this.tab === k ? 'on' : ''} ${k === 'overdue' && n ? 'bad' : ''}">${l} <i class="cnt">${n}</i></button>`).join('');
    if (this.tab === 'unscheduled') {
      $('#fuBody').innerHTML = d.unscheduled.length ? `<div class="card"><div class="fu-list">${d.unscheduled.map(x => `<div class="fu"><div class="fu-main"><button class="fu-lead" data-lead="${esc(x.id)}"><b>${esc(x.name)}</b> ${prioPill(x.priority)}<small>${esc(x.company || '—')} · ${esc(x.status)} · ${esc(x.owner || 'Unassigned')}</small></button></div>
          <div class="fu-act"><a class="icon-btn sm" href="tel:+${esc(x.mobile)}">${icon('phone')}</a><button class="btn-primary sm" data-sched="${esc(x.id)}" data-owner="${esc(x.ownerId)}">Schedule</button></div></div>`).join('')}</div></div>`
        : emptyState('All active leads have a next action', 'Nice work.');
      return;
    }
    const list = { overdue: d.overdue, today: d.today, upcoming: d.upcoming, completed: d.completedToday }[this.tab];
    $('#fuBody').innerHTML = list.length ? `<div class="card"><div class="fu-list">${list.map(f => fuCard(f, true)).join('')}</div></div>`
      : emptyState(this.tab === 'overdue' ? 'Nothing overdue' : 'Nothing here', this.tab === 'overdue' ? 'All follow-ups are on time.' : 'No follow-ups in this list.');
  }
};

/* ---------- QUOTES & ORDERS PAGE ---------- */
const Deals = {
  kind: 'quotes', f: { status: '', expoId: '' },
  show() {
    $('#view-deals').innerHTML = `<div class="page-head"><div><h2>Quotes & Orders</h2><p class="muted" id="dlSum"></p></div><div class="ph-actions"><button class="btn-ghost" id="dlCsv">Export CSV</button></div></div>
      <div class="qtabs" id="dlTabs"><button data-k="quotes">Quotations</button><button data-k="orders">Orders</button></div>
      <div class="filters" id="dlF"><select data-f="expoId">${expoOptions(this.f.expoId)}</select><select data-f="status" id="dlSt"></select></div><div id="dlBody"><div class="spin center-spin"></div></div>`;
    $('#dlTabs').onclick = e => { const b = e.target.closest('[data-k]'); if (b) { this.kind = b.dataset.k; this.f.status = ''; this.load(); } };
    $('#dlF').onchange = e => { const el = e.target.closest('[data-f]'); if (el) { this.f[el.dataset.f] = el.value; this.load(); } };
    $('#dlBody').onclick = e => { const r = e.target.closest('[data-lead]'); if (r) App.go('lead/' + encodeURIComponent(r.dataset.lead)); };
    $('#dlCsv').onclick = () => this.csv();
    this.load();
  },
  async load() {
    $$('#dlTabs button').forEach(b => b.classList.toggle('on', b.dataset.k === this.kind));
    $('#dlSt').innerHTML = `<option value="">All statuses</option>` + (this.kind === 'quotes' ? State.boot.quoteStatuses : State.boot.orderStatuses).map(s => `<option ${s === this.f.status ? 'selected' : ''}>${esc(s)}</option>`).join('');
    try { this.rows = (await API.call('listDeals', Object.assign({ kind: this.kind }, this.f))).rows; this.render(); }
    catch (e) { $('#dlBody').innerHTML = `<div class="card pad">${esc(e.message)}</div>`; }
  },
  render() {
    const R = this.rows, q = this.kind === 'quotes';
    const total = R.filter(x => q || x.Status !== 'Cancelled').reduce((a, x) => a + num(q ? x.Total : x.Value), 0);
    $('#dlSum').textContent = `${R.length} ${q ? 'quotations' : 'orders'} · ${money(total)}`;
    $('#dlBody').innerHTML = R.length ? `<div class="card table-wrap"><table class="tbl hover"><thead><tr>${q
      ? '<th>Quote</th><th>Customer</th><th>Date</th><th>Valid Until</th><th class="r">Total</th><th>Status</th><th>Sent</th><th>Owner</th>'
      : '<th>Order</th><th>Customer</th><th>Date</th><th class="r">Value</th><th class="r">Advance</th><th>Payment</th><th>Status</th><th>Delivery</th><th>ERP Ref</th><th>Owner</th>'}</tr></thead><tbody>${R.map(x => q
      ? `<tr data-lead="${esc(x.LeadID)}"><td><b>${esc(x.QuoteID)}</b></td><td>${esc(x.Name)}<br><small>${esc(x.Company)}</small></td><td>${esc(fmtDate(x.QuoteDate, false))}</td><td>${esc(fmtDate(x.ValidUntil, false))}</td><td class="r"><b>${money(x.Total)}</b></td><td><span class="pill qs-${esc(String(x.Status).toLowerCase().replace(/\s/g, ''))}">${esc(x.Status)}</span></td><td><small>${esc(fmtDate(x.SentDate, false))} ${esc(x.SentChannel)}</small></td><td>${esc(x.Owner)}</td></tr>`
      : `<tr data-lead="${esc(x.LeadID)}"><td><b>${esc(x.OrderID)}</b></td><td>${esc(x.Name)}<br><small>${esc(x.Company)}</small></td><td>${esc(fmtDate(x.OrderDate, false))}</td><td class="r"><b>${money(x.Value)}</b></td><td class="r">${money(x.Advance)}</td><td>${esc(x.PaymentStatus)}</td><td><span class="pill ${x.Status === 'Cancelled' ? 'bad' : x.Status === 'Completed' ? 'ok' : ''}">${esc(x.Status)}</span></td><td>${esc(fmtDate(x.ExpectedDelivery, false))}</td><td>${esc(x.ERPRef)}</td><td>${esc(x.Owner)}</td></tr>`).join('')}</tbody></table></div>`
      : emptyState(q ? 'No quotations' : 'No orders', 'Create them from a lead’s Quotes & Orders tab.', '📄');
  },
  csv() {
    if (!this.rows || !this.rows.length) return UI.toast('Nothing to export', 'warn');
    const H = Object.keys(this.rows[0]);
    csvDownload(`Litpax ${this.kind} ${ymd(new Date())}`, H, this.rows.map(r => H.map(h => r[h])));
    if (isMgr()) API.call('logExport', { what: this.kind, summary: this.rows.length + ' rows' }).catch(() => {});
  }
};

/* ---------- EXPOS ---------- */
const Expos = {
  async show(id) {
    const v = $('#view-expos');
    v.innerHTML = '<div class="spin center-spin"></div>';
    if (id) return this.detail(id);
    const r = await run(() => API.call('expoList'), 'Loading expos…');
    if (!r) return;
    const order = { Active: 0, Planned: 1, Completed: 2, Archived: 3 };
    const list = r.expos.sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9) || String(b.start).localeCompare(String(a.start)));
    v.innerHTML = `<div class="page-head"><div><h2>Expos & Events</h2><p class="muted">${list.length} events</p></div>${State.user.role === 'Admin' ? '<div class="ph-actions"><button class="btn-ghost" onclick="Admin.tab=\'Expos\';App.go(\'admin\')">Add / Edit Expos</button></div>' : ''}</div>
      ${list.length ? `<div class="expo-grid">${list.map(e => `<a class="card expo-card" href="#/expos/${encodeURIComponent(e.id)}">
        <div class="ec-top"><b>${esc(e.name)}</b><span class="pill ${e.status === 'Active' ? 'ok' : e.status === 'Completed' ? 'soft' : ''}">${esc(e.status)}</span></div>
        <small class="muted">${esc([e.venue, e.city].filter(Boolean).join(', ') || '—')}${e.start ? ' · ' + esc(fmtDate(e.start, false)) : ''}${e.end ? ' – ' + esc(fmtDate(e.end, false)) : ''}</small>
        <div class="progress"><i style="width:${e.target ? Math.min(100, e.leads / e.target * 100) : 0}%"></i></div>
        <div class="ec-stats"><span><b>${e.leads}</b>${e.target ? ' / ' + e.target : ''} leads</span><span><b>${e.hot}</b> hot</span><span><b>${e.won}</b> won</span><span><b>${money(e.expenses)}</b> spent</span></div></a>`).join('')}</div>`
      : emptyState('No expos yet', 'Add expos under Administration → Expos.', '🏛')}`;
  },
  async detail(id) {
    const r = await run(() => API.call('expoDetail', { expoId: id }), 'Loading expo…');
    if (!r) return;
    this.d = r;
    const e = r.expo, a = r.analytics, k = a.kpi, p = (a.expoPerf || [])[0] || {};
    const reg = State.boot.settings.REGISTER_URL ? State.boot.settings.REGISTER_URL + (State.boot.settings.REGISTER_URL.includes('?') ? '&' : '?') + 'e=' + encodeURIComponent(e.id) : '';
    $('#tbTitle').textContent = e.name;
    $('#view-expos').innerHTML = `<div class="page-head"><div><a href="#/expos" class="btn-link">‹ All expos</a><h2>${esc(e.name)}</h2>
        <p class="muted">${esc([e.venue, e.city, e.country].filter(Boolean).join(', '))}${e.stall ? ' · Stall ' + esc(e.stall) : ''}${e.start ? ' · ' + esc(fmtDate(e.start, false)) + (e.end ? ' – ' + esc(fmtDate(e.end, false)) : '') : ''} · ${esc(e.status)}</p></div>
        <div class="ph-actions"><button class="btn-ghost" onclick="Leads.preset({expoId:'${esc(e.id)}'})">View Leads</button></div></div>
      <div class="kpis">
        <div class="kpi"><small>Leads</small><b>${k.total}${e.target ? `<span class="of"> / ${e.target}</span>` : ''}</b><span>${e.target ? Math.round(k.total / e.target * 100) + '% of target' : 'no target set'}</span></div>
        <div class="kpi k-hot"><small>Hot</small><b>${k.hot}</b><span>Warm ${k.warm} · Cold ${k.cold}</span></div>
        <div class="kpi"><small>Quotations</small><b>${k.quotesSent}</b><span>${money(k.quoteValue)}</span></div>
        <div class="kpi k-ok"><small>Won Orders</small><b>${k.won}</b><span>${money(k.orderValue)}</span></div>
        <div class="kpi"><small>Open Pipeline</small><b>${money(p.pipeline || 0)}</b><span>not confirmed revenue</span></div>
        <div class="kpi"><small>Expenses</small><b>${money(p.expenses || 0)}</b><span>${e.budget ? 'budget ' + money(e.budget) : 'no budget set'}</span></div>
        <div class="kpi"><small>Cost per Lead</small><b>${money(p.cpl || 0)}</b><span>per hot lead ${money(p.cphl || 0)}</span></div>
        <div class="kpi"><small>Conversion</small><b>${p.conv || 0}%</b><span>${e.gp !== '' && e.gp != null ? 'Realized GP ' + money(e.gp) : 'GP not entered'}</span></div>
      </div>
      <div class="dash-grid">
        <div class="card panel"><div class="panel-head"><h3>Visitor QR Registration</h3></div>
          ${reg ? `<div class="qr-box"><div id="qrCode"></div><div><p class="small muted">Print this QR at the stall. Visitors register themselves — no app needed.</p><input readonly value="${esc(reg)}" id="qrUrl" class="mono">
            <div class="btn-row"><button class="btn-ghost sm" id="qrCopy">Copy link</button><button class="btn-ghost sm" id="qrDl">Download QR</button><a class="btn-ghost sm" href="${esc(reg)}" target="_blank" rel="noopener">Open form</a></div></div></div>`
            : '<p class="muted small">Set <b>REGISTER_URL</b> in Administration → Settings to the address of the register page (e.g. https://…/register/).</p>'}</div>
        <div class="card panel"><div class="panel-head"><h3>Team</h3></div>
          <p><small class="muted">Expo manager</small><br><b>${esc(r.manager || 'Not set')}</b></p>
          <div class="chips mt">${r.team.length ? r.team.map(t => `<span class="chip static">${esc(t.name)}</span>`).join('') : '<span class="muted small">No team roster set</span>'}</div></div>
        <div class="card panel"><div class="panel-head"><h3>Lead Funnel</h3></div>${bars(a.funnel, { max: Math.max(1, k.total) })}</div>
        <div class="card panel"><div class="panel-head"><h3>Customer Type</h3></div>${bars(a.byType)}</div>
        <div class="card panel"><div class="panel-head"><h3>Product Interest</h3></div>${bars(a.byProduct)}</div>
        <div class="card panel"><div class="panel-head"><h3>Leads by Employee</h3></div>${bars(a.byOwner)}</div>
        <div class="card panel span3"><div class="panel-head"><h3>Expenses</h3><span class="muted small">Total ${money(p.expenses || 0)}</span></div>
          <form class="exp-form" id="expForm"><div class="fld"><label>Category *</label>${selectHtml('category', opts('ExpenseCategory'), '', { req: true })}</div>
            <div class="fld"><label>Amount *</label><input name="amount" inputmode="decimal" data-req="1"></div><div class="fld"><label>Date</label><input type="date" name="date" value="${ymd(new Date())}"></div>
            <div class="fld"><label>Notes</label><input name="notes"></div><div class="fld"><label>Bill / proof link</label><input name="proofUrl" placeholder="https://…"></div><button class="btn-primary" type="submit">Add</button></form>
          ${r.expenses.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Category</th><th class="r">Amount</th><th>Notes</th><th>Proof</th><th>Added by</th><th></th></tr></thead><tbody>${r.expenses.map(x => `<tr><td>${esc(fmtDate(x.date, false))}</td><td>${esc(x.category)}</td><td class="r">${money(x.amount, 2)}</td><td>${esc(x.notes)}</td><td>${safeUrl(x.proof) ? `<a href="${esc(x.proof)}" target="_blank" rel="noopener">Open</a>` : ''}</td><td>${esc(x.by)}</td><td><button class="x-del" data-del="${esc(x.id)}" title="Delete">×</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted small empty-mini">No expenses recorded.</p>'}</div>
      </div>`;
    if (reg) this.qr(reg);
    $('#expForm').onsubmit = async ev => {
      ev.preventDefault();
      const miss = UI.missing(ev.target); if (miss) return UI.toast(miss, 'error');
      const d = UI.formData(ev.target);
      const ok = await run(() => API.call('saveExpense', Object.assign({ expoId: e.id }, d)), 'Saving…');
      if (ok) { UI.toast('Expense added', 'success'); this.detail(id); }
    };
    $('#view-expos').onclick = async ev => {
      const del = ev.target.closest('[data-del]');
      if (del && await UI.confirm('Delete expense?', '<p>It will be removed from ROI. This is audit-logged.</p>', 'Delete')) {
        if (await run(() => API.call('deleteExpense', { expenseId: del.dataset.del }))) this.detail(id);
      }
      if (ev.target.closest('#qrCopy')) { navigator.clipboard?.writeText($('#qrUrl').value); UI.toast('Link copied', 'success'); }
      if (ev.target.closest('#qrDl')) { const c = $('#qrCode canvas'), im = $('#qrCode img'); const a = document.createElement('a'); a.href = c ? c.toDataURL('image/png') : im?.src; a.download = `QR ${e.name}.png`; a.click(); }
    };
  },
  qr(text) {
    const draw = () => { $('#qrCode').innerHTML = ''; new QRCode($('#qrCode'), { text, width: 180, height: 180, correctLevel: QRCode.CorrectLevel.M }); };
    if (window.QRCode) return draw();
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
    s.onload = draw; s.onerror = () => { $('#qrCode').innerHTML = '<p class="muted small">QR library could not load — use the link.</p>'; };
    document.head.appendChild(s);
  }
};

/* ---------- REPORTS ---------- */
const Reports = {
  f: { range: '30', expoId: '', ownerId: '', source: '', leadType: '', priority: '', product: '' },
  show() {
    const f = this.f;
    $('#view-reports').innerHTML = `<div class="page-head"><div><h2>Reports</h2><p class="muted">Pipeline value is not confirmed revenue; only won orders are.</p></div><div class="ph-actions"><button class="btn-ghost" onclick="window.print()">Print / PDF</button></div></div>
      ${filterBar('rpF', f, { more: `${selectHtml('', opts('Source'), f.source, { blank: 'All sources', attrs: 'data-f="source"' })}${selectHtml('', opts('LeadType'), f.leadType, { blank: 'All customer types', attrs: 'data-f="leadType"' })}${selectHtml('', opts('Temperature'), f.priority, { blank: 'All priorities', attrs: 'data-f="priority"' })}${selectHtml('', opts('Interest'), f.product, { blank: 'All products', attrs: 'data-f="product"' })}` })}
      <div id="rpBody"><div class="spin center-spin"></div></div>`;
    bindFilterBar('rpF', f, () => this.load());
    $('#rpBody').onclick = e => { const b = e.target.closest('[data-csv]'); if (b) this.csv(b.dataset.csv); };
    this.load();
  },
  async load() {
    try { this.d = await API.call('analytics', Object.assign({ reports: true, skipRecent: true }, this.f, rangeToDates(this.f)), { timeout: 90000 }); this.render(); }
    catch (e) { $('#rpBody').innerHTML = `<div class="card pad">${esc(e.message)}</div>`; }
  },
  T: {},
  table(key, title, cols, rows) {
    this.T[key] = { title, cols, rows };
    return `<div class="card panel span3 rp"><div class="panel-head"><h3>${esc(title)}</h3><button class="btn-link" data-csv="${key}">CSV</button></div>
      ${rows.length ? `<div class="table-wrap"><table class="tbl"><thead><tr>${cols.map(c => `<th class="${c[2] || ''}">${esc(c[0])}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${cols.map(c => `<td class="${c[2] || ''}">${c[3] ? c[3](r[c[1]], r) : esc(r[c[1]])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '<p class="muted small empty-mini">No data for these filters.</p>'}</div>`;
  },
  render() {
    const d = this.d, k = d.kpi, M = v => money(v), P = v => v + '%';
    this.T = {};
    const ct = d.byType.map(x => ({ k: x.k, v: x.v }));
    $('#rpBody').innerHTML = `
      <div class="kpis">${[['Leads', k.total], ['Hot', k.hot], ['Quotations sent', k.quotesSent], ['Won', k.won], ['Order value', M(k.orderValue)], ['Pipeline', M(k.pipeline)], ['Conversion', P(k.conversion)], ['Lost', k.lost], ['Overdue follow-ups', k.overdue]]
        .map(([l, v]) => `<div class="kpi"><small>${l}</small><b>${v}</b></div>`).join('')}</div>
      <div class="dash-grid">
        <div class="card panel"><div class="panel-head"><h3>Lead Funnel</h3></div>${bars(d.funnel, { max: Math.max(1, k.total), limit: 12 })}</div>
        <div class="card panel"><div class="panel-head"><h3>Lost Reasons</h3></div>${bars(d.lostReasons)}</div>
        <div class="card panel"><div class="panel-head"><h3>Customer Type</h3></div>${bars(ct)}</div>
        ${this.table('expo', 'Expo Performance & ROI', [['Expo', 'name'], ['Leads', 'leads', 'r'], ['Target', 'target', 'r'], ['Hot', 'hot', 'r'], ['Quotes', 'quotes', 'r'], ['Won', 'won', 'r'], ['Order value', 'value', 'r', M], ['Pipeline', 'pipeline', 'r', M], ['Expenses', 'expenses', 'r', M], ['Cost / lead', 'cpl', 'r', M], ['Cost / hot lead', 'cphl', 'r', M], ['Conversion', 'conv', 'r', P], ['Realized GP', 'gp', 'r', v => v === '' || v == null ? '—' : M(v)]], d.expoPerf || [])}
        ${this.table('emp', 'Employee Performance', [['Employee', 'name'], ['Captured', 'captured', 'r'], ['Assigned', 'assigned', 'r'], ['Contacted', 'contacted', 'r'], ['Follow-ups done', 'fuDone', 'r'], ['Overdue', 'fuOverdue', 'r', v => v ? `<b class="od-text">${v}</b>` : 0], ['Quotes', 'quotes', 'r'], ['Won', 'won', 'r'], ['Lost', 'lost', 'r'], ['Order value', 'value', 'r', M]], d.employeePerf || [])}
        ${this.table('comp', 'Follow-up Compliance', [['Employee', 'name'], ['Total', 'total', 'r'], ['Completed', 'done', 'r'], ['On time', 'onTime', 'r'], ['Late', 'late', 'r'], ['Overdue now', 'overdue', 'r'], ['Cancelled', 'cancelled', 'r'], ['On-time rate', 'rate', 'r', P]], d.compliance || [])}
        ${this.table('prod', 'Product Interest & Demand', [['Product category', 'k'], ['Leads', 'leads', 'r'], ['Hot', 'hot', 'r'], ['Won', 'won', 'r'], ['Quantity asked', 'qty', 'r']], d.productDemand || [])}
        ${this.table('src', 'Revenue & Conversion by Source', [['Source', 'k'], ['Leads', 'leads', 'r'], ['Won', 'won', 'r'], ['Order value', 'value', 'r', M]], d.revenueBySource || [])}
        ${this.table('geo', 'Geographical Leads', [['City, State', 'k'], ['Leads', 'v', 'r']], d.geo || [])}
        ${this.table('lostEmp', 'Lost Leads by Employee', [['Employee', 'k'], ['Lost', 'v', 'r']], d.lostBy?.employee || [])}
        ${this.table('lostProd', 'Lost Leads by Product', [['Product', 'k'], ['Lost', 'v', 'r']], d.lostBy?.product || [])}
        ${this.table('lostExpo', 'Lost Leads by Expo', [['Expo', 'k'], ['Lost', 'v', 'r']], d.lostBy?.expo || [])}
      </div>`;
  },
  csv(key) {
    const t = this.T[key]; if (!t) return;
    csvDownload(`${t.title} ${ymd(new Date())}`, t.cols.map(c => c[0]), t.rows.map(r => t.cols.map(c => r[c[1]])));
    API.call('logExport', { what: 'Report: ' + t.title, summary: t.rows.length + ' rows · ' + JSON.stringify(this.f) }).catch(() => {});
  }
};

/* ---------- ADMINISTRATION ---------- */
const Admin = {
  tab: 'Users', page: 1,
  TABS: ['Users', 'Expos', 'Products', 'Options', 'Statuses', 'ScoreRules', 'Templates', 'Settings', 'Import', 'Audit Log'],
  HINTS: {
        Users: 'Pick the employee by EmpID — name, phone, email and active status come from the Common Employees sheet. Give each person a CRM role and a unique 4-digit PIN. Phone / Email here are only needed if they are blank in the Employees sheet (Email is used for the daily follow-up digest). AutoAssign = Yes puts the person in round-robin when AUTO_ASSIGN = roundrobin. An employee marked inactive in the Employees sheet cannot log in.',
    Expos: 'Active = Yes shows the expo in Add Lead and the WhatsApp Desk. ManagerID = a UserID. Team = UserIDs separated by commas. Status: Planned, Active, Completed or Archived. LeadTarget and Budget are numbers. RealizedGP is optional (from finance).',
    Products: 'Litpax product catalogue. Category should match an "Interest" option. Price is used to pre-fill quotations. Active = Yes / No.',
    Options: 'Dropdown lists. Types: LeadType (customer type), Interest (product category), Temperature, Language, Source, Industry, Designation, ContactMethod, ReqType, Timeline, FollowUpType, Outcome, LostReason, ExpenseCategory, PaymentStatus, Unit. Order controls the display order.',
    Statuses: 'Sales pipeline. Kind must be: new (first status), open, won, lost or hold. Order sets the funnel sequence. Lost needs a reason, Hold needs a follow-up date, Won needs an order (or a manager override).',
    ScoreRules: 'Lead score rules. Field = a lead field (Timeline, DecisionMaker, QuoteReq, SampleReq, LeadType, ReqType, Industry…) or a computed one (HasQuantity, HasBudget, HasEmail, HasCompany). Value = the value to match. Score ≥ HOT_SCORE suggests Hot, ≥ WARM_SCORE suggests Warm.',
    Templates: 'WhatsApp welcome message. LeadType = a customer type or "Default". Placeholders: {Name} {FirstName} {Company} {Expo} {City} {Link} {Website} {Catalogue} {Phone}. *stars* = bold. Lines with an empty placeholder are skipped.',
    Settings: 'WELCOME_URL / REGISTER_URL / APP_URL = your GitHub Pages addresses. AUTO_ASSIGN = off or roundrobin. HOT_SLA_HOURS = hours before an untouched hot lead alerts managers. FOLLOWUP_MSG placeholders: {Name} {FirstName} {Me} {Product} {Company}.'
  },
  show() {
    $('#view-admin').innerHTML = `<div class="tabs" id="admTabs">${this.TABS.map(t => `<button data-t="${t}" class="${t === this.tab ? 'on' : ''}">${t === 'ScoreRules' ? 'Score Rules' : t}</button>`).join('')}</div><div id="admBody"></div>`;
    $('#admTabs').onclick = e => { const b = e.target.closest('[data-t]'); if (b) { this.tab = b.dataset.t; this.page = 1; this.show(); } };
    if (this.tab === 'Import') return this.importView();
    if (this.tab === 'Audit Log') return this.auditView();
    this.loadCfg(this.tab);
  },
  async loadCfg(name) {
    const r = await run(() => Promise.all([API.call('getConfig', { name }), name === 'Users' ? API.call('employees', { fresh: true }) : null]), 'Loading…');
    if (!r) return;
    this.emp = r[1] ? r[1].employees : null;
    this.cfg = { name, headers: r[0].headers, rows: r[0].rows };
    $('#admBody').innerHTML = `<p class="hint">${esc(this.HINTS[name] || '')}</p><div class="card table-wrap"><table class="tbl cfg" id="cfgTable"></table></div>
      <div class="form-actions"><button class="btn-ghost" id="btnAddRow">＋ Add Row</button><button class="btn-primary" id="btnSaveCfg">Save Changes</button></div>`;
    this.renderCfg();
    $('#btnAddRow').onclick = () => { this.collect(); this.cfg.rows.push(this.cfg.headers.map(() => '')); this.renderCfg(); const f = $('#cfgTable tbody tr:last-child [data-c="0"]'); if (f) f.focus(); };
    $('#btnSaveCfg').onclick = () => this.saveCfg();
$('#cfgTable').onclick = e => { const b = e.target.closest('[data-del]'); if (!b) return; this.collect(); this.cfg.rows.splice(Number(b.dataset.del), 1); this.renderCfg(); };
    if (name === 'Users') $('#cfgTable').oninput = e => {
      if (e.target.dataset.c !== '0') return;
      const emp = (this.emp || []).find(x => x.id === e.target.value.trim()), tr = e.target.closest('tr');
      $('[data-c="1"]', tr).value = emp ? emp.name : '';
      $('.emp-info', tr).innerHTML = emp ? this.empInfo(emp) : (e.target.value.trim() ? '<span class="od-text">Not in Employees sheet</span>' : '');
    };
  },
  empInfo(e) { return `${esc(e.dept || '—')}${e.desig ? ' · ' + esc(e.desig) : ''}${e.active ? '' : ' · <span class="od-text">inactive</span>'}`; },
  renderUsers() {
    const { headers, rows } = this.cfg, E = this.emp || [];
    const yn = (j, v) => `<select data-c="${j}">${['Yes', 'No'].map(o => `<option ${String(v || (j === 4 ? 'Yes' : 'No')).toLowerCase() === o.toLowerCase() ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
    const roles = ['Admin', 'Manager', 'Sales', 'Collector', 'Desk'];
    const cell = (h, v, j) => ({
      UserID: `<input data-c="0" value="${esc(v)}" list="dlEmp" placeholder="EmpID" class="emp-id">`,
      Name: `<input data-c="1" value="${esc(v)}" readonly tabindex="-1" class="ro">`,
      PIN: `<input data-c="2" value="${esc(v)}" inputmode="numeric" maxlength="4" class="pin-in">`,
      Role: `<select data-c="3"><option value="">Role…</option>${roles.map(o => `<option value="${o}" ${String(v) === o || (ROLE_LABEL[o] === v) || ({ Capture: 'Collector', Sender: 'Desk' }[v] === o) ? 'selected' : ''}>${esc(ROLE_LABEL[o])}</option>`).join('')}</select>`,
      Active: yn(4, v), AutoAssign: yn(7, v),
      Phone: `<input data-c="5" value="${esc(v)}" placeholder="from Employees sheet">`,
      Email: `<input data-c="6" value="${esc(v)}" placeholder="from Employees sheet">`
    }[h]);
    $('#cfgTable').innerHTML = `<datalist id="dlEmp">${E.map(e => `<option value="${esc(e.id)}">${esc(e.name)}${e.dept ? ' · ' + esc(e.dept) : ''}${e.active ? '' : ' (inactive)'}</option>`).join('')}</datalist>
      <thead><tr><th>EmpID</th><th>Name</th><th>Department</th><th>PIN</th><th>CRM Role</th><th>Active</th><th>Phone</th><th>Email</th><th>AutoAssign</th><th></th></tr></thead>
      <tbody>${rows.map((r, i) => { const e = E.find(x => x.id === String(r[0]).trim()); return `<tr>${['UserID', 'Name'].map(h => `<td>${cell(h, r[headers.indexOf(h)])}</td>`).join('')}
        <td class="emp-info small">${e ? this.empInfo(e) : (r[0] ? '<span class="od-text">Not in Employees sheet</span>' : '')}</td>
        ${['PIN', 'Role', 'Active', 'Phone', 'Email', 'AutoAssign'].map(h => `<td>${cell(h, r[headers.indexOf(h)])}</td>`).join('')}
        <td><button class="x-del" data-del="${i}" title="Remove from CRM">×</button></td></tr>`; }).join('')}</tbody>`;
    if (!this.emp) $('#cfgTable').insertAdjacentHTML('beforebegin', '<div class="banner warn">Common Employees sheet could not be read — check EMP_SHEET_ID in Settings and that the script owner can open that sheet.</div>');
  },
  renderCfg() {
    if (this.cfg.name === 'Users') return this.renderUsers();
    const { headers, rows, name } = this.cfg;
    const cell = (h, v, j) => (name === 'Templates' && h === 'Message') ? `<textarea data-c="${j}" rows="8">${esc(v)}</textarea>` : `<input data-c="${j}" value="${esc(v)}">`;
    $('#cfgTable').innerHTML = `<thead><tr>${headers.map(h => `<th>${esc(h)}</th>`).join('')}<th></th></tr></thead><tbody>${rows.map((r, i) => `<tr>${headers.map((h, j) => `<td>${cell(h, r[j], j)}</td>`).join('')}<td><button class="x-del" data-del="${i}" title="Delete row">×</button></td></tr>`).join('')}</tbody>`;
  },
  collect() { this.cfg.rows = $$('#cfgTable tbody tr').map(tr => this.cfg.headers.map((_, j) => $(`[data-c="${j}"]`, tr).value)); },
  async saveCfg() {
    this.collect();
    const ok = await run(() => API.call('saveConfig', { name: this.cfg.name, rows: this.cfg.rows.filter(r => r.some(v => String(v).trim() !== '')) }), 'Saving…');
    if (!ok) return;
    UI.toast(`${this.cfg.name} saved ✓`, 'success');
    await App.refreshBoot();
    if (App.allowed.includes('add')) Capture.init();
    if (Sender.bound) Sender.filters();
    this.loadCfg(this.cfg.name);
  },
  importView() {
    const cols = ['Name', 'Mobile', 'Email', 'Company', 'City', 'State', 'CustomerType', 'Source', 'ExpoID', 'Priority', 'Product', 'Notes'];
    $('#admBody').innerHTML = `<div class="card pad"><h3>Bulk Import Leads</h3>
      <p class="muted small mt">Paste CSV (first row = headers) or choose a .csv file. Columns: <code>${cols.join(', ')}</code>. Name and Mobile are required. Duplicates (same mobile / email) are skipped. Maximum 500 rows per import.</p>
      <div class="btn-row mt"><input type="file" accept=".csv,text/csv" id="impFile"><button class="btn-ghost sm" id="impTpl">Download template</button></div>
      <textarea id="impText" rows="10" class="mono mt" placeholder="${cols.join(',')}"></textarea>
      <p class="muted small" id="impInfo"></p>
      <div class="form-actions"><button class="btn-primary" id="impGo">Import</button></div><div id="impRes"></div></div>`;
    $('#impTpl').onclick = () => csvDownload('Lead import template', cols, [['Rahul Sharma', '9876543210', 'rahul@example.com', 'Sharma Motors', 'Rohtak', 'Haryana', 'Dealer', 'Referral', '', 'Warm', '3W / E-Rickshaw', 'Wants 50 packs/month']]);
    $('#impFile').onchange = async e => { const f = e.target.files[0]; if (f) { $('#impText').value = await f.text(); this.preview(); } };
    $('#impText').oninput = () => this.preview();
    $('#impGo').onclick = async () => {
      const rows = this.parse();
      if (!rows.length) return UI.toast('Nothing to import', 'error');
      if (!await UI.confirm('Import leads', `<p>Import <b>${rows.length}</b> rows? Duplicates will be skipped.</p>`, 'Import')) return;
      const r = await run(() => API.call('importLeads', { rows }, { timeout: 300000 }), 'Importing…');
      if (!r) return;
      $('#impRes').innerHTML = `<div class="banner ok mt">${r.created} lead(s) created · ${r.skipped.length} skipped</div>${r.skipped.length ? `<ul class="small mt">${r.skipped.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}`;
    };
  },
  parse() {
    const text = $('#impText').value.trim();
    if (!text) return [];
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
      else if (c === '"') q = true;
      else if (c === ',' || c === '\t') { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
      else cur += c;
    }
    row.push(cur); rows.push(row);
    const H = rows.shift().map(h => h.trim().replace(/^﻿/, ''));
    return rows.filter(r => r.some(v => v.trim())).map(r => { const o = {}; H.forEach((h, i) => o[h] = (r[i] || '').trim()); return o; }).slice(0, 500);
  },
  preview() { const n = this.parse().length; $('#impInfo').textContent = n ? `${n} row(s) ready to import` : ''; },
  async auditView() {
    $('#admBody').innerHTML = `<div class="filters"><input id="auQ" placeholder="Search user, action, record…" value="${esc(this.auQ || '')}"><button class="btn-ghost" id="auGo">Search</button></div><div id="auList"><div class="spin center-spin"></div></div><div class="pager" id="auPager"></div>`;
    $('#auGo').onclick = () => { this.auQ = $('#auQ').value.trim(); this.page = 1; this.auditLoad(); };
    $('#auQ').onkeydown = e => { if (e.key === 'Enter') $('#auGo').click(); };
    $('#auPager').onclick = e => { const b = e.target.closest('[data-p]'); if (b && !b.disabled) { this.page = Number(b.dataset.p); this.auditLoad(); } };
    this.auditLoad();
  },
  async auditLoad() {
    try {
      const r = await API.call('auditLog', { q: this.auQ || '', page: this.page });
      $('#auList').innerHTML = `<div class="card table-wrap"><table class="tbl"><thead><tr><th>When</th><th>User</th><th>Action</th><th>Entity</th><th>Record</th><th>Summary</th></tr></thead><tbody>${r.rows.map(a => `<tr><td class="nowrap">${esc(fmtDate(a.at))}</td><td>${esc(a.user)}</td><td><b>${esc(a.action)}</b></td><td>${esc(a.entity)}</td><td>${/^[A-Z]{2,6}-\d{6}$/.test(a.id) ? `<a href="#/lead/${encodeURIComponent(a.id)}">${esc(a.id)}</a>` : esc(a.id)}</td><td><small>${esc(a.summary)}</small></td></tr>`).join('') || '<tr><td colspan="6" class="muted center">No entries</td></tr>'}</tbody></table></div>`;
      const pages = Math.max(1, Math.ceil(r.total / r.pageSize));
      $('#auPager').innerHTML = `<span>${r.total} entries</span>` + (pages > 1 ? `<button class="btn-ghost sm" data-p="${this.page - 1}" ${this.page <= 1 ? 'disabled' : ''}>‹ Prev</button><span>Page ${this.page} / ${pages}</span><button class="btn-ghost sm" data-p="${this.page + 1}" ${this.page >= pages ? 'disabled' : ''}>Next ›</button>` : '');
    } catch (e) { $('#auList').innerHTML = `<div class="card pad">${esc(e.message)}</div>`; }
  }
};

/* ---------- BOOT ---------- */
document.addEventListener('DOMContentLoaded', async () => {
  Auth.initLogin();
  Notif.bind();
  $('#btnLogout').onclick = () => Auth.logout();
  $('#modalClose').onclick = () => $('#modal').classList.add('hidden');
  $('#modal').addEventListener('mousedown', e => { if (e.target.id === 'modal') $('#modal').classList.add('hidden'); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { $('#modal').classList.add('hidden'); Notif.close(); } });
  $('#queueBadge').onclick = () => Queue.showList();
  window.addEventListener('hashchange', () => App.route());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { Notif.ping(); Queue.flush(); SnapQ.flush(); } });

  const net = () => {
    $('#netDot').classList.toggle('off', !navigator.onLine);
    $('#netDot').title = navigator.onLine ? 'Online' : 'Offline — leads are saved on this phone';
    if (navigator.onLine) { Queue.flush(); SnapQ.flush(); }
    SnapQ.render();
  };
  window.addEventListener('online', net);
  window.addEventListener('offline', net);
  net();
  setInterval(() => { Queue.flush(); SnapQ.flush(); }, 20000);
  Queue.badge();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

  const s = LS.get('session');
  if (s && s.token) {
    State.token = s.token; State.user = s.user;
    try { await App.start(); Queue.flush(); SnapQ.flush(); }
    catch (e) { Auth.logout(isNetErr(e) ? '' : e.message); }
  }
});
