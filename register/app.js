/* Litpax Expo CRM — visitor QR self-registration */
(function () {
  const $ = s => document.querySelector(s);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeUrl = u => (/^https?:\/\//i.test(String(u || '')) ? u : '');
  const expoId = new URLSearchParams(location.search).get('e') || '';
  const sel = { type: '', prod: [] };
  let company = {};
  $('#yr').textContent = new Date().getFullYear();

  const api = (action, data) => fetch(CONFIG.API_URL, {
    method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, data })
  }).then(r => r.json()).then(r => { if (!r.ok) throw new Error(r.error || 'Something went wrong'); return r; });

  function chips(box, list, multi, key) {
    box.innerHTML = list.map(v => `<button type="button" class="chip" data-v="${esc(v)}">${esc(v)}</button>`).join('');
    box.onclick = e => {
      const c = e.target.closest('.chip'); if (!c) return;
      const v = c.dataset.v;
      if (multi) { const i = sel[key].indexOf(v); i > -1 ? sel[key].splice(i, 1) : sel[key].push(v); }
      else sel[key] = sel[key] === v ? '' : v;
      [...box.children].forEach(x => x.classList.toggle('on', multi ? sel[key].includes(x.dataset.v) : sel[key] === x.dataset.v));
    };
  }

  api('regInfo', { expoId }).then(r => {
    company = r.company || {};
    $('#coName').textContent = company.name || 'Litpax Technology Pvt. Ltd.';
    $('#consentText').textContent = r.consent;
    if (r.expo) { $('#expoTag').textContent = `${r.expo.name}${r.expo.stall ? ' · Stall ' + r.expo.stall : ''}`; $('#expoTag').classList.remove('hidden'); }
    else if (expoId) { $('#sub').textContent = 'This expo registration has closed, but you can still leave your details and we will contact you.'; }
    chips($('#cType'), r.customerTypes || [], false, 'type');
    chips($('#cProd'), r.products || [], true, 'prod');
  }).catch(() => {
    $('#consentText').textContent = 'I agree that Litpax Technology may contact me by phone, WhatsApp or email about its products.';
    $('#err').textContent = 'Could not connect. Please check your internet and refresh the page.';
  });

  $('#regForm').onsubmit = async e => {
    e.preventDefault();
    const err = $('#err'); err.textContent = '';
    const name = $('#fName').value.trim(), mobile = $('#fMobile').value.trim(), email = $('#fEmail').value.trim();
    const digits = mobile.replace(/\D/g, '');
    if (!name) { err.textContent = 'Please enter your name'; return $('#fName').focus(); }
    if (digits.length < 10 || digits.length > 15) { err.textContent = 'Please enter a valid mobile number'; return $('#fMobile').focus(); }
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { err.textContent = 'Please check your email address'; return $('#fEmail').focus(); }
    if (!$('#fConsent').checked) { err.textContent = 'Please tick the consent box to continue'; return; }
    const btn = $('#btnSubmit');
    btn.disabled = true; btn.textContent = 'Submitting…';
    try {
      await api('register', {
        expoId, name, mobile, email, company: $('#fCompany').value.trim(), city: $('#fCity').value.trim(), note: $('#fNote').value.trim(),
        customerType: sel.type, interest: sel.prod, consent: true, website: $('#hp').value
      });
      const L = [];
      if (safeUrl(company.catalogue)) L.push(`<a class="btn" href="${esc(company.catalogue)}" target="_blank" rel="noopener">View Product Catalogue</a>`);
      if (safeUrl(company.website)) L.push(`<a class="btn line" href="${esc(company.website)}" target="_blank" rel="noopener">Visit Website</a>`);
      if (company.phone) L.push(`<a class="btn line" href="tel:${esc(String(company.phone).replace(/[^\d+]/g, ''))}">Call ${esc(company.phone)}</a>`);
      $('#links').innerHTML = L.join('');
      $('#formCard').classList.add('hidden');
      $('#doneCard').classList.remove('hidden');
      window.scrollTo(0, 0);
    } catch (ex) {
      err.textContent = /fetch|network/i.test(ex.message) ? 'No internet connection. Please try again.' : ex.message;
      btn.disabled = false; btn.textContent = 'Submit';
    }
  };
})();
