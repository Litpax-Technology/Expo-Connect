/* Litpax Expo — Inverter battery backup calculator (public, no login) */
(function () {
  const $ = s => document.querySelector(s);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const expoId = new URLSearchParams(location.search).get('e') || '';
  let REG = { company: {}, products: [], customerTypes: [] };   // from regInfo
  $('#yr').textContent = new Date().getFullYear();

  const S = {
    mode: 'list',
    apps: CALC.APPLIANCES.map(a => ({ ...a, qty: 0 })),
    direct: 0,
    models: null,   // null = loading, [] = none
    pick: ''        // selected model code
  };

  const api = (action, data) => fetch(CONFIG.API_URL, {
    method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, data })
  }).then(r => r.json()).then(r => { if (!r.ok) throw new Error(r.error || 'Something went wrong'); return r; });

  /* ---------- calc ---------- */
  const load = () => S.mode === 'direct' ? S.direct : S.apps.reduce((t, a) => t + a.w * a.qty, 0);
  const wh = m => m.v * m.ah;
  const hours = (m, w) => w > 0 ? (wh(m) * CALC.DOD * CALC.EFFICIENCY) / w : 0;
  const fmtH = h => {
    if (h >= CALC.MAX_HOURS) return CALC.MAX_HOURS + '+ hrs';  // shown without the ~ prefix
    const tot = Math.round(h * 60), hh = Math.floor(tot / 60), mm = tot % 60;
    if (!hh) return mm + ' min';
    return hh + ' hr' + (hh > 1 ? 's' : '') + (mm ? ' ' + mm + ' min' : '');
  };
  const kwh = m => (wh(m) / 1000).toFixed(2).replace(/\.?0+$/, '') + ' kWh';
  const ranked = w => (S.models || []).map(m => ({ ...m, h: hours(m, w) })).sort((a, b) => b.h - a.h);

  /* ---------- appliance list ---------- */
  function drawApps() {
    $('#apps').innerHTML = S.apps.map((a, i) => `
      <div class="app${a.qty ? ' on' : ''}">
        <span class="ic">${esc(a.icon || '🔌')}</span>
        <span class="nm"><b>${esc(a.name)}</b><span>${a.w} W each</span></span>
        ${a.custom ? `<button type="button" class="rm" data-rm="${i}" aria-label="Remove">×</button>` : ''}
        <span class="qty">
          <button type="button" data-d="-1" data-i="${i}" aria-label="Less">−</button>
          <output>${a.qty}</output>
          <button type="button" class="plus" data-d="1" data-i="${i}" aria-label="More">+</button>
        </span>
      </div>`).join('');
  }
  $('#apps').onclick = e => {
    const rm = e.target.closest('[data-rm]');
    if (rm) { S.apps.splice(+rm.dataset.rm, 1); drawApps(); return update(); }
    const b = e.target.closest('[data-d]'); if (!b) return;
    const a = S.apps[+b.dataset.i];
    a.qty = Math.max(0, Math.min(99, a.qty + +b.dataset.d));
    drawApps(); update();
  };

  $('#cAdd').onclick = () => {
    const name = $('#cName').value.trim(), w = Math.round(+$('#cW').value);
    if (!name) return $('#cName').focus();
    if (!(w > 0 && w <= 10000)) return $('#cW').focus();
    S.apps.push({ name, w, icon: '🔌', qty: 1, custom: true });
    $('#cName').value = ''; $('#cW').value = '';
    drawApps(); update();
  };

  document.querySelector('.mode').onclick = e => {
    const b = e.target.closest('[data-mode]'); if (!b) return;
    S.mode = b.dataset.mode;
    document.querySelectorAll('.mode button').forEach(x => x.classList.toggle('on', x === b));
    $('#listMode').classList.toggle('hidden', S.mode !== 'list');
    $('#directMode').classList.toggle('hidden', S.mode !== 'direct');
    update();
  };
  $('#dW').oninput = e => { S.direct = Math.max(0, Math.min(50000, Math.round(+e.target.value.replace(/\D/g, '') || 0))); update(); };

  /* ---------- results ---------- */
  function drawModels(w) {
    const box = $('#models');
    if (S.models === null) { box.innerHTML = '<p class="muted">Loading batteries…</p>'; return; }
    if (!S.models.length) { box.innerHTML = '<p class="muted">No battery models available right now. Please talk to our team at the stall.</p>'; return; }
    const list = ranked(w), max = list[0].h || 1;
    box.innerHTML = list.map((m, i) => `
      <label class="mdl${S.pick === m.code ? ' on' : ''}">
        <input type="radio" name="mdl" value="${esc(m.code)}"${S.pick === m.code ? ' checked' : ''}>
        ${i === 0 ? '<span class="best">LONGEST BACKUP</span>' : ''}
        <div class="top">
          <div><div class="code">${esc(m.code)}</div><div class="spec">${m.v}V · ${m.ah}Ah · ${kwh(m)}${m.chem ? ' · ' + esc(m.chem) : ''}</div></div>
          <div class="hrs">${m.h >= CALC.MAX_HOURS ? '' : '~'}${fmtH(m.h)}</div>
        </div>
        <div class="meter"><i style="width:${Math.max(4, Math.min(100, (m.h / max) * 100))}%"></i></div>
      </label>`).join('');
  }
  $('#models').onchange = e => {
    if (e.target.name !== 'mdl') return;
    S.pick = e.target.value;
    document.querySelectorAll('.mdl').forEach(x => x.classList.toggle('on', x.querySelector('input').checked));
    syncQuoteBtn();
  };
  function syncQuoteBtn() {
    const b = $('#btnQuote');
    b.disabled = !S.pick;
    b.textContent = S.pick ? `Get quote for ${S.pick}` : 'Select a battery to get a quote';
  }

  function update() {
    const w = load();
    $('#barLoad').textContent = w + ' W';
    $('#loadVal').textContent = w + ' W';
    syncBar();
    $('#heavy').classList.toggle('hidden', w <= CALC.HEAVY_LOAD_W);
    if (!w) { $('#resCard').classList.add('hidden'); S.pick = ''; syncQuoteBtn(); return; }
    if (!$('#resCard').classList.contains('hidden')) drawModels(w);
  }
  const isVisible = el => { const r = el.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; };
  // bar only on the calculator screen, with a load, and while the results card is not on screen
  function syncBar() {
    const res = $('#resCard');
    const show = load() > 0 && !$('#loadCard').classList.contains('hidden') && (res.classList.contains('hidden') || !isVisible(res));
    $('#bar').classList.toggle('hidden', !show);
  }
  addEventListener('scroll', syncBar, { passive: true });

  $('#btnSee').onclick = () => {
    $('#resCard').classList.remove('hidden');
    drawModels(load());
    $('#resCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(update, 400);
  };

  $('#btnReset').onclick = () => {
    S.apps = S.apps.filter(a => !a.custom).map(a => ({ ...a, qty: 0 }));
    S.direct = 0; $('#dW').value = ''; S.pick = '';
    drawApps(); update();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  $('#calcNote').textContent = `Backup shown is approximate — based on ${Math.round(CALC.DOD * 100)}% usable capacity and ${Math.round(CALC.EFFICIENCY * 100)}% inverter efficiency at a constant load. Actual backup depends on your inverter, wiring and how appliances run (fridge/cooler cycle on and off).`;

  /* ---------- quote ---------- */
  const summary = () => {
    const w = load(), m = ranked(w).find(x => x.code === S.pick);
    const items = S.mode === 'direct' ? 'Direct entry' : S.apps.filter(a => a.qty).map(a => `${a.name} x${a.qty}`).join(', ');
    return { w, m, items, text: `Backup Calculator — Load: ${w} W (${items}). Selected: ${m.code} (${m.v}V ${m.ah}Ah), est. backup ~${fmtH(m.h)}.` };
  };

  $('#btnQuote').onclick = () => {
    if (!S.pick) return;
    const s = summary();
    $('#quoteSum').innerHTML = `<b>${esc(s.m.code)}</b> for a <b>${s.w} W</b> load — approx. <b>${esc(fmtH(s.m.h))}</b> backup.`;
    $('#loadCard').classList.add('hidden'); $('#resCard').classList.add('hidden'); $('#bar').classList.add('hidden');
    $('#quoteCard').classList.remove('hidden');
    window.scrollTo(0, 0);
  };
  $('#btnBack').onclick = () => {
    $('#quoteCard').classList.add('hidden');
    $('#loadCard').classList.remove('hidden'); $('#resCard').classList.remove('hidden');
    drawModels(load()); update();
    $('#resCard').scrollIntoView({ block: 'start' });
  };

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
        const msg = `Hi Litpax, I'm ${name}. I used your backup calculator — my load is ${s.w} W and I'm interested in ${s.m.code} (approx. ${fmtH(s.m.h)} backup). Please share the price.`;
        L.push(`<a class="btn" href="https://wa.me/${wa}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">Chat on WhatsApp</a>`);
      }
      L.push('<button type="button" class="btn line" id="btnAgain">Calculate again</button>');
      $('#links').innerHTML = L.join('');
      $('#btnAgain').onclick = () => location.reload();
      $('#quoteCard').classList.add('hidden');
      $('#doneCard').classList.remove('hidden');
      window.scrollTo(0, 0);
    } catch (ex) {
      err.textContent = /fetch|network/i.test(ex.message) ? 'No internet connection. Please try again.' : ex.message;
      btn.disabled = false; btn.textContent = 'Get Quote';
    }
  };

  /* ---------- boot ---------- */
  drawApps(); update(); syncQuoteBtn();

  api('calcModels', {}).then(r => {
    S.models = (r.models || []).filter(m => m.v > 0 && m.ah > 0);
  }).catch(() => { S.models = []; })
    .finally(() => { if (!$('#resCard').classList.contains('hidden')) drawModels(load()); });

  api('regInfo', { expoId }).then(r => {
    REG = { company: r.company || {}, products: r.products || [], customerTypes: r.customerTypes || [] };
    const c = REG.company;
    if (c.name) $('#coName').textContent = c.name;
    if (r.consent) $('#consentText').textContent = r.consent;
    if (r.expo) { $('#expoTag').textContent = `${r.expo.name}${r.expo.stall ? ' · Stall ' + r.expo.stall : ''}`; $('#expoTag').classList.remove('hidden'); }
  }).catch(() => {});
})();
