const state = { section: 'all', q: '', data: null, pending: null, qty: 1, pendingImage: null, feedback: [], feedbackProduct: null, feedbackImage: null };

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
  const station = el('#ordStation').value;
  const ship = station ? shippingFee(station) : null;
  const cur = state.data.brand.currency;
  if (total === null) {
    el('#ordTotal').innerHTML = `<span>الإجمالي</span><strong>هيتأكد على واتساب</strong>${ship !== null ? `<small>الشحن لمحطة ${station}: ${money(ship, cur)}</small>` : '<small>اختار أقرب محطة مترو لحساب الشحن</small>'}`;
  } else if (ship === null) {
    el('#ordTotal').innerHTML = `<span>إجمالي المنتجات (${fmt(state.qty)} قطعة)</span><strong>${money(total, cur)}</strong><small>اختار أقرب محطة مترو لحساب الشحن والإجمالي النهائي</small>`;
  } else {
    el('#ordTotal').innerHTML = `<span>المنتجات (${fmt(state.qty)} قطعة)</span><strong>${money(total, cur)}</strong><span>الشحن لمحطة ${station}</span><strong>${money(ship, cur)}</strong><span>الإجمالي النهائي</span><strong>${money(total + ship, cur)}</strong>`;
  }
}

/* ---- metro delivery from Shubra El Khaima ---- */
const METRO_LINES = [
  { name: 'الخط الأول', stations: ['حلوان','عين حلوان','جامعة حلوان','وادي حوف','حدائق حلوان','المعصرة','طرة الأسمنت','كوتسيكا','طرة البلد','ثكنات المعادي','المعادي','حدائق المعادي','دار السلام','الزهراء','مار جرجس','الملك الصالح','السيدة زينب','سعد زغلول','السادات','ناصر','عرابي','الشهداء','غمرة','الدمرداش','منشية الصدر','كوبري القبة','حمامات القبة','سراي القبة','حدائق الزيتون','حلمية الزيتون','المطرية','عين شمس','عزبة النخل','المرج','المرج الجديدة'] },
  { name: 'الخط الثاني', stations: ['شبرا الخيمة','كلية الزراعة','المظلات','الخلفاوي','سانت تريزا','روض الفرج','مسرة','الشهداء','العتبة','محمد نجيب','السادات','الأوبرا','الدقي','البحوث','جامعة القاهرة','فيصل','الجيزة','أم المصريين','ساقية مكي','المنيب'] },
  { name: 'الخط الثالث', stations: ['عدلي منصور','الهايكستب','عمر بن الخطاب','قباء','هشام بركات','النزهة','نادي الشمس','ألف مسكن','هليوبوليس','هارون','الأهرام','كلية البنات','الاستاد','أرض المعارض','العباسية','عبده باشا','الجيش','باب الشعرية','العتبة','ناصر','ماسبيرو','صفاء حجازي','الكيت كات','السودان','إمبابة','البوهي','القومية','الطريق الدائري','محور روض الفرج'] },
  { name: 'الخط الثالث — فرع جامعة القاهرة', stations: ['الكيت كات','التوفيقية','وادي النيل','جامعة الدول','بولاق الدكرور','جامعة القاهرة'] }
];
const METRO_DIST = (() => {
  const adj = new Map();
  const link = (a, b) => { if (!adj.has(a)) adj.set(a, []); adj.get(a).push(b); };
  METRO_LINES.forEach(line => line.stations.forEach((st, i) => {
    if (!adj.has(st)) adj.set(st, []);
    if (i > 0) { link(st, line.stations[i - 1]); link(line.stations[i - 1], st); }
  }));
  const dist = new Map([['شبرا الخيمة', 0]]);
  const queue = ['شبرا الخيمة'];
  while (queue.length) {
    const cur = queue.shift();
    (adj.get(cur) || []).forEach(n => {
      if (!dist.has(n)) { dist.set(n, dist.get(cur) + 1); queue.push(n); }
    });
  }
  return dist;
})();
function shippingFee(station) {
  const d = METRO_DIST.get(station);
  if (d === undefined) return null;
  if (d <= 9) return 45;
  if (d <= 16) return 50;
  if (d <= 23) return 55;
  return 65;
}
function buildStations() {
  const seen = new Set();
  el('#ordStation').innerHTML = '<option value="">اختار المحطة</option>' + METRO_LINES.map(line => {
    const opts = line.stations.filter(st => !seen.has(st) && seen.add(st))
      .map(st => `<option value="${st}">${st} — شحن ${fmt(shippingFee(st))} ج.م</option>`).join('');
    return opts ? `<optgroup label="${line.name}">${opts}</optgroup>` : '';
  }).join('');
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
      <span class="badge-pics">${p.images.length === 1 ? 'صورة واحدة' : fmt(p.images.length) + ' صور'}</span>${p.oldPrice && p.price ? `<span class="badge-off">خصم ${fmt(Math.round((1 - p.price / p.oldPrice) * 100))}٪</span>` : ''}
    </div>
    <div class="card-body" data-act="pics" data-id="${p.id}" role="button" tabindex="0" aria-label="شوف ${p.name}">
      <h3 class="card-name">${p.name}</h3>
      <div class="card-price">${priceHTML(p, cur)}</div>
      ${p.desc ? `<p class="card-desc">${p.desc}</p>` : ''}
      ${opts ? `<div class="card-opts">${opts}</div>` : ''}
      <button class="btn-order" type="button" data-act="order" data-id="${p.id}">اطلب</button>
      <button class="btn-feedback" type="button" data-act="feedback" data-id="${p.id}">⭐ آراء العملاء</button>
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
    el('main').dataset.view = 'products';
    buildChips(); buildCats(); render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }));
}

function buildCats() {
  const { products } = state.data;
  document.querySelectorAll('[data-count]').forEach(elx => {
    const n = products.filter(p => p.section === elx.dataset.count).length;
    elx.textContent = `${fmt(n)} منتج`;
  });
  document.querySelectorAll('.cat-card').forEach(card => {
    card.classList.toggle('on', state.section === card.dataset.cat);
    card.onclick = () => {
      state.section = card.dataset.cat;
      buildChips(); buildCats(); render();
      el('main').dataset.view = 'products';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
  });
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
  paintLbReviews(p);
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
    o.total === null ? 'إجمالي المنتجات: هيتأكد على واتساب' : `إجمالي المنتجات: ${money(o.total, state.data.brand.currency)}`,
    `محطة التسليم: ${o.station}`,
    `الشحن: ${money(o.shipping, state.data.brand.currency)}`,
    o.grand_total === null ? 'الإجمالي النهائي: هيتأكد على واتساب' : `الإجمالي النهائي: ${money(o.grand_total, state.data.brand.currency)}`,
    `الاسم: ${o.customer_name}`,
    `الرقم: ${o.phone}`,
    o.address ? `تفاصيل إضافية: ${o.address}` : '',
    `صورة المنتج: https://desha-glow.github.io/${o.image}`,
    o.note ? `ملاحظات: ${o.note}` : ''
  ].filter(Boolean);
  return lines.join('\n');
}

function openOrder(id, image) {
  const p = state.data.products.find(x => x.id === id);
  if (!p) return;
  state.pending = p;
  state.qty = 1;
  state.pendingImage = image || p.images[0];
  el('#ordImg').src = state.pendingImage;
  el('#ordImg').alt = p.name;
  el('#ordTitle').textContent = p.name;
  el('#ordPrice').textContent = plainPrice(p);
  const cw = el('#ordColorWrap'), sw = el('#ordSizeWrap');
  el('#ordColorLabel').textContent = p.section === 'skincare' ? 'النوع' : 'اللون';
  if (p.colors && p.colors.length) {
    el('#ordColor').innerHTML = p.colors.map(c => `<option>${c}</option>`).join('');
    cw.hidden = false;
  } else { cw.hidden = true; }
  const ci = p.colorImages || null;
  if (ci) {
    const first = (p.colors || []).find(c => ci[c]);
    if (first && !image) { state.pendingImage = ci[first]; el('#ordImg').src = ci[first]; }
    el('#ordColor').onchange = () => {
      const f = ci[el('#ordColor').value];
      if (f) { state.pendingImage = f; el('#ordImg').src = f; }
    };
  }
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
  const station = el('#ordStation').value;
  if (!station) return err('اختار أقرب محطة مترو للتسليم');
  const color = el('#ordColorWrap').hidden ? null : el('#ordColor').value;
  const size = selectedSize();
  const total = orderTotal(p, state.qty, size);
  const shipping = shippingFee(station);
  const grand_total = total === null ? null : total + shipping;
  const orderNote = [`صورة المنتج: https://desha-glow.github.io/${state.pendingImage}`, `الكمية: ${state.qty}`, `محطة التسليم: ${station}`, `الشحن: ${shipping} ${state.data.brand.currency}`, grand_total === null ? 'الإجمالي النهائي: هيتأكد على واتساب' : `الإجمالي النهائي: ${grand_total} ${state.data.brand.currency}`, note].filter(Boolean).join(' | ');
  const o = {
    product_id: p.id,
    product_name: p.name,
    price: grand_total,
    price_label: plainPrice(p),
    color, size,
    customer_name: name,
    phone,
    address: address || station,
    station,
    shipping,
    image: state.pendingImage,
    quantity: state.qty,
    total,
    grand_total,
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
      body: JSON.stringify((({ quantity, total, station, shipping, grand_total, image, ...dbOrder }) => dbOrder)(o))
    });
    if (!r.ok) throw new Error('http ' + r.status);
    orderDone(p, o, false);
  } catch (ex) {
    orderDone(p, o, true);
  }
}

function wire() {
  el('#backCats').addEventListener('click', () => { el('main').dataset.view = 'cats'; window.scrollTo({ top: 0, behavior: 'smooth' }); });
  el('#lbClose').addEventListener('click', closeLB);
  el('#lbPrev').addEventListener('click', () => step(-1));
  el('#lbNext').addEventListener('click', () => step(1));
  el('#lb').addEventListener('click', e => { if (e.target.id === 'lb') closeLB(); });
  el('#lbOrder').addEventListener('click', () => { const id = lb.p && lb.p.id; const img = lb.p && lb.p.images[lb.i]; closeLB(); if (id) openOrder(id, img); });
  el('#lbFeedback').addEventListener('click', () => { const id = lb.p && lb.p.id; const img = lb.p && lb.p.images[lb.i]; closeLB(); if (id) openFeedback(id, img); });
  el('#fbX').addEventListener('click', closeFeedback);
  el('#fbModal').addEventListener('click', e => { if (e.target.id === 'fbModal') closeFeedback(); });
  el('#ordX').addEventListener('click', closeOrder);
  el('#ordClose2').addEventListener('click', closeOrder);
  el('#ord').addEventListener('click', e => { if (e.target.id === 'ord') closeOrder(); });
  el('#ordForm').addEventListener('submit', submitOrder);
  el('#ordQtyMinus').addEventListener('click', () => { state.qty = Math.max(1, state.qty - 1); paintOrderTotal(); });
  el('#ordQtyPlus').addEventListener('click', () => { state.qty = Math.min(20, state.qty + 1); paintOrderTotal(); });
  el('#ordSize').addEventListener('change', paintOrderTotal);
  el('#ordStation').addEventListener('change', paintOrderTotal);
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
    else if (t.dataset.act === 'feedback') openFeedback(t.dataset.id);
    else if (t.dataset.act === 'pics') openLB(t.dataset.id);
  });
  el('#grid').addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const t = e.target.closest('[data-act]');
    if (!t || t.tagName === 'BUTTON' && t.dataset.act === 'order') return;
    e.preventDefault();
    if (t.dataset.act === 'order') openOrder(t.dataset.id);
    else if (t.dataset.act === 'feedback') openFeedback(t.dataset.id);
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
    t = setTimeout(() => { state.q = e.target.value; if (state.q.trim()) el('main').dataset.view = 'products'; render(); }, 120);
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
    buildChips(); buildCats(); buildStations(); buildFeedback(); render(); wire();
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

/* ---- customer feedback (approved entries in feedback.json) ---- */
function escHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}
function feedbackFor(p) {
  return (state.feedback || []).filter(x => x.productId === p.id || x.product === p.name);
}
function starsHTML(rating) {
  const r = Math.max(1, Math.min(5, Number(rating) || 5));
  return `<div class="feedback-stars" aria-label="${r} من 5">${'★'.repeat(r)}${'☆'.repeat(5-r)}</div>`;
}
function paintLbReviews(p) {
  const rows = feedbackFor(p);
  el('#lbReviews').innerHTML = rows.slice(0, 3).map(x =>
    `<div class="lb-review"><strong>${escHtml(x.name)}</strong>${starsHTML(x.rating)}<p>${escHtml(x.comment)}</p></div>`).join('');
}
function openFeedback(id, image) {
  const p = state.data.products.find(x => x.id === id);
  if (!p) return;
  state.feedbackProduct = p;
  state.feedbackImage = image || p.images[0];
  el('#fbImg').src = state.feedbackImage;
  el('#fbImg').alt = p.name;
  el('#fbTitle').textContent = p.name;
  const rows = feedbackFor(p);
  el('#fbReviews').innerHTML = rows.length ? rows.map(x =>
    `<article class="fb-review"><strong>${escHtml(x.name)}</strong>${starsHTML(x.rating)}<p>${escHtml(x.comment)}</p>${x.verified ? '<span class="feedback-verified">عملية شراء مؤكدة</span>' : ''}</article>`).join('')
    : '<p class="fb-empty">لسه مفيش آراء منشورة عن المنتج ده. كن أول واحد يكتب رأيه.</p>';
  el('#fbModal').hidden = false;
  document.body.classList.add('ord-open');
}
function closeFeedback() {
  el('#fbModal').hidden = true;
  document.body.classList.remove('ord-open');
}
async function buildFeedback() {
  try {
    const r = await fetch('feedback.json', { cache: 'no-store' });
    const rows = r.ok ? await r.json() : [];
    state.feedback = Array.isArray(rows) ? rows : [];
  } catch (e) { state.feedback = []; }
  if (state.feedback.length) {
    el('#feedbackList').innerHTML = state.feedback.slice(0, 12).map(x => {
      const p = state.data.products.find(y => y.id === x.productId || y.name === x.product);
      const img = x.image || (p && p.images[0]);
      return `<article class="feedback-card">${img ? `<img src="${escHtml(img)}" alt="${escHtml(x.product)}" loading="lazy">` : ''}<h3>${escHtml(x.name)}</h3>${starsHTML(x.rating)}<div class="feedback-product">${escHtml(x.product)}</div><p>${escHtml(x.comment)}</p>${x.verified ? '<span class="feedback-verified">عملية شراء مؤكدة</span>' : ''}</article>`;
    }).join('');
  }
  const form = el('#feedbackForm');
  if (!form || form.dataset.wired) return;
  form.dataset.wired = '1';
  form.addEventListener('submit', ev => {
    ev.preventDefault();
    const p = state.feedbackProduct;
    if (!p) return;
    const name = el('#fbName').value.trim();
    const phone = el('#fbPhone').value.replace(/[^\d+]/g, '');
    const rating = (form.querySelector('input[name="fbRating"]:checked') || {}).value;
    const comment = el('#fbComment').value.trim();
    const err = m => { const x = el('#fbErr'); x.textContent = m; x.hidden = false; };
    el('#fbErr').hidden = true;
    if (name.length < 2) return err('اكتب اسمك الأول');
    if (!/^(\+?20)?0?1[0125]\d{8}$/.test(phone)) return err('اكتب رقم الواتساب اللي طلبت بيه عشان نتأكد من الطلب');
    if (!rating) return err('اختار تقييمك بالنجوم');
    if (comment.length < 3) return err('اكتب تعليقك');
    const text = `فيدباك جديد من موقع Désha Glow\nالاسم: ${name}\nرقم الطلب للتحقق (لا يُنشر): ${phone}\nالمنتج: ${p.name}\nصورة المنتج: https://desha-glow.github.io/${state.feedbackImage}\nالتقييم: ${rating} من 5\nالتعليق: ${comment}\n\nأوافق على نشر رأيي تحت المنتج على الموقع بعد مراجعته.`;
    const wa = (state.data && state.data.brand.whatsapp) || 'https://wa.me/201062173741';
    window.open(wa + '?text=' + encodeURIComponent(text), '_blank', 'noopener');
  });
}
