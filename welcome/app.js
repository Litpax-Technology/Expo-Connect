(function () {
  const $ = s => document.querySelector(s);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeUrl = u => (/^https?:\/\//i.test(String(u || '')) ? u : '');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ICONS = {
    phone: '<svg viewBox="0 0 24 24"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/></svg>',
    mail: '<svg viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/></svg>',
    web: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20"/></svg>',
    pin: '<svg viewBox="0 0 24 24"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/></svg>'
  };

  /* ---------- Sparks in hero ---------- */
  const sparks = $('#sparks');
  if (!reduce) {
    const colors = ['#ec5355', '#f2794f', '#f5d14a', '#ffffff'];
    let html = '';
    for (let i = 0; i < 22; i++) {
      const s = (Math.random() * 3 + 2).toFixed(1);
      html += `<i class="spark" style="left:${(Math.random() * 100).toFixed(1)}%;--s:${s}px;--c:${colors[i % 4]};--t:${(Math.random() * 6 + 6).toFixed(1)}s;--dl:${(Math.random() * 8).toFixed(1)}s;--dx:${(Math.random() * 120 - 60).toFixed(0)}px"></i>`;
    }
    sparks.innerHTML = html;
  }

  /* ---------- Intro → hero ---------- */
  const t0 = Date.now();
  const MIN_INTRO = reduce ? 0 : 2000;
  let introDone = false;
  document.body.classList.add('locked');
  function endIntro() {
    if (introDone) return;
    introDone = true;
    const wait = Math.max(0, MIN_INTRO - (Date.now() - t0));
    setTimeout(() => {
      $('#intro').classList.add('out');
      document.body.classList.remove('locked');
      document.body.classList.add('ready');
      setTimeout(() => $('#intro').remove(), 800);
    }, wait);
  }
  setTimeout(endIntro, 4500);                      // never block longer than this

  /* ---------- Scroll reveal ---------- */
  const io = 'IntersectionObserver' in window
    ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .12 })
    : null;
  document.querySelectorAll('.reveal').forEach(el => io ? io.observe(el) : el.classList.add('in'));

  /* ---------- Card tilt (desktop) ---------- */
  const card = $('#vcard');
  if (!reduce && window.matchMedia('(hover:hover)').matches) {
    card.addEventListener('mousemove', e => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      card.style.transform = `perspective(900px) rotateY(${x * 8}deg) rotateX(${-y * 8}deg)`;
    });
    card.addEventListener('mouseleave', () => { card.style.transform = ''; });
  }

  /* ---------- Load data ---------- */
  const id = new URLSearchParams(location.search).get('id') || '';
  fetch(CONFIG.API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: 'welcome', data: { id } })
  })
    .then(r => r.json())
    .then(r => { if (!r.ok) throw new Error(r.error); render(r.visitor, r.company); })
    .catch(() => {
      setName('Litpax', 'Welcome to');
      $('#thanks').textContent = 'We could not load your page right now. Please check your connection and try again.';
      $('#cList').innerHTML = '';
      ['#prodWrap', '#ctaWrap', '#ticker'].forEach(s => $(s).classList.add('hidden'));
    })
    .finally(endIntro);

  function setName(name, hello) {
    $('#tHello').textContent = hello;
    let i = 0;
    $('#tName').innerHTML = String(name).split(/\s+/).filter(Boolean).map(w =>
      `<span class="word">${[...w].map(ch => `<span class="ch" style="--i:${i++}">${esc(ch)}</span>`).join('')}</span>`).join(' ');
  }

  function render(v, c) {
    const name = v && v.name ? v.name : '';
    if (name) { setName(name, 'Welcome,'); document.title = `Welcome, ${name} · Litpax Technology`; }
    else setName('Litpax', 'Welcome to');
    $('#expoLine').textContent = v && v.expo ? `Great meeting you at ${v.expo}` : (c.tagline || 'Lithium Battery Solutions');
    $('#thanks').textContent = v
      ? (v.company
          ? `Thank you for visiting our booth. We're excited about what we can build together with ${v.company}.`
          : `Thank you for visiting our booth. Here's everything you need to stay connected with us.`)
      : `Here's everything you need to stay connected with us.`;

    $('#cName').textContent = c.name;
    $('#cTag').textContent = c.tagline || '';
    $('#cFoot').textContent = c.name;
    $('#yr').textContent = new Date().getFullYear();

    const items = [
      ['phone', c.phone, c.phone ? 'tel:' + c.phone.replace(/\s/g, '') : ''],
      ['mail', c.email, c.email ? 'mailto:' + c.email : ''],
      ['web', safeUrl(c.website) ? c.website.replace(/^https?:\/\//i, '').replace(/\/$/, '') : '', safeUrl(c.website)],
      ['pin', c.address, c.address ? 'https://maps.google.com/?q=' + encodeURIComponent(c.address) : '']
    ].filter(x => x[1]);
    $('#cList').innerHTML = items.map(([ic, text, href], i) =>
      `<li style="--i:${i}"><span class="ic">${ICONS[ic]}</span>${href ? `<a href="${esc(href)}" ${ic === 'web' || ic === 'pin' ? 'target="_blank" rel="noopener"' : ''}>${esc(text)}</a>` : esc(text)}</li>`).join('');
    if (!items.length) $('#cList').remove();

    if (c.phone) $('#btnCall').href = 'tel:' + c.phone.replace(/\s/g, ''); else $('#btnCall').remove();
    $('#btnSave').onclick = e => { burst(e); saveVcf(c); };

    const prods = c.products || [];
    if (prods.length) {
      $('#prods').innerHTML = prods.map((p, i) =>
        `<div class="prod" style="--i:${i}"><span class="p-bat">${[0, 1, 2, 3].map(j => `<i style="--j:${j}"></i>`).join('')}</span><div><small>${String(i + 1).padStart(2, '0')}</small><b>${esc(p)}</b></div></div>`).join('');
      const words = prods.concat(c.tagline ? [c.tagline] : []);
      const strip = words.map(w => `<span>${esc(w)}</span>`).join('');
      $('#tickerTrack').innerHTML = strip + strip;
    } else { $('#prodWrap').remove(); $('#ticker').remove(); }

    if (safeUrl(c.catalogue)) $('#btnCatalogue').href = c.catalogue; else $('#btnCatalogue').remove();
    if (safeUrl(c.website)) $('#btnWeb').href = c.website; else $('#btnWeb').remove();
    if (c.whatsapp) {
      const hi = v
        ? `Hi Litpax team, this is ${name || 'a visitor'}${v.company ? ' from ' + v.company : ''}. We met at ${v.expo}.`
        : 'Hi Litpax team, I would like to know more about your products.';
      $('#btnWa').href = `https://wa.me/${c.whatsapp}?text=${encodeURIComponent(hi)}`;
    } else $('#btnWa').remove();
    if (!document.querySelector('.cta-btns a')) $('#ctaWrap').remove();
  }

  function burst(e) {
    if (reduce) return;
    const colors = ['#ec5355', '#f2794f', '#f5d14a'];
    for (let i = 0; i < 14; i++) {
      const d = document.createElement('i');
      const a = (Math.PI * 2 * i) / 14, r = 50 + Math.random() * 40;
      d.className = 'burst';
      d.style.cssText = `left:${e.clientX - 4}px;top:${e.clientY - 4}px;background:${colors[i % 3]};--bx:${Math.cos(a) * r}px;--by:${Math.sin(a) * r}px`;
      document.body.appendChild(d);
      setTimeout(() => d.remove(), 900);
    }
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
