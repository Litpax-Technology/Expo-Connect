/* Litpax Expo — Inverter battery backup calculator (public, no login) */
(function () {
  const $ = s => document.querySelector(s);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /* Icons: Lucide (ISC licence) — inlined so the page works on weak expo Wi-Fi */
  const ICONS = {
    'lightbulb': '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/> <path d="M9 18h6"/> <path d="M10 22h4"/>',
    'lamp-ceiling': '<path d="M12 2v5"/> <path d="M14.829 15.998a3 3 0 1 1-5.658 0"/> <path d="M20.92 14.606A1 1 0 0 1 20 16H4a1 1 0 0 1-.92-1.394l3-7A1 1 0 0 1 7 7h10a1 1 0 0 1 .92.606z"/>',
    'fan': '<path d="M10.827 16.379a6.082 6.082 0 0 1-8.618-7.002l5.412 1.45a6.082 6.082 0 0 1 7.002-8.618l-1.45 5.412a6.082 6.082 0 0 1 8.618 7.002l-5.412-1.45a6.082 6.082 0 0 1-7.002 8.618z"/> <path d="M12 12v.01"/>',
    'air-vent': '<path d="M18 17.5a2.5 2.5 0 1 1-4 2.03V12"/> <path d="M6 12H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/> <path d="M6 8h12"/> <path d="M6.6 15.572A2 2 0 1 0 10 17v-5"/>',
    'wind': '<path d="M12.8 19.6A2 2 0 1 0 14 16H2"/> <path d="M17.5 8a2.5 2.5 0 1 1 2 4H2"/> <path d="M9.8 4.4A2 2 0 1 1 11 8H2"/>',
    'tv': '<path d="m17 2-5 5-5-5"/> <rect width="20" height="15" x="2" y="7" rx="2"/>',
    'radio-receiver': '<path d="M5 16v2"/> <path d="M19 16v2"/> <rect width="20" height="8" x="2" y="8" rx="2"/> <path d="M18 12h.01"/>',
    'router': '<rect width="20" height="8" x="2" y="14" rx="2"/> <path d="M6.01 18H6"/> <path d="M10.01 18H10"/> <path d="M15 10v4"/> <path d="M17.84 7.17a4 4 0 0 0-5.66 0"/> <path d="M20.66 4.34a8 8 0 0 0-11.31 0"/>',
    'smartphone': '<rect x="6" y="2" width="12" height="20" rx="2" ry="2"/> <path d="M12 18h.01"/>',
    'laptop': '<path d="M18 5a2 2 0 0 1 2 2v8.526a2 2 0 0 0 .212.897l1.068 2.127a1 1 0 0 1-.9 1.45H3.62a1 1 0 0 1-.9-1.45l1.068-2.127A2 2 0 0 0 4 15.526V7a2 2 0 0 1 2-2z"/> <path d="M20.054 15.987H3.946"/>',
    'monitor': '<rect width="20" height="14" x="2" y="3" rx="2"/> <line x1="8" x2="16" y1="21" y2="21"/> <line x1="12" x2="12" y1="17" y2="21"/>',
    'cctv': '<path d="M16.75 12h3.632a1 1 0 0 1 .894 1.447l-2.034 4.069a1 1 0 0 1-1.708.134l-2.124-2.97"/> <path d="M17.106 9.053a1 1 0 0 1 .447 1.341l-3.106 6.211a1 1 0 0 1-1.342.447L3.61 12.3a2.92 2.92 0 0 1-1.3-3.91L3.69 5.6a2.92 2.92 0 0 1 3.92-1.3z"/> <path d="M2 19h3.76a2 2 0 0 0 1.8-1.1L9 15"/> <path d="M2 21v-4"/> <path d="M7 9h.01"/>',
    'refrigerator': '<path d="M5 6a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"/> <path d="M5 10h14"/> <path d="M15 7v6"/>',
    'washing-machine': '<path d="M3 6h3"/> <path d="M17 6h.01"/> <rect width="18" height="20" x="3" y="2" rx="2"/> <circle cx="12" cy="13" r="5"/> <path d="M12 18a2.5 2.5 0 0 0 0-5 2.5 2.5 0 0 1 0-5"/>',
    'droplets': '<path d="M7 16.3c2.2 0 4-1.83 4-4.05 0-1.16-.57-2.26-1.71-3.19S7.29 6.75 7 5.3c-.29 1.45-1.14 2.84-2.29 3.76S3 11.1 3 12.25c0 2.22 1.8 4.05 4 4.05"/> <path d="M12.56 6.6A11 11 0 0 0 14 3.02c.5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a6.98 6.98 0 0 1-11.91 4.97"/>',
    'blender': '<path d="M8 14a2 2 0 0 0-1.963 1.615l-1.018 5.193A1 1 0 0 0 6 22h12a1 1 0 0 0 .981-1.192l-1.018-5.193A2 2 0 0 0 16 14z"/> <path d="m17 2-1 12"/> <path d="M8.006 14 7 2"/> <path d="M7.565 8.787A5 5 0 0 0 12 8a5 5 0 0 1 4.56-.75"/> <path d="M19 2H5a2 2 0 0 0-2 2v5a2 2 0 0 0 .688 1.5"/> <path d="M12 18h.01"/>',
    'shirt': '<path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23"/>',
    'microwave': '<rect width="20" height="15" x="2" y="4" rx="2"/> <rect width="8" height="7" x="6" y="8" rx="1"/> <path d="M18 8v7"/> <path d="M6 19v2"/> <path d="M18 19v2"/>',
    'snowflake': '<path d="m10 20-1.25-2.5L6 18"/> <path d="M10 4 8.75 6.5 6 6"/> <path d="m14 20 1.25-2.5L18 18"/> <path d="m14 4 1.25 2.5L18 6"/> <path d="m17 21-3-6h-4"/> <path d="m17 3-3 6 1.5 3"/> <path d="M2 12h6.5L10 9"/> <path d="m20 10-1.5 2 1.5 2"/> <path d="M22 12h-6.5L14 15"/> <path d="m4 10 1.5 2L4 14"/> <path d="m7 21 3-6-1.5-3"/> <path d="m7 3 3 6h4"/>',
    'plug': '<path d="M12 22v-5"/> <path d="M15 8V2"/> <path d="M17 8a1 1 0 0 1 1 1v4a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1z"/> <path d="M9 8V2"/>',
    'zap': '<path d="M15.914 4a1.5 1.5 0 0 0-2.474-1.561l-9 9A1.5 1.5 0 0 0 5.5 14h4.002a.5.5 0 0 1 .471.666L8.086 20a1.5 1.5 0 0 0 2.475 1.56l9-9A1.5 1.5 0 0 0 18.5 10h-3.997a.5.5 0 0 1-.472-.667z"/>',
    'battery-charging': '<path d="m11 7-3 5h4l-3 5"/> <path d="M14.856 6H16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.935"/> <path d="M22 14v-4"/> <path d="M5.14 18H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h2.936"/>',
    'clock': '<circle cx="12" cy="12" r="10"/> <path d="M12 6v6l4 2"/>',
    'shield-check': '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/> <path d="m9 12 2 2 4-4"/>',
    'rotate-ccw': '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/> <path d="M3 3v5h5"/>',
    'message-circle': '<path d="M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719"/>',
    'check': '<path d="M20 6 9 17l-5-5"/>',
    'house': '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/> <path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    'timer': '<line x1="10" x2="14" y1="2" y2="2"/> <line x1="12" x2="15" y1="14" y2="11"/> <circle cx="12" cy="14" r="8"/>',
    'gauge': '<path d="m12 14 4-4"/> <path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
    'sparkles': '<path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"/> <path d="M20 2v4"/> <path d="M22 4h-4"/> <circle cx="4" cy="20" r="2"/>',
    'feather': '<path d="M14.086 18.412A2 2 0 0 1 12.67 19H5v-7.672a2 2 0 0 1 .586-1.414L11.75 3.75a6 6 0 1 1 8.49 8.49z"/> <path d="M16 8 2 22"/> <path d="M17.488 15H9"/>',
    'trending-up': '<path d="M16 7h6v6"/> <path d="m22 7-8.5 8.5-5-5L2 17"/>',
    'factory': '<path d="M12 16h.01"/> <path d="M16 16h.01"/> <path d="M3 19a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.5a.5.5 0 0 0-.769-.422l-4.462 2.844A.5.5 0 0 1 15 10.5v-2a.5.5 0 0 0-.769-.422L9.77 10.922A.5.5 0 0 1 9 10.5V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2z"/> <path d="M8 16h.01"/>',
    'gift': '<path d="M12 7v14"/> <path d="M20 11v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8"/> <path d="M7.5 7a1 1 0 0 1 0-5A4.8 8 0 0 1 12 7a4.8 8 0 0 1 4.5-5 1 1 0 0 1 0 5"/> <rect x="3" y="7" width="18" height="4" rx="1"/>'
  };
  const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ICONS.plug}</svg>`;
  document.querySelectorAll('[data-ic]').forEach(el => { el.outerHTML = ic(el.dataset.ic); });

  const expoId = new URLSearchParams(location.search).get('e') || '';
  let REG = { company: {}, products: [], customerTypes: [] };   // from regInfo
  $('#yr').textContent = new Date().getFullYear();

  const S = {
    mode: 'list',
    apps: CALC.APPLIANCES.map(a => ({ ...a, qty: 0 })),
    direct: 0,
    models: null,      // null = loading
    modelsErr: '',
    inverters: [],     // from CalcInverters tab: { battery, model, va, maxW, remarks }
    pick: '',          // battery code, or '__expert' when no single battery fits
    need: 0,           // hours of backup the customer needs
    customH: false
  };

  const api = (action, data) => fetch(CONFIG.API_URL, {
    method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, data })
  }).then(r => r.json()).then(r => { if (!r.ok) throw new Error(r.error || 'Something went wrong'); return r; });

  /* ---------- calc ---------- */
  const load = () => S.mode === 'direct' ? S.direct : S.apps.reduce((t, a) => t + a.w * a.qty, 0);
  const wh = m => m.v * m.ah;
  const hours = (m, w) => w > 0 ? (wh(m) * CALC.DOD * CALC.EFFICIENCY) / w : 0;
  const fmtH = h => {
    if (h >= CALC.MAX_HOURS) return CALC.MAX_HOURS + '+ hrs';
    const tot = Math.round(h * 60), hh = Math.floor(tot / 60), mm = tot % 60;
    if (!hh) return mm + ' min';
    return hh + ' hr' + (hh > 1 ? 's' : '') + (mm ? ' ' + mm + ' min' : '');
  };
  const approx = h => (h >= CALC.MAX_HOURS ? '' : '~') + fmtH(h);
  const kwh = m => (wh(m) / 1000).toFixed(2).replace(/\.?0+$/, '') + ' kWh';
  const ranked = w => (S.models || []).map(m => ({ ...m, h: hours(m, w) })).sort((a, b) => b.h - a.h);
  const needWh = (w, hrs) => w * hrs / (CALC.DOD * CALC.EFFICIENCY);
  // batteries that give at least the needed backup, smallest first (best fit on top)
  const fits = (w, hrs) => ranked(w).filter(m => wh(m) >= needWh(w, hrs) - 0.5).sort((a, b) => wh(a) - wh(b) || a.code.localeCompare(b.code));
  const tagline = (m, i) => i === 0 ? (CALC.BEST_LINE || '')
    : (CALC.MORE_LINE || '').replace('{extra}', fmtH(Math.max(0, m.h - S.need)));
  const hrsLabel = h => (Math.round(h * 10) / 10) + ' hr' + (h === 1 ? '' : 's');

  /* inverter: from the CalcInverters list when the battery has rows there, else a generic size */
  function inverterFor(m, w) {
    const mapped = S.inverters.filter(x => x.battery === m.code.toUpperCase())
      .map(x => ({ ...x, cap: x.maxW || Math.floor(x.va * (CALC.INV_PF || 0.8)) }))
      .sort((a, b) => a.cap - b.cap || a.va - b.va);
    if (mapped.length) {
      const fit = mapped.find(x => x.cap >= w) || mapped[mapped.length - 1];
      return { mapped: true, model: fit.model, va: fit.va, cap: fit.cap, remarks: fit.remarks, over: fit.cap < w };
    }
    const systems = CALC.INV_SYSTEMS || [];
    const sys = systems.find(s => m.v <= s.upTo) || systems[systems.length - 1] || { system: Math.round(m.v), maxVA: 1e9 };
    const needVA = Math.ceil(w / (CALC.INV_PF || 0.8) * (CALC.INV_HEADROOM || 1.25));
    const sizes = CALC.INV_SIZES || [];
    const want = Math.max(needVA, sys.minVA || 0);
    const va = sizes.find(x => x >= want) || Math.ceil(want / 500) * 500;
    return { mapped: false, system: sys.system, va, needVA, over: va > sys.maxVA };
  }
  const invText = inv => inv.mapped ? `${inv.model}${inv.va ? ` (${inv.va} VA)` : ''}` : `${inv.system}V system · ${inv.va} VA ${CALC.INV_TYPE || ''}`.trim();

  /* ---------- appliances ---------- */
  function drawApps() {
    const groups = (CALC.GROUPS || []).slice();
    S.apps.forEach(a => { const g = a.group || 'Other'; if (groups.indexOf(g) < 0) groups.push(g); });
    $('#groups').innerHTML = groups.map(g => {
      const list = S.apps.map((a, i) => ({ a, i })).filter(x => (x.a.group || 'Other') === g);
      if (!list.length) return '';
      return `<span class="glabel">${esc(g)}</span><div class="tiles">${list.map(({ a, i }) => `
        <div class="tile${a.qty ? ' on' : ''}" data-i="${i}" role="button" tabindex="0" aria-label="${esc(a.name)}">
          <span class="ico">${ic(a.icon)}</span>
          ${a.qty ? `<span class="badge">${a.qty}</span>` : ''}
          ${a.custom ? `<button type="button" class="rm" data-rm="${i}" aria-label="Remove">×</button>` : ''}
          <span><span class="nm">${esc(a.name)}</span><span class="w">${a.w} W</span></span>
          ${a.qty ? `<span class="stepper"><button type="button" data-d="-1" data-i="${i}" aria-label="Less">−</button><output>${a.qty}</output><button type="button" data-d="1" data-i="${i}" aria-label="More">+</button></span>` : ''}
        </div>`).join('')}</div>`;
    }).join('');
  }
  function bump(i, d) { const a = S.apps[i]; a.qty = Math.max(0, Math.min(99, a.qty + d)); drawApps(); update(); }
  $('#groups').onclick = e => {
    const rm = e.target.closest('[data-rm]');
    if (rm) { S.apps.splice(+rm.dataset.rm, 1); drawApps(); return update(); }
    const b = e.target.closest('[data-d]');
    if (b) return bump(+b.dataset.i, +b.dataset.d);
    const t = e.target.closest('.tile');
    if (t) bump(+t.dataset.i, 1);
  };
  $('#groups').onkeydown = e => { const t = e.target.closest('.tile'); if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); bump(+t.dataset.i, 1); } };

  $('#cAdd').onclick = () => {
    const name = $('#cName').value.trim(), w = Math.round(+$('#cW').value.replace(/\D/g, ''));
    if (!name) return $('#cName').focus();
    if (!(w > 0 && w <= 10000)) return $('#cW').focus();
    S.apps.push({ name, w, icon: 'plug', group: 'Your appliances', qty: 1, custom: true });
    $('#cName').value = ''; $('#cW').value = '';
    drawApps(); update();
  };

  function setMode(m) {
    S.mode = m;
    document.querySelectorAll('.seg button').forEach(x => x.classList.toggle('on', x.dataset.mode === m));
    $('#listMode').classList.toggle('hidden', m !== 'list');
    $('#directMode').classList.toggle('hidden', m !== 'direct');
    if (m === 'direct') setTimeout(() => $('#dW').focus(), 50);
    update();
  }
  document.querySelector('.seg').onclick = e => { const b = e.target.closest('[data-mode]'); if (b) setMode(b.dataset.mode); };
  $('#toList').onclick = e => { e.preventDefault(); setMode('list'); };
  $('#dW').oninput = e => { e.target.value = e.target.value.replace(/\D/g, ''); S.direct = Math.min(50000, +e.target.value || 0); update(); };

  /* ---------- results ---------- */
  function drawModels() {
    const w = load(), box = $('#models');
    if (S.models === null) { box.innerHTML = '<div class="skel"></div><div class="skel"></div><div class="skel"></div>'; return; }
    if (S.modelsErr) {
      box.innerHTML = `<div class="empty bad"><div class="ei">${ic('plug')}</div>Couldn't load battery models.<br><button type="button" class="link" id="retry">${ic('rotate-ccw')} Try again</button><span class="dbg">${esc(S.modelsErr)}</span></div>`;
      $('#retry').onclick = loadModels; return;
    }
    if (!S.models.length) { box.innerHTML = `<div class="empty"><div class="ei">${ic('battery-charging')}</div>No battery models available right now.<br>Please talk to our team at the stall.</div>`; return; }
    if (!w) { box.innerHTML = `<div class="empty"><div class="ei">${ic('zap')}</div>Add the appliances you want to run —<br>the right battery for you shows up here.</div>`; return; }
    if (!S.need) { box.innerHTML = `<div class="empty"><div class="ei">${ic('clock')}</div>Choose your backup hours above<br>and we'll suggest the right battery.</div>`; return; }
    const list = fits(w, S.need);
    if (!list.length) {
      const best = ranked(w)[0];
      box.innerHTML = `<div class="empty"><div class="ei">${ic('battery-charging')}</div>No single battery gives <b>${hrsLabel(S.need)}</b> at <b>${w} W</b>.<br>Our biggest gives ${approx(best.h)} — our expert can plan a bigger setup for you.<br><button type="button" class="link" id="btnExpert">${ic('message-circle')} Talk to our expert</button></div>`;
      $('#btnExpert').onclick = () => { S.pick = '__expert'; openQuote(); };
      if (S.pick !== '__expert') S.pick = '';
      return;
    }
    if (!list.some(m => m.code === S.pick)) S.pick = list[0].code;     // auto-select the best fit
    const max = list[list.length - 1].h || 1;
    box.innerHTML = list.map((m, i) => `
      <label class="mdl${i === 0 ? ' top' : ''}${S.pick === m.code ? ' on' : ''}">
        <input type="radio" name="mdl" value="${esc(m.code)}"${S.pick === m.code ? ' checked' : ''}>
        ${i === 0 ? '<span class="tag">BEST FIT</span>' : ''}
        <div class="row">
          <span class="radio"></span>
          <div class="info"><div class="code">${esc(m.code)}</div><div class="spec">${m.v}V · ${m.ah}Ah · ${kwh(m)}${m.chem ? ' · ' + esc(m.chem) : ''}</div></div>
          <div class="hrs">${approx(m.h)}<small>backup</small></div>
        </div>
        <div class="meter"><i style="width:${Math.max(4, Math.min(100, (m.h / max) * 100))}%"></i></div>
        ${tagline(m, i) ? `<div class="tl">${ic(i === 0 ? 'sparkles' : 'check')}${esc(tagline(m, i))}</div>` : ''}
      </label>${S.pick === m.code ? invHtml(m, w) : ''}`).join('');
  }
  $('#models').onchange = e => {
    if (e.target.name !== 'mdl') return;
    S.pick = e.target.value;
    drawModels(); syncQuoteBtn();
  };
  // inverter card, shown right under the selected battery
  function invHtml(m, w) {
    const inv = inverterFor(m, w);
    return `<div class="inv"><div class="ih">${ic('zap')} Recommended inverter for <b>${esc(m.code)}</b></div>
      ${inv.mapped ? `
      <div class="im">${esc(inv.model)}</div>
      <div class="is">${inv.va ? inv.va + ' VA · ' : ''}handles up to ${inv.cap} W · your load ${w} W${inv.remarks ? '<br>' + esc(inv.remarks) : ''}</div>
      ${inv.over ? `<div class="iw">Your load (${w} W) is more than this battery's inverter supports (up to ${inv.cap} W). Choose another battery, or talk to our expert for a bigger setup.</div>` : ''}` : `
      <div class="im">${esc(`${inv.system}V · ${inv.va} VA`)}</div>
      <div class="is">${esc(CALC.INV_TYPE || '')} · sized for your ${w} W load with ${Math.round(((CALC.INV_HEADROOM || 1.25) - 1) * 100)}% headroom</div>
      ${inv.over ? `<div class="iw">This load needs a bigger inverter than a ${inv.system}V system usually supports. Choose a higher-voltage battery, or talk to our expert.</div>` : ''}`}</div>`;
  }
  function syncQuoteBtn() {
    const b = $('#btnQuote'), ok = S.pick && S.pick !== '__expert' && load() && S.need;
    b.disabled = !ok;
    b.textContent = ok ? `Get quote for ${S.pick}` : (S.need ? 'Select a battery to get a quote' : 'Choose your backup hours');
  }
  function drawChips() {
    $('#hrsChips').innerHTML = (CALC.BACKUP_CHIPS || []).map(h =>
      `<button type="button" data-h="${h}" class="${!S.customH && S.need === h ? 'on' : ''}">${h} hrs</button>`).join('') +
      `<button type="button" data-h="custom" class="${S.customH ? 'on' : ''}">Custom</button>`;
    $('#customH').classList.toggle('hidden', !S.customH);
  }
  $('#hrsChips').onclick = e => {
    const b = e.target.closest('[data-h]'); if (!b) return;
    if (b.dataset.h === 'custom') {
      S.customH = true; S.need = Math.min(CALC.MAX_CUSTOM_HOURS || 48, +$('#cH').value || 0);
      setTimeout(() => $('#cH').focus(), 30);
    } else { S.customH = false; S.need = +b.dataset.h; }
    if (S.pick === '__expert') S.pick = '';
    update();
  };
  $('#cH').oninput = e => {
    e.target.value = e.target.value.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1');
    S.need = Math.min(CALC.MAX_CUSTOM_HOURS || 48, +e.target.value || 0);
    if (S.pick === '__expert') S.pick = '';
    update();
  };
  function drawPicked() {
    const items = S.mode === 'direct' ? [] : S.apps.filter(a => a.qty);
    const shown = items.slice(0, 6).map(a => `<span>${esc(a.name)} × ${a.qty}</span>`);
    if (items.length > 6) shown.push(`<span>+${items.length - 6} more</span>`);
    $('#picked').innerHTML = shown.join('');
  }

  function update() {
    const w = load();
    $('#loadVal').innerHTML = `${w}<small> W</small>`;
    $('#barLoad').textContent = w + ' W';
    $('#heavy').classList.toggle('hidden', w <= CALC.HEAVY_LOAD_W);
    $('#btnReset').classList.toggle('hidden', !w);
    drawChips(); drawPicked(); drawModels(); syncQuoteBtn(); syncBar();
    const hasResults = w > 0 && S.need > 0 && S.models && S.models.length > 0 && !S.modelsErr;
    $('#perks').classList.toggle('hidden', !hasResults || !(CALC.PERKS || []).length);
    $('#offer').classList.toggle('hidden', !hasResults || !CALC.OFFER_TEXT);
    $('#ctaLine').classList.toggle('hidden', !hasResults || !CALC.CTA_LINE);
  }
  const isVisible = el => { const r = el.getBoundingClientRect(); return r.top < innerHeight - 80 && r.bottom > 0; };
  function syncBar() {
    const show = load() > 0 && !$('#calcView').classList.contains('hidden') && !isVisible($('#resPanel'));
    $('#bar').classList.toggle('hidden', !show);
  }
  addEventListener('scroll', syncBar, { passive: true });
  addEventListener('resize', syncBar);
  $('#btnSee').onclick = () => $('#resPanel').scrollIntoView({ behavior: 'smooth', block: 'start' });

  $('#btnReset').onclick = () => {
    S.apps = S.apps.filter(a => !a.custom).map(a => ({ ...a, qty: 0 }));
    S.direct = 0; $('#dW').value = ''; S.pick = ''; S.need = 0; S.customH = false; $('#cH').value = '';
    drawApps(); update();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  $('#perks').innerHTML = `<h3>${esc(CALC.PERKS_TITLE || 'Why Litpax Lithium?')}</h3><ul>${(CALC.PERKS || []).map(p =>
    `<li><span class="pi">${ic(p.icon)}</span><div><b>${esc(p.title)}</b><span>${esc(p.text)}</span></div></li>`).join('')}</ul>`;
  $('#offer').innerHTML = `${ic('gift')}<span>${esc(CALC.OFFER_TEXT || '')}</span>`;
  $('#ctaLine').textContent = CALC.CTA_LINE || '';

  $('#calcNote').textContent = `Approximate backup at a constant load, using ${Math.round(CALC.DOD * 100)}% usable capacity and ${Math.round(CALC.EFFICIENCY * 100)}% inverter efficiency. Actual backup depends on your inverter, wiring and how appliances cycle on and off.`;

  /* ---------- quote ---------- */
  const summary = () => {
    const w = load(), m = S.pick === '__expert' ? null : ranked(w).find(x => x.code === S.pick);
    const items = S.mode === 'direct' ? 'Direct entry' : S.apps.filter(a => a.qty).map(a => `${a.name} x${a.qty}`).join(', ');
    const inv = m ? inverterFor(m, w) : null;
    // most important first — the CRM keeps only the first 500 characters of the note
    const text = `Backup Calculator — Needs ${hrsLabel(S.need)} backup at ${w} W. ` + (m
      ? `Selected: ${m.code} (${m.v}V ${m.ah}Ah), est. backup ${approx(m.h)}. Inverter: ${invText(inv)}.`
      : `No single battery fits — wants expert advice.`) + ` Appliances: ${items}.`;
    return { w, m, inv, text };
  };
  function show(view) {
    $('#calcView').classList.toggle('hidden', view !== 'calc');
    $('#quoteCard').classList.toggle('hidden', view !== 'quote');
    $('#doneCard').classList.toggle('hidden', view !== 'done');
    syncBar(); window.scrollTo(0, 0);
  }
  function openQuote() {
    if (!S.pick) return;
    const s = summary();
    $('#quoteSum').innerHTML = s.m
      ? `<div><div class="code">${esc(s.m.code)}</div><div class="spec">${s.w} W load · needs ${esc(hrsLabel(S.need))}<br>Inverter: ${esc(invText(s.inv))}</div></div><div class="hrs">${esc(approx(s.m.h))}</div>`
      : `<div><div class="code">Expert advice</div><div class="spec">${s.w} W load · needs ${esc(hrsLabel(S.need))} backup</div></div>`;
    show('quote');
    setTimeout(() => $('#fName').focus(), 100);
  }
  $('#btnQuote').onclick = openQuote;
  $('#btnBack').onclick = () => show('calc');

  $('#qForm').onsubmit = async e => {
    e.preventDefault();
    const err = $('#err'); err.textContent = '';
    const name = $('#fName').value.trim(), mobile = $('#fMobile').value.trim();
    const digits = mobile.replace(/\D/g, '');
    if (!name) { err.textContent = 'Please enter your name'; return $('#fName').focus(); }
    if (digits.length < 10 || digits.length > 15) { err.textContent = 'Please enter a valid mobile number'; return $('#fMobile').focus(); }
    if (!$('#fConsent').checked) { err.textContent = 'Please tick the consent box to continue'; return; }
    const s = summary(), btn = $('#btnSubmit');
    btn.disabled = true; btn.textContent = 'Submitting…';
    try {
      await api('register', {
        expoId, name, mobile, email: '', company: '', city: $('#fCity').value.trim(),
        note: s.text, consent: true, website: $('#hp').value, source: 'Backup Calculator',
        customerType: REG.customerTypes.find(t => /end customer/i.test(t)) || '',
        interest: [REG.products.find(x => /inverter/i.test(x)) || 'ESS / Inverter']
      });
      const L = [];
      const wa = String(REG.company.whatsapp || CALC.WA_NUMBER || '').replace(/\D/g, '');
      if (wa) {
        const msg = s.m
          ? `Hi Litpax, I'm ${name}. I used your backup calculator — my load is ${s.w} W and I need ${hrsLabel(S.need)} backup. I'm interested in ${s.m.code} (approx. ${fmtH(s.m.h)} backup) with a ${invText(s.inv)} inverter. Please share the price.`
          : `Hi Litpax, I'm ${name}. I used your backup calculator — my load is ${s.w} W and I need ${hrsLabel(S.need)} backup. Please suggest the right setup.`;
        L.push(`<a class="btn wa" href="https://wa.me/${wa}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">${ic('message-circle')} Chat on WhatsApp</a>`);
      }
      L.push(`<button type="button" class="btn line" id="btnAgain">${ic('rotate-ccw')} Calculate again</button>`);
      $('#links').innerHTML = L.join('');
      $('#btnAgain').onclick = () => location.reload();
      show('done');
    } catch (ex) {
      err.textContent = /fetch|network/i.test(ex.message) ? 'No internet connection. Please try again.' : ex.message;
      btn.disabled = false; btn.textContent = 'Get Quote';
    }
  };

  /* ---------- boot ---------- */
  function loadModels() {
    S.models = null; S.modelsErr = ''; drawModels();
    api('calcModels', {}).then(r => {
      S.models = (r.models || []).filter(m => m.v > 0 && m.ah > 0);
      S.inverters = (r.inverters || []).map(x => ({ ...x, battery: String(x.battery || '').toUpperCase(), va: +x.va || 0, maxW: +x.maxW || 0 }));
    }).catch(ex => {
      S.models = []; S.modelsErr = ex.message || String(ex);
      console.error('calcModels failed:', ex);
    }).finally(update);
  }
  drawApps(); update(); loadModels();

  api('regInfo', { expoId }).then(r => {
    REG = { company: r.company || {}, products: r.products || [], customerTypes: r.customerTypes || [] };
    if (REG.company.name) $('#coName').textContent = REG.company.name;
    if (r.consent) $('#consentText').textContent = r.consent;
    if (r.expo) { $('#expoTag').textContent = `${r.expo.name}${r.expo.stall ? ' · Stall ' + r.expo.stall : ''}`; $('#expoTag').classList.remove('hidden'); }
  }).catch(() => {});
})();
