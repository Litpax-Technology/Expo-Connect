(function () {
  const $ = s => document.querySelector(s);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeUrl = u => (/^https?:\/\//i.test(String(u || '')) ? u : '');
  const ICON = {
    phone: '<svg viewBox="0 0 24 24"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/></svg>',
    mail: '<svg viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/></svg>',
    web: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20"/></svg>',
    pin: '<svg viewBox="0 0 24 24"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/></svg>',
    bat: '<svg viewBox="0 0 24 24"><rect x="2" y="7" width="17" height="10" rx="2"/><path d="M22 11v2M6 10v4M10 10v4M14 10v4"/></svg>',
    chev: '<svg class="chev" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg>'
  };

  /* Scroll reveal */
  const io = 'IntersectionObserver' in window
    ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .12 })
    : null;
  document.querySelectorAll('.reveal').forEach(el => io ? io.observe(el) : el.classList.add('in'));

  const toast = msg => { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2200); };
  $('#yr').textContent = new Date().getFullYear();

  const id = new URLSearchParams(location.search).get('id') || '';
  fetch(CONFIG.API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: 'welcome', data: { id } })
  })
    .then(r => r.json())
    .then(r => { if (!r.ok) throw new Error(r.error); render(r.visitor, r.company); })
    .catch(() => {
      $('#vName').textContent = 'Litpax';
      $('#eyebrow').textContent = 'Welcome to';
      $('#thanks').textContent = 'We could not load your page right now. Please check your connection and try again.';
      $('#cList').innerHTML = '';
      ['#prodCard', '#ctaCard'].forEach(s => $(s).classList.add('hidden'));
    });

  function initials(n) {
    const p = String(n).trim().split(/\s+/).filter(Boolean);
    return ((p[0] || '')[0] || '').concat(p.length > 1 ? p[p.length - 1][0] : '').toUpperCase();
  }

  function render(v, c) {
    const name = v && v.name ? v.name : '';

    // Hero
    if (name) {
      $('#vName').textContent = name;
      $('#mono').textContent = initials(name);
      $('#mono').classList.add('pop');
      document.title = `Welcome, ${name} · Litpax Technology`;
    } else {
      $('#eyebrow').textContent = 'Welcome to';
      $('#vName').textContent = 'Litpax';
    }
    if (v && v.expo) { $('#expoName').textContent = v.expo; $('#expoChip').classList.remove('hidden'); }
    $('#thanks').textContent = v
      ? `Thank you for visiting the Litpax Technology booth.${v.company ? ` It was a pleasure meeting you and the ${v.company} team.` : ' It was a pleasure meeting you.'}`
      : `Here's everything you need to stay connected with us.`;

    // Contact card
    $('#cName').textContent = c.name;
    $('#cTag').textContent = c.tagline || '';
    $('#cFoot').textContent = c.name;
    const items = [
      ['phone', 'Toll-free', c.phone, c.phone ? 'tel:' + c.phone.replace(/\s/g, '') : ''],
      ['mail', 'Email', c.email, c.email ? 'mailto:' + c.email : ''],
      ['web', 'Website', safeUrl(c.website) ? c.website.replace(/^https?:\/\//i, '').replace(/\/$/, '') : '', safeUrl(c.website)],
      ['pin', 'Address', c.address, c.address ? 'https://maps.google.com/?q=' + encodeURIComponent(c.address) : '']
    ].filter(x => x[2]);
    $('#cList').innerHTML = items.map(([ic, lb, val, href], i) => {
      const ext = ic === 'web' || ic === 'pin' ? ' target="_blank" rel="noopener"' : '';
      return `<li style="--i:${i}"><a class="row" href="${esc(href)}"${ext}><span class="ic">${ICON[ic]}</span><span class="rt"><span class="rl">${lb}</span><span class="rv">${esc(val)}</span></span>${ICON.chev}</a></li>`;
    }).join('');

    if (c.phone) $('#btnCall').href = 'tel:' + c.phone.replace(/\s/g, ''); else $('#btnCall').remove();
    $('#btnSave').onclick = () => { saveVcf(c); toast('Contact saved'); };

    // Products
    const prods = c.products || [];
    if (prods.length) {
      $('#prods').innerHTML = prods.map((p, i) =>
        `<div class="prod" style="--i:${i}"><span class="pi">${ICON.bat}</span><span class="pn">${esc(p)}</span><span class="pnum">${String(i + 1).padStart(2, '0')}</span></div>`).join('');
    } else $('#prodCard').remove();

    // CTA
    if (safeUrl(c.catalogue)) $('#btnCatalogue').href = c.catalogue; else $('#btnCatalogue').remove();
    if (safeUrl(c.website)) $('#btnWeb').href = c.website; else $('#btnWeb').remove();
    if (c.whatsapp) {
      const hi = v
        ? `Hi Litpax team, this is ${name || 'a visitor'}${v.company ? ' from ' + v.company : ''}. We met at ${v.expo}.`
        : 'Hi Litpax team, I would like to know more about your products.';
      $('#btnWa').href = `https://wa.me/${c.whatsapp}?text=${encodeURIComponent(hi)}`;
    } else $('#btnWa').remove();
    if (!document.querySelector('#ctaCard .btn')) $('#ctaCard').remove();
  }

  function saveVcf(c) {
    const e = s => String(s || '').replace(/([,;\\])/g, '\\$1');
    const vcf = [
      'BEGIN:VCARD', 'VERSION:3.0', `FN:${e(c.name)}`, `ORG:${e(c.name)}`,
      c.phone ? `TEL;TYPE=WORK,VOICE:${c.phone}` : '',
      c.whatsapp ? `TEL;TYPE=CELL:+${c.whatsapp}` : '',
      c.email ? `EMAIL;TYPE=WORK:${c.email}` : '',
      safeUrl(c.website) ? `URL:${c.website}` : '',
      c.address ? `ADR;TYPE=WORK:;;${e(c.address)};;;;` : '',
      'END:VCARD'
    ].filter(Boolean).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([vcf], { type: 'text/vcard' }));
    a.download = 'Litpax-Technology.vcf';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
})();
