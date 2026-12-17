const state = { section: 'all', q: '', data: null };

const el = (s, r = document) => r.querySelector(s);
const fmt = n => n.toLocaleString('ar-EG');
const money = (p, cur) => `${fmt(p)} ${cur}`;

function priceHTML(p, cur) {
  const old = p.oldPrice ? `<span class="p-old">${money(p.oldPrice, cur)}</span>` : '';
  if (p.priceNote) return `<span class="p-note">${p.priceNote}</span>${old}`;
  return `<span class="p-now">${money(p.price, cur)}</span>${old}`;
}

function cardHTML(p, secName, cur) {
  const opts = [
    ...(p.colors || []).map(c => `<span class="opt">${c}</span>`),
    ...(p.sizes || []).map(s => `<span class="opt size">${s}</span>`)
  ].join('');
  return `<button class="card" data-id="${p.id}" aria-label="${p.name}">
    <div class="card-img">
      <img src="${p.images[0]}" alt="${p.name}" loading="lazy" decoding="async">
      <span class="badge-sec">${secName}</span>
      <span class="badge-pics">${fmt(p.images.length)} صور</span>
    </div>
    <div class="card-body">
      <h3 class="card-name">${p.name}</h3>
      <div class="card-price">${priceHTML(p, cur)}</div>
      ${opts ? `<div class="card-opts">${opts}</div>` : ''}
    </div>
  </button>`;
}

function matches(p, secName, q) {
  if (state.section !== 'all' && p.section !== state.section) return false;
  if (!q) return true;
  const hay = [p.name, p.desc || '', secName, ...(p.colors || []), ...(p.sizes || [])].join(' ').toLowerCase();
  return hay.includes(q);
}

function render() {
  const { products, sections, brand } = state.data;
  const secOf = id => (sections.find(s => s.id === id) || {}).name || '';
  const q = state.q.trim().toLowerCase();
  const list = products.filter(p => matches(p, secOf(p.section), q));

  el('#grid').innerHTML = list.map(p => cardHTML(p, secOf(p.section), brand.currency)).join('');
  el('#empty').hidden = list.length > 0;
  el('#count').textContent = list.length
    ? `${fmt(list.length)} منتج${state.section === 'all' ? '' : ' في ' + secOf(state.section)}`
    : '';
  document.querySelectorAll('.card').forEach(c => c.addEventListener('click', () => openLB(c.dataset.id)));
}

function buildChips() {
  const { sections, products } = state.data;
  const chips = [{ id: 'all', name: 'الكل' }, ...sections.filter(s => products.some(p => p.section === s.id))];
  el('#chips').innerHTML = chips.map(s =>
    `<button class="chip${state.section === s.id ? ' on' : ''}" data-sec="${s.id}">${s.name}</button>`).join('');
  document.querySelectorAll('.chip').forEach(c => c.addEventListener('click', () => {
    state.section = c.dataset.sec;
    buildChips(); render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }));
}

/* lightbox */
let lb = { p: null, i: 0 };

function openLB(id) {
  const p = state.data.products.find(x => x.id === id);
  if (!p) return;
  lb = { p, i: 0 };
  el('#lb').hidden = false;
  document.body.classList.add('lb-open');
  paintLB();
}
function paintLB() {
  const { p, i } = lb;
  const img = el('#lbImg');
  img.src = `${p.images[i]}`;
  img.alt = `${p.name} — صورة ${i + 1}`;
  el('#lbName').textContent = p.name;
  el('#lbCount').textContent = `${i + 1} / ${p.images.length}`;
  const cur = state.data.brand.currency;
  const oldP = p.oldPrice ? ` <s style="opacity:.55">${money(p.oldPrice, cur)}</s>` : '';
  el('#lbPrice').innerHTML = p.priceNote ? p.priceNote + oldP
    : `${money(p.price, cur)}${oldP}`;
  el('#lbDots').innerHTML = p.images.map((_, k) => `<button class="dot${k === i ? ' on' : ''}" data-k="${k}" aria-label="صورة ${k + 1}"></button>`).join('');
  document.querySelectorAll('.dot').forEach(d => d.addEventListener('click', () => { lb.i = +d.dataset.k; paintLB(); }));
  const single = p.images.length < 2;
  el('#lbPrev').style.display = single ? 'none' : '';
  el('#lbNext').style.display = single ? 'none' : '';
}
function step(d) {
  if (!lb.p) return;
  lb.i = (lb.i + d + lb.p.images.length) % lb.p.images.length;
  paintLB();
}
function closeLB() {
  el('#lb').hidden = true;
  document.body.classList.remove('lb-open');
  lb.p = null;
}

function wire() {
  el('#lbClose').addEventListener('click', closeLB);
  el('#lbPrev').addEventListener('click', () => step(-1));
  el('#lbNext').addEventListener('click', () => step(1));
  el('#lb').addEventListener('click', e => { if (e.target.id === 'lb') closeLB(); });
  document.addEventListener('keydown', e => {
    if (el('#lb').hidden) return;
    if (e.key === 'Escape') closeLB();
    if (e.key === 'ArrowLeft') step(1);
    if (e.key === 'ArrowRight') step(-1);
  });
  let x0 = null;
  el('#lb').addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
  el('#lb').addEventListener('touchend', e => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 40) step(dx > 0 ? -1 : 1);
    x0 = null;
  });
  let t;
  el('#q').addEventListener('input', e => {
    clearTimeout(t);
    t = setTimeout(() => { state.q = e.target.value; render(); }, 120);
  });
}

fetch('products.json')
  .then(r => r.json())
  .then(d => {
    state.data = d;
    const wa = d.brand.whatsapp;
    ['#waTop', '#waFoot', '#lbOrder'].forEach(s => el(s).href = wa);
    el('#lbOrder').target = '_blank';
    el('#lbOrder').rel = 'noopener';
    buildChips(); render(); wire();
  })
  .catch(err => {
    el('#grid').innerHTML = '<p class="empty">مش قادرين نحمّل الكتالوج. جرّب تحديث الصفحة.</p>';
    console.error(err);
  });

/* ---- visit counter (free, no account, no cookies) ---- */
const CNT_API = 'https://abacus.jasoncameron.dev';
const CNT_NS = 'desha-glow-k7q2m9';
function cntHit(key) {
  try { fetch(`${CNT_API}/hit/${CNT_NS}/${key}`, { cache: 'no-store' }).catch(() => {}); } catch (e) {}
}
let counted = false;
function countEntry() {
  if (counted) return;
  counted = true;
  cntHit('opens');
  try {
    if (!localStorage.getItem('dg_v1')) { localStorage.setItem('dg_v1', '1'); cntHit('visitors'); }
  } catch (e) { cntHit('visitors'); }
}
if (!document.getElementById('intro')) countEntry();
document.addEventListener('dg:entered', countEntry, { once: true });
