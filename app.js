/* Litpax Expo Connect — app.js */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const State = { token: null, user: null, boot: null, view: null };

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

/* ---------- HELPERS ---------- */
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
function buildMessage(lead, lang) {
  const T = State.boot.templates || [];
  const tpl = T.find(t => t.LeadType === lead.leadType && t.Language === lang)
           || T.find(t => t.LeadType === 'Default' && t.Language === lang)
           || T.find(t => t.LeadType === 'Default') || { Message: '' };
  const s = State.boot.settings;
  const link = s.WELCOME_URL ? s.WELCOME_URL + (s.WELCOME_URL.includes('?') ? '&' : '?') + 'id=' + lead.id : '';
  const map = {
    Name: lead.name, FirstName: (lead.name || '').split(' ')[0], Company: lead.company || 'your company',
    Expo: lead.expo, City: lead.city || 'your city', Link: link, Website: s.WEBSITE, Catalogue: s.CATALOGUE_URL,
    Phone: s.TOLL_FREE, CapturedBy: lead.capturedBy
  };
  return String(tpl.Message)
    .split('\n')
    .filter(line => [...line.matchAll(/\{(\w+)\}/g)].every(m => !(m[1] in map) || String(map[m[1]] || '').trim() !== ''))
    .map(line => line.replace(/\{(\w+)\}/g, (m, k) => (k in map ? map[k] : m)))
    .join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
function waUrl(phone, text) {
  const t = encodeURIComponent(text);
  return State.boot.settings.WA_MODE === 'app'
    ? `https://wa.me/${phone}?text=${t}`
    : `https://web.whatsapp.com/send?phone=${phone}&text=${t}`;
}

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
  modal({ title, html, buttons = [] }) {
    $('#modalTitle').textContent = title;
    $('#modalBody').innerHTML = html;
    $('#modalBody').onclick = null;
    const foot = $('#modalFoot');
    foot.innerHTML = '';
    const close = () => $('#modal').classList.add('hidden');
    buttons.forEach(b => {
      const btn = document.createElement('button');
      btn.className = b.cls || 'btn-ghost';
      btn.textContent = b.label;
      btn.onclick = () => { if (b.onClick && b.onClick() === false) return; close(); };
      foot.appendChild(btn);
    });
    $('#modal').classList.remove('hidden');
    return close;
  },
  confirm(title, html, okLabel = 'Confirm') {
    return new Promise(res => this.modal({
      title, html,
      buttons: [{ label: 'Cancel', onClick: () => res(false) }, { label: okLabel, cls: 'btn-primary', onClick: () => res(true) }]
    }));
  }
};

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
      b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit');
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
      await new Promise(res => setTimeout(res, 350));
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
    Sender.stop();
    $('#app').classList.add('hidden');
    $('#view-login').classList.remove('hidden');
    $('#loginError').textContent = msg || '';
  }
};

/* ---------- APP SHELL ---------- */
const App = {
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
    $('#tbUser').textContent = `${State.user.name} · ${State.user.role}`;

    const role = State.user.role, tabs = [];
    if (role === 'Capture' || role === 'Admin') tabs.push(['capture', 'Capture']);
    if (role === 'Sender' || role === 'Admin') tabs.push(['sender', 'WhatsApp Desk']);
    if (role === 'Admin') tabs.push(['admin', 'Admin']);
    $('#tbNav').innerHTML = tabs.map(([k, l]) => `<button data-v="${k}">${l}</button>`).join('');
    $('#tbNav').onclick = e => { const b = e.target.closest('button'); if (b) this.show(b.dataset.v); };
    $('#tbNav').classList.toggle('hidden', tabs.length < 2);

    if (tabs.some(t => t[0] === 'capture')) Capture.init();
    const last = LS.get('view_' + State.user.id);
    this.show(tabs.some(t => t[0] === last) ? last : tabs[0][0]);
  },
  show(v) {
    State.view = v;
    LS.set('view_' + State.user.id, v);
    ['capture', 'sender', 'admin'].forEach(k => $('#view-' + k).classList.toggle('hidden', k !== v));
    $$('#tbNav button').forEach(b => b.classList.toggle('active', b.dataset.v === v));
    if (v === 'sender') Sender.start(); else Sender.stop();
    if (v === 'admin') Admin.init();
  }
};

/* ---------- CAPTURE ---------- */
const Capture = {
  imgs: { front: null, back: null }, sel: { leadType: '', interest: [], temp: '', qtemp: '' }, bound: false, scanId: 0,
  init() {
    const expos = State.boot.expos || [];
    $('#capExpo').innerHTML = expos.length
      ? expos.map(e => `<option value="${esc(e.id)}">${esc(e.name)}${e.city ? ' — ' + esc(e.city) : ''}</option>`).join('')
      : '<option value="">No active expo — ask Admin</option>';
    const saved = LS.get('expo');
    if (saved && expos.some(e => e.id === saved)) $('#capExpo').value = saved;
    const o = State.boot.options || {};
    this.chips('#chipLeadType', o.LeadType || [], 'leadType', false);
    this.chips('#chipInterest', o.Interest || [], 'interest', true);
    this.chips('#chipTemp', o.Temperature || [], 'temp', false);
    this.chips('#quickTemp', o.Temperature || [], 'qtemp', false);
    this.paintChips();
    this.setMode(LS.get('capMode', 'scan'));
    if (this.bound) return;
    this.bound = true;
    $('#capMode').onclick = e => { const b = e.target.closest('[data-m]'); if (b) this.setMode(b.dataset.m); };
    $('#quickForm').onsubmit = e => { e.preventDefault(); this.saveQuick(); };
    $('#quickReset').onclick = () => this.resetQuick();
    $('#capExpo').onchange = e => LS.set('expo', e.target.value);
    $('#inFront').onchange = e => this.pick(e, 'front');
    $('#inBack').onchange = e => this.pick(e, 'back');
    $('#btnScan').onclick = () => this.scan();
    $('#btnManual').onclick = () => this.showForm(false);
    $('#btnReset').onclick = () => this.reset();
    $('#capForm').onsubmit = e => { e.preventDefault(); this.save(); };
  },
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
    [['#chipLeadType', 'leadType'], ['#chipInterest', 'interest'], ['#chipTemp', 'temp'], ['#quickTemp', 'qtemp']].forEach(([s, k]) =>
      $$('.chip', $(s)).forEach(c => {
        const v = this.sel[k];
        c.classList.toggle('on', Array.isArray(v) ? v.includes(c.dataset.v) : v === c.dataset.v);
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
      if (id !== this.scanId) return;                 // card was cleared / another scan started
      this.fill(r.fields, true);
      this.showForm(true);
      if (r.duplicate) UI.toast(`Already captured: ${r.duplicate.name} (${r.duplicate.expo})`, 'warn', 5000);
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
    this.imgs = { front: null, back: null };
    this.setShot('front', null); this.setShot('back', null);
    this.sel = { leadType: '', interest: [], temp: '', qtemp: this.sel.qtemp };
    this.paintChips();
    $('#btnScan').disabled = true;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  },
  payload() {
    const fe = $('#capForm').elements, fields = {};
    ['Name', 'Mobile', 'Company', 'Designation', 'AltPhone', 'Email', 'Website', 'City', 'Address'].forEach(k => fields[k] = fe[k].value.trim());
    return {
      expoId: $('#capExpo').value, fields,
      leadType: this.sel.leadType, interest: [...this.sel.interest], temperature: this.sel.temp,
      note: fe.Note.value.trim(), front: this.imgs.front, back: this.imgs.back,
      clientRef: 'C' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      capturedAt: Date.now()
    };
  },
  setMode(m) {
    m = m === 'quick' ? 'quick' : 'scan';
    LS.set('capMode', m);
    $$('#capMode button').forEach(b => b.classList.toggle('on', b.dataset.m === m));
    $('#quickForm').classList.toggle('hidden', m !== 'quick');
    $('#scanCard').classList.toggle('hidden', m !== 'scan');
    if (m === 'quick') { $('#capForm').classList.add('hidden'); setTimeout(() => $('#quickForm').elements.Mobile.focus(), 50); }
  },
  saveQuick() {
    const fe = $('#quickForm').elements;
    const p = {
      expoId: $('#capExpo').value, quick: true,
      fields: { Name: fe.Name.value.trim(), Mobile: fe.Mobile.value.trim() },
      leadType: '', interest: [], temperature: this.sel.qtemp, note: '', front: null, back: null,
      clientRef: 'C' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      capturedAt: Date.now()
    };
    return this.save(false, p);
  },
  resetQuick() {
    $('#quickForm').reset();
    this.sel.qtemp = '';
    this.paintChips();
    $('#quickForm').elements.Mobile.focus();
  },
  validate(p) {
    if (!p.expoId) return 'Select an expo';
    if (!p.fields.Name && !p.quick) return 'Name is required';
    if (!normPhone(p.fields.Mobile)) return 'Enter a valid mobile number';
    if (p.fields.Email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(p.fields.Email)) return 'Email looks invalid';
    return '';
  },
  async save(force = false, p = null) {
    p = p || this.payload();
    const err = this.validate(p);
    if (err) return UI.toast(err, 'error');
    const btn = p.quick ? $('#quickSave') : $('#btnSave');
    btn.disabled = true;
    UI.loading(true, 'Saving…');
    try {
      const r = await API.call('saveLead', Object.assign({}, p, { force }), { timeout: 60000 });
      if (r.duplicate) {
        UI.loading(false);
        const d = r.duplicate;
        const ok = await UI.confirm('Already captured',
          `<p><b>${esc(d.name)}</b>${d.company ? ' (' + esc(d.company) + ')' : ''} was captured by ${esc(d.capturedBy)} at ${esc(d.expo)} on ${esc(d.when)}.</p><p>Save this card again?</p>`,
          'Save Anyway');
        if (ok) return this.save(true, p);
        return;
      }
      UI.toast(`Saved ✓ ${p.fields.Name || fmtPhone(normPhone(p.fields.Mobile))} is on the WhatsApp desk`, 'success');
      p.quick ? this.resetQuick() : this.reset();
    } catch (e) {
      if (isNetErr(e)) {
        if (Queue.add(p)) { UI.toast('No network — saved on this phone, will sync automatically', 'warn', 4500); p.quick ? this.resetQuick() : this.reset(); }
      } else UI.toast(e.message, 'error', 4500);
    } finally {
      UI.loading(false);
      btn.disabled = false;
    }
  },
  loadQueued(p) {
    this.reset();
    if (p.expoId) $('#capExpo').value = p.expoId;
    this.imgs = { front: p.front || null, back: p.back || null };
    this.setShot('front', this.imgs.front); this.setShot('back', this.imgs.back);
    $('#btnScan').disabled = !this.imgs.front;
    this.fill(p.fields);
    $('#capForm').elements.Note.value = p.note || '';
    this.sel = { leadType: p.leadType || '', interest: [...(p.interest || [])], temp: p.temperature || '' };
    this.paintChips();
    this.showForm(false);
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
    b.textContent = failed ? `${a.length} unsynced · ${failed} need fix` : `${a.length} waiting to sync`;
  },
  async flush() {
    if (this.busy || !navigator.onLine || !State.token) return;
    const items = this.all().filter(x => !x._error);
    if (!items.length) return;
    this.busy = true;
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
          this.badge();
        }
      }
    } finally {
      this.busy = false;
      if (done) UI.toast(`${done} offline card(s) synced ✓`, 'success');
    }
  },
  showList() {
    const a = this.all();
    if (!a.length) return;
    const close = UI.modal({
      title: 'Unsynced Cards',
      html: a.map(p => `<div class="q-item"><div><b>${esc(p.fields.Name || '(no name)')}</b> <small>${esc(p.fields.Mobile)}</small>${p._error ? `<div class="q-err">${esc(p._error)}</div>` : ''}</div><button class="btn-ghost sm" data-ref="${esc(p.clientRef)}">Edit</button></div>`).join(''),
      buttons: [{ label: 'Close' }, { label: 'Sync Now', cls: 'btn-primary', onClick: () => { this.flush(); } }]
    });
    $('#modalBody').onclick = e => {
      const b = e.target.closest('[data-ref]');
      if (!b) return;
      const p = this.all().find(x => x.clientRef === b.dataset.ref);
      if (!p) return;
      this.remove(p.clientRef);
      close();
      App.show('capture');
      if (p.quick) { Capture.setMode('quick'); const fe = $('#quickForm').elements; fe.Mobile.value = p.fields.Mobile || ''; fe.Name.value = p.fields.Name || ''; Capture.sel.qtemp = p.temperature || ''; Capture.paintChips(); }
      else { Capture.setMode('scan'); Capture.loadQueued(p); }
    };
  }
};

/* ---------- ALERTS ---------- */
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

/* ---------- WHATSAPP DESK ---------- */
const Sender = {
  timer: null, tick: null, gen: 0, ver: '', known: new Set(), first: true, opened: {},
  data: { pending: [], recent: [], stats: {} }, bound: false,
  lang() { return LS.get('lang', State.boot.settings.DEFAULT_LANGUAGE || 'English'); },
  init() {
    if (this.bound) return;
    this.bound = true;
    this.filters();
    $('#sndExpo').onchange = () => { this.ver = ''; this.poll(); };
    $('#sndLang').onclick = e => { const b = e.target.closest('button'); if (!b) return; LS.set('lang', b.dataset.l); this.paintLang(); this.render(); };
    $('#btnAlerts').onclick = () => { Alerts.enable(); $('#alertBanner').classList.add('hidden'); };
    $('#sndList').onclick = e => this.onAction(e);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && State.view === 'sender') this.poll(); });
  },
  filters() {
    const cur = $('#sndExpo').value;
    $('#sndExpo').innerHTML = '<option value="">All active expos</option>' +
      (State.boot.expos || []).map(e => `<option value="${esc(e.name)}">${esc(e.name)}</option>`).join('');
    if ([...$('#sndExpo').options].some(o => o.value === cur)) $('#sndExpo').value = cur;
    const langs = (State.boot.options || {}).Language || ['English', 'Hindi'];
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
    if (gen === this.gen && State.view === 'sender' && State.token) {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.poll(gen), Math.max(3, Number(State.boot.settings.POLL_SECONDS) || 5) * 1000);
    }
  },
  detectNew(list) {
    const fresh = list.filter(l => !this.known.has(l.id));
    list.forEach(l => this.known.add(l.id));
    if (!this.first && fresh.length) {
      Alerts.beep();
      Alerts.notify(fresh.length === 1 ? `New visitor: ${fresh[0].name}` : `${fresh.length} new visitors`,
        fresh.map(f => f.company || f.name).join(', '));
    }
    this.first = false;
  },
  render() {
    const { pending = [], recent = [], stats = {} } = this.data;
    $('#stPending').textContent = pending.length;
    $('#stSent').textContent = stats.sent || 0;
    $('#stAvg').textContent = stats.avgSec ? fmtDur(stats.avgSec) : '–';
    document.title = pending.length ? `(${pending.length}) WhatsApp Desk · Expo Connect` : 'Expo Connect · Litpax Technology';
    $('#sndList').innerHTML = pending.length
      ? pending.map(l => this.cardHtml(l)).join('')
      : '<div class="empty"><div class="empty-ic">✓</div><b>All caught up</b><p>New visitors will appear here automatically.</p></div>';
    $('#sndRecent').innerHTML = `<thead><tr><th>Visitor</th><th>Mobile</th><th>Expo</th><th>Status</th><th>Sent By</th><th>Response</th><th>Link Opened</th></tr></thead><tbody>${
      recent.length ? recent.map(r => `<tr>
        <td><b>${esc(r.name)}</b><br><small>${esc(r.company)}</small></td>
        <td>${esc(fmtPhone(r.mobile))}</td><td>${esc(r.expo)}</td>
        <td><span class="pill ${r.status === 'Sent' ? 'ok' : 'bad'}">${esc(r.status)}</span></td>
        <td>${esc(r.sentBy)}</td>
        <td>${r.responseSec !== '' && r.responseSec != null ? fmtDur(r.responseSec) : '–'}</td>
        <td>${r.openedAt ? '👁 ' + esc(r.openedAt) : '–'}</td></tr>`).join('')
      : '<tr><td colspan="7" class="muted center">No messages sent yet</td></tr>'}</tbody>`;
    this.updateTimers();
  },
  cardHtml(l) {
    const opened = this.opened[l.id];
    const sub = esc([l.designation, l.company].filter(Boolean).join(' · '));
    return `<article class="lead ${opened ? 'opened' : ''}" data-id="${esc(l.id)}">
      <div class="lead-main">
        <div class="lead-top"><h3>${l.name ? esc(l.name) : '<span class="muted">Visitor (no name)</span>'}</h3><span class="timer" data-ts="${Number(l.ts)}"></span></div>
        <p class="lead-sub">${sub || '<span class="muted">No company</span>'}</p>
        <div class="lead-meta"><span class="phone">${esc(fmtPhone(l.mobile))}</span>${l.city ? `<span>${esc(l.city)}</span>` : ''}<span>${esc(l.expo)}</span><span>by ${esc(l.capturedBy)}</span></div>
        <div class="lead-tags">${[l.leadType, l.temperature].filter(Boolean).map(t => `<span class="pill">${esc(t)}</span>`).join('')}${l.interest ? `<span class="pill soft">${esc(l.interest)}</span>` : ''}</div>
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
      window.open(waUrl(l.mobile, buildMessage(l, this.lang())), 'litpax_wa', 'width=1000,height=860');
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
    } else if (a === 'card') this.showCard(l);
    else if (a === 'edit') this.edit(l);
  },
  async showCard(l) {
    UI.modal({ title: `${l.name} — Visiting Card`, html: '<div class="card-imgs" id="cardImgs"><div class="spin"></div></div>', buttons: [{ label: 'Close' }] });
    try {
      const sides = ['front', 'back'].filter(s => (s === 'front' ? l.cardFront : l.cardBack));
      const urls = await Promise.all(sides.map(s => API.call('cardImage', { leadId: l.id, side: s }).then(r => r.dataUrl)));
      const box = $('#cardImgs');
      if (box) box.innerHTML = urls.filter(u => /^data:image\//.test(u)).map(u => `<img src="${u}" alt="">`).join('');
    } catch (e) {
      const box = $('#cardImgs');
      if (box) box.innerHTML = `<p class="muted">${esc(e.message)}</p>`;
    }
  },
  edit(l) {
    const f = [['Name', 'name'], ['Mobile', 'mobile'], ['Company', 'company'], ['Designation', 'designation'], ['City', 'city'], ['Email', 'email']];
    UI.modal({
      title: 'Edit Visitor',
      html: `<form id="editForm" class="grid2">${f.map(([k, p]) => `<div class="fld"><label>${k}</label><input name="${k}" value="${esc(l[p] || '')}"></div>`).join('')}</form>`,
      buttons: [{ label: 'Cancel' }, {
        label: 'Save', cls: 'btn-primary', onClick: () => {
          const fe = $('#editForm').elements, fields = {};
          f.forEach(([k]) => fields[k] = fe[k].value.trim());
          if (!normPhone(fields.Mobile)) { UI.toast('Enter a valid mobile number', 'error'); return false; }
          API.call('updateLead', { leadId: l.id, fields })
            .then(() => { UI.toast('Visitor updated', 'success'); this.ver = ''; this.poll(); })
            .catch(err => UI.toast(err.message, 'error'));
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

/* ---------- ADMIN ---------- */
const Admin = {
  bound: false, tab: 'Leads', page: 1, cfg: null,
  HINTS: {
    Users: 'Role must be Capture, Sender or Admin. PIN must be exactly 4 digits and unique. Active: Yes / No.',
    Expos: 'Only expos with Active = Yes appear in the Capture app and WhatsApp Desk.',
    Templates: 'LeadType = a Lead Type option or "Default". Placeholders: {Name} {FirstName} {Company} {Expo} {City} {Link} {Website} {Catalogue} {Phone}. Wrap text in *stars* for bold on WhatsApp. A line whose placeholder is empty is skipped automatically.',
    Options: 'Type = LeadType, Interest, Temperature or Language. Order controls the display order.',
    Settings: 'Edit the Value column. WELCOME_URL = your GitHub Pages welcome page URL. WA_MODE = web (laptop) or app (phone). PRODUCTS are separated by |'
  },
  init() {
    if (!this.bound) {
      this.bound = true;
      const tabs = ['Leads', 'Users', 'Expos', 'Templates', 'Options', 'Settings'];
      $('#admTabs').innerHTML = tabs.map(t => `<button data-t="${t}">${t}</button>`).join('');
      $('#admTabs').onclick = e => { const b = e.target.closest('button'); if (b) this.open(b.dataset.t); };
      $('#btnFilter').onclick = () => { this.page = 1; this.loadLeads(); };
      $('#fSearch').onkeydown = e => { if (e.key === 'Enter') { this.page = 1; this.loadLeads(); } };
      $('#admPager').onclick = e => { const b = e.target.closest('[data-p]'); if (b && !b.disabled) { this.page = Number(b.dataset.p); this.loadLeads(); } };
      $('#btnAddRow').onclick = () => this.addRow();
      $('#btnSaveCfg').onclick = () => this.saveCfg();
      $('#cfgTable').onclick = e => {
        const b = e.target.closest('[data-del]');
        if (!b) return;
        this.collect();
        this.cfg.rows.splice(Number(b.dataset.del), 1);
        this.renderCfg();
      };
    }
    this.open(this.tab);
  },
  open(t) {
    this.tab = t;
    $$('#admTabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
    $('#admLeads').classList.toggle('hidden', t !== 'Leads');
    $('#admConfig').classList.toggle('hidden', t === 'Leads');
    if (t === 'Leads') this.loadLeads(); else this.loadCfg(t);
  },
  async loadLeads() {
    UI.loading(true, 'Loading leads…');
    try {
      const r = await API.call('listLeads', { expo: $('#fExpo').value, status: $('#fStatus').value, q: $('#fSearch').value.trim(), page: this.page, pageSize: 50 });
      const cur = $('#fExpo').value;
      $('#fExpo').innerHTML = '<option value="">All expos</option>' + r.expos.map(x => `<option value="${esc(x)}">${esc(x)}</option>`).join('');
      $('#fExpo').value = cur;
      const pillCls = s => (s === 'Sent' ? 'ok' : s === 'Invalid' ? 'bad' : 'warn');
      $('#admLeadTable').innerHTML = `<thead><tr><th>Date</th><th>Visitor</th><th>Mobile</th><th>Email</th><th>Expo</th><th>Type</th><th>Temp</th><th>Interest</th><th>Captured By</th><th>WhatsApp</th><th>Link Opened</th></tr></thead><tbody>${
        r.rows.length ? r.rows.map(x => `<tr>
          <td>${esc(x.date)}</td>
          <td><b>${esc(x.name)}</b><br><small>${esc([x.designation, x.company].filter(Boolean).join(' · '))}</small></td>
          <td>${esc(fmtPhone(x.mobile))}</td><td>${esc(x.email)}</td><td>${esc(x.expo)}</td>
          <td>${esc(x.leadType)}</td><td>${esc(x.temperature)}</td><td>${esc(x.interest)}</td><td>${esc(x.capturedBy)}</td>
          <td><span class="pill ${pillCls(x.status)}">${esc(x.status)}</span>${x.sentBy ? `<br><small>${esc(x.sentBy)}${x.responseSec !== '' ? ' · ' + fmtDur(x.responseSec) : ''}</small>` : ''}</td>
          <td>${x.openedAt ? esc(x.openedAt) : '–'}</td></tr>`).join('')
        : '<tr><td colspan="11" class="muted center">No leads found</td></tr>'}</tbody>`;
      const pages = Math.max(1, Math.ceil(r.total / r.pageSize));
      $('#admPager').innerHTML = `<span>${r.total} leads</span>` + (pages > 1
        ? `<button class="btn-ghost sm" data-p="${this.page - 1}" ${this.page <= 1 ? 'disabled' : ''}>‹ Prev</button><span>Page ${this.page} / ${pages}</span><button class="btn-ghost sm" data-p="${this.page + 1}" ${this.page >= pages ? 'disabled' : ''}>Next ›</button>`
        : '');
    } catch (e) { UI.toast(e.message, 'error'); }
    finally { UI.loading(false); }
  },
  async loadCfg(name) {
    UI.loading(true, 'Loading…');
    try {
      const r = await API.call('getConfig', { name });
      this.cfg = { name, headers: r.headers, rows: r.rows };
      $('#cfgHint').textContent = this.HINTS[name] || '';
      this.renderCfg();
    } catch (e) { UI.toast(e.message, 'error'); }
    finally { UI.loading(false); }
  },
  renderCfg() {
    const { headers, rows, name } = this.cfg;
    const cell = (h, v, j) => (name === 'Templates' && h === 'Message')
      ? `<textarea data-c="${j}" rows="9">${esc(v)}</textarea>`
      : `<input data-c="${j}" value="${esc(v)}">`;
    $('#cfgTable').innerHTML = `<thead><tr>${headers.map(h => `<th>${esc(h)}</th>`).join('')}<th></th></tr></thead><tbody>${
      rows.map((r, i) => `<tr>${headers.map((h, j) => `<td>${cell(h, r[j], j)}</td>`).join('')}<td><button class="x-del" data-del="${i}" title="Delete row">×</button></td></tr>`).join('')
    }</tbody>`;
  },
  collect() {
    this.cfg.rows = $$('#cfgTable tbody tr').map(tr => this.cfg.headers.map((_, j) => $(`[data-c="${j}"]`, tr).value));
  },
  addRow() {
    this.collect();
    this.cfg.rows.push(this.cfg.headers.map(() => ''));
    this.renderCfg();
    const first = $('#cfgTable tbody tr:last-child [data-c="0"]');
    if (first) first.focus();
  },
  async saveCfg() {
    this.collect();
    UI.loading(true, 'Saving…');
    try {
      await API.call('saveConfig', { name: this.cfg.name, rows: this.cfg.rows.filter(r => r.some(v => String(v).trim() !== '')) });
      UI.toast(`${this.cfg.name} saved ✓`, 'success');
      State.boot = await API.call('bootstrap');
      LS.set('boot', State.boot);
      Capture.init();
      if (Sender.bound) Sender.filters();
      await this.loadCfg(this.cfg.name);
    } catch (e) { UI.toast(e.message, 'error'); }
    finally { UI.loading(false); }
  }
};

/* ---------- BOOT ---------- */
document.addEventListener('DOMContentLoaded', async () => {
  Auth.initLogin();
  $('#btnLogout').onclick = () => Auth.logout();
  $('#modalClose').onclick = () => $('#modal').classList.add('hidden');
  $('#queueBadge').onclick = () => Queue.showList();

  const net = () => {
    $('#netDot').classList.toggle('off', !navigator.onLine);
    $('#netDot').title = navigator.onLine ? 'Online' : 'Offline';
    if (navigator.onLine) Queue.flush();
  };
  window.addEventListener('online', net);
  window.addEventListener('offline', net);
  net();
  setInterval(() => Queue.flush(), 20000);
  Queue.badge();

  const s = LS.get('session');
  if (s && s.token) {
    State.token = s.token; State.user = s.user;
    try { await App.start(); Queue.flush(); }
    catch (e) { Auth.logout(isNetErr(e) ? '' : e.message); }
  }
});
