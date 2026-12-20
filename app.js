const state = { section: 'all', q: '', data: null, pending: null, qty: 1 };

/* ---- order store (Supabase, public read blocked; insert-only for visitors) ---- */
const SB_URL = 'https://zxqhpwutinfineuldsuf.supabase.co';
const SB_KEY = 'sb_publishable_Y3oxB3bDqNMJyzjyuyJszA_kR2WMhgw';

const el = (s, r = document) => r.querySelector(s);
const fmt = n => n.toLocaleString('ar-EG');
const money = (p, cur) => `${fmt(p)} ${cur}`;
const plainPrice = p => p.priceNote ? p.priceNote : (typeof p.price === 'number' ? money(p.price, state.data.brand.currency) : 'عند الطلب');

const arabicDigits = v => String(v || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
function sizePrice(size) {
  const m = arabicDigits(size).match(/(\d+)\s*ج\.م/);
  return m ? Number(m[1]) : null;
}
function pairPrice(p) {
  if (!p.priceNote || !p.priceNote.includes('للاتنين')) return null;
  const nums = arabicDigits(p.priceNote).match(/\d+/g);
  return nums && nums.length > 1 ? Number(nums[1]) : null;
}
function unitPrice(p, size) {
  return sizePrice(size) ?? (typeof p.price === 'number' ? p.price : null);
}
function orderTotal(p, qty, size) {
  const unit = unitPrice(p, size);
  if (unit === null) return null;
  const pair = size ? null : pairPrice(p);
  if (pair) return Math.floor(qty / 2) * pair + (qty % 2) * unit;
  return unit * qty;
}
function selectedSize() {
  return el('#ordSizeWrap').hidden ? null : el('#ordSize').value;
}
function paintOrderTotal() {
  const p = state.pending;
  if (!p) return;
  el('#ordQty').textContent = fmt(state.qty);
  const total = orderTotal(p, state.qty, selectedSize());
  el('#ordTotal').innerHTML = total === null
    ? '<span>الإجمالي</span><strong>هيتأكد على واتساب</strong>'
    : `<span>إجمالي المنتجات (${fmt(state.qty)} قطعة)</span><strong>${money(total, state.data.brand.currency)}</strong><small>من غير رسوم التوصيل</small>`;
}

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
  return `<article class="card" data-id="${p.id}">
    <div class="card-img" data-act="pics" data-id="${p.id}" role="button" tabindex="0" aria-label="صور ${p.name}">
      <img src="${p.images[0]}" alt="${p.name}" loading="lazy" decoding="async">
      <span class="badge-sec">${secName}</span>
      <span class="badge-pics">${fmt(p.images.length)} صور</span>
    </div>
    <div class="card-body" data-act="pics" data-id="${p.id}" role="button" tabindex="0" aria-label="شوف ${p.name}">
      <h3 class="card-name">${p.name}</h3>
      <div class="card-price">${priceHTML(p, cur)}</div>
      ${p.desc ? `<p class="card-desc">${p.desc}</p>` : ''}
      ${opts ? `<div class="card-opts">${opts}</div>` : ''}
      <button class="btn-order" type="button" data-act="order" data-id="${p.id}">اطلب</button>
    </div>
  </article>`;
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
  el('#lbDesc').textContent = p.desc || '';
  el('#lbDesc').hidden = !p.desc;
  const lbOpts = [...(p.colors || []), ...(p.sizes || [])];
  el('#lbOpts').innerHTML = lbOpts.map(o => `<span>${o}</span>`).join('');
  el('#lbOpts').hidden = !lbOpts.length;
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

/* ---- order form ---- */
function orderText(p, o) {
  const lines = [
    `طلب: ${p.name}`,
    o.color ? `اللون: ${o.color}` : '',
    o.size ? `المقاس: ${o.size}` : '',
    `الكمية: ${o.quantity}`,
    `سعر المنتج: ${plainPrice(p)}`,
    o.total === null ? 'الإجمالي: هيتأكد على واتساب (من غير التوصيل)' : `إجمالي المنتجات: ${money(o.total, state.data.brand.currency)} (من غير التوصيل)`,
    `الاسم: ${o.customer_name}`,
    `الرقم: ${o.phone}`,
    `العنوان: ${o.address}`,
    o.note ? `ملاحظات: ${o.note}` : ''
  ].filter(Boolean);
  return lines.join('\n');
}

function openOrder(id) {
  const p = state.data.products.find(x => x.id === id);
  if (!p) return;
  state.pending = p;
  state.qty = 1;
  el('#ordImg').src = p.images[0];
  el('#ordImg').alt = p.name;
  el('#ordTitle').textContent = p.name;
  el('#ordPrice').textContent = plainPrice(p);
  const cw = el('#ordColorWrap'), sw = el('#ordSizeWrap');
  if (p.colors && p.colors.length) {
    el('#ordColor').innerHTML = p.colors.map(c => `<option>${c}</option>`).join('');
    cw.hidden = false;
  } else { cw.hidden = true; }
  if (p.sizes && p.sizes.length) {
    el('#ordSize').innerHTML = p.sizes.map(s => `<option>${s}</option>`).join('');
    sw.hidden = false;
  } else { sw.hidden = true; }
  paintOrderTotal();
  el('#ordErr').hidden = true;
  el('#ordForm').hidden = false;
  el('#ordDone').hidden = true;
  el('#ordSend').disabled = false;
  el('#ordSend').textContent = 'أرسل الطلب';
  el('#ord').hidden = false;
  document.body.classList.add('ord-open');
  setTimeout(() => { try { el('#ordName').focus(); } catch (e) {} }, 120);
}

function closeOrder() {
  el('#ord').hidden = true;
  document.body.classList.remove('ord-open');
  state.pending = null;
}

function orderDone(p, o, failed) {
  const wa = state.data.brand.whatsapp;
  const href = wa + (wa.includes('?') ? '&' : '?') + 'text=' + encodeURIComponent(orderText(p, o));
  el('#ordForm').hidden = true;
  el('#ordDone').hidden = false;
  el('#ordWa').href = href;
  el('#ordDoneTxt').textContent = failed
    ? 'مش قادرين نسجل الطلب دلوقتي، بس طلبك جاهز — دوس تحت وابعته على واتساب ومش هيتوه.'
    : 'طلبك اتسجل باسم ' + o.customer_name + '. بنكلمك على واتساب نأكد التفاصيل والتوصيل.';
  el('#ordCheck').textContent = failed ? '!' : '✓';
  el('#ordCheck').className = 'ord-check' + (failed ? ' warn' : '');
}

async function submitOrder(e) {
  e.preventDefault();
  const p = state.pending;
  if (!p) return;
  const name = el('#ordName').value.trim();
  const phone = el('#ordPhone').value.trim().replace(/[^\d+]/g, '');
  const address = el('#ordAddr').value.trim();
  const note = el('#ordNote').value.trim();
  const err = m => { const x = el('#ordErr'); x.textContent = m; x.hidden = false; };
  el('#ordErr').hidden = true;
  if (name.length < 2) return err('اكتب اسمك الأول');
  if (!/^(\+?20)?0?1[0125]\d{8}$/.test(phone)) return err('رقم الواتساب مش مظبوط — اكتبه زي 01xxxxxxxxx');
  if (address.length < 6) return err('اكتب العنوان بالتفصيل (المحافظة، المدينة، الشارع)');
  const color = el('#ordColorWrap').hidden ? null : el('#ordColor').value;
  const size = selectedSize();
  const total = orderTotal(p, state.qty, size);
  const orderNote = [`الكمية: ${state.qty}`, total === null ? 'الإجمالي: هيتأكد على واتساب' : `إجمالي المنتجات: ${total} ${state.data.brand.currency} من غير التوصيل`, note].filter(Boolean).join(' | ');
  const o = {
    product_id: p.id,
    product_name: p.name,
    price: total,
    price_label: plainPrice(p),
    color, size,
    customer_name: name,
    phone,
    address,
    quantity: state.qty,
    total,
    note: orderNote
  };
  el('#ordSend').disabled = true;
  el('#ordSend').textContent = 'بيتبعت…';
  try {
    const r = await fetch(SB_URL + '/rest/v1/orders', {
      method: 'POST',
      headers: {
        'apikey': SB_KEY,
        'Authorization': 'Bearer ' + SB_KEY,
        'Content-Type': 'application/json',
        'Prefer': 'return=minimal'
      },
      body: JSON.stringify((({ quantity, total, ...dbOrder }) => dbOrder)(o))
    });
    if (!r.ok) throw new Error('http ' + r.status);
    orderDone(p, o, false);
  } catch (ex) {
    orderDone(p, o, true);
  }
}

function wire() {
  el('#lbClose').addEventListener('click', closeLB);
  el('#lbPrev').addEventListener('click', () => step(-1));
  el('#lbNext').addEventListener('click', () => step(1));
  el('#lb').addEventListener('click', e => { if (e.target.id === 'lb') closeLB(); });
  el('#lbOrder').addEventListener('click', () => { const id = lb.p && lb.p.id; closeLB(); if (id) openOrder(id); });
  el('#ordX').addEventListener('click', closeOrder);
  el('#ordClose2').addEventListener('click', closeOrder);
  el('#ord').addEventListener('click', e => { if (e.target.id === 'ord') closeOrder(); });
  el('#ordForm').addEventListener('submit', submitOrder);
  el('#ordQtyMinus').addEventListener('click', () => { state.qty = Math.max(1, state.qty - 1); paintOrderTotal(); });
  el('#ordQtyPlus').addEventListener('click', () => { state.qty = Math.min(20, state.qty + 1); paintOrderTotal(); });
  el('#ordSize').addEventListener('change', paintOrderTotal);
  document.addEventListener('keydown', e => {
    if (!el('#ord').hidden && e.key === 'Escape') closeOrder();
    if (el('#lb').hidden) return;
    if (e.key === 'Escape') closeLB();
    if (e.key === 'ArrowLeft') step(1);
    if (e.key === 'ArrowRight') step(-1);
  });
  el('#grid').addEventListener('click', e => {
    const t = e.target.closest('[data-act]');
    if (!t) return;
    e.preventDefault();
    if (t.dataset.act === 'order') openOrder(t.dataset.id);
    else if (t.dataset.act === 'pics') openLB(t.dataset.id);
  });
  el('#grid').addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const t = e.target.closest('[data-act]');
    if (!t || t.tagName === 'BUTTON' && t.dataset.act === 'order') return;
    e.preventDefault();
    if (t.dataset.act === 'order') openOrder(t.dataset.id);
    else openLB(t.dataset.id);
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


/* ---- catalog overrides (Supabase, public read) ---- */
async function ovLoad() {
  try {
    const c = new AbortController();
    const t = setTimeout(() => c.abort(), 2500);
    const r = await fetch(SB_URL + '/rest/v1/catalog_overrides?select=product_id,hidden,price', {
      cache: 'no-store', signal: c.signal,
      headers: { 'apikey': SB_KEY, 'Authorization': 'Bearer ' + SB_KEY }
    });
    clearTimeout(t);
    if (!r.ok) return null;
    const rows = await r.json();
    if (!Array.isArray(rows)) return null;
    const hidden = [], prices = {};
    rows.forEach(x => {
      if (x && x.hidden) hidden.push(x.product_id);
      if (x && typeof x.price === 'number') prices[x.product_id] = x.price;
    });
    return { hidden, prices };
  } catch (e) { return null; }
}
function ovApply(d, o) {
  if (!o) return d;
  const hid = new Set(o.hidden || []);
  const pr = o.prices || {};
  d.products = d.products.filter(p => !hid.has(p.id)).map(p => {
    const n = pr[p.id];
    return (typeof n === 'number' && n > 0) ? Object.assign({}, p, { price: n }) : p;
  });
  return d;
}

fetch('products.json')
  .then(r => r.json())
  .then(async d => {
    const ov = await ovLoad();
    state.data = ovApply(d, ov);
    const wa = d.brand.whatsapp;
    ['#waTop', '#waFoot'].forEach(s => el(s).href = wa);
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
