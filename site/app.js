/* ياقوت ستور — الموقع. المنتجات والطلبات في ملفات Google Sheets عبر Apps Script. */
(function () {
'use strict';

const API = (window.YAQOT_API_URL || '').trim();
const DEMO = !API;

// ------------------------------------------------------------------ أيقونات
const ICON = {
  home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>',
  bag: '<path d="M6 7h12l-1 13H7L6 7z"/><path d="M9 7a3 3 0 0 1 6 0"/>',
  truck: '<path d="M3 6h11v10H3z"/><path d="M14 10h4l3 3v3h-7"/><circle cx="7" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4-4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  back: '<path d="M9 6l6 6-6 6"/>',
  shield: '<path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6l8-3z"/><path d="M9 12l2 2 4-4"/>',
  wallet: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M16 12.5h2"/><path d="M3 9h18"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
  alert: '<path d="M12 3l10 18H2L12 3z"/><path d="M12 10v5M12 18h.01"/>',
};
const ic = (n, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24">${ICON[n]}</svg>`;

// ------------------------------------------------------------------ مناطق التوصيل (نفس القائمة في السيرفر)
const GOV = [
  { k: 'north', n: 'شمال غزة', a: ['جباليا', 'جباليا البلد', 'بيت لاهيا', 'بيت حانون', 'الشيخ زايد'], other: true },
  { k: 'gaza', n: 'غزة', a: ['الرمال', 'تل الهوى', 'الشيخ رضوان', 'النصر', 'الشجاعية', 'الزيتون', 'التفاح', 'الدرج', 'الصبرة', 'الشاطئ'], other: true },
  { k: 'middle', n: 'الوسطى (دير البلح)', a: ['دير البلح', 'النصيرات', 'البريج', 'المغازي', 'الزوايدة'], other: true },
  { k: 'khanyounis', n: 'خانيونس', a: ['المواصي', 'البلد', 'الضهرة'], other: false },
];
const DUR = { daily: 'يومي', monthly: 'شهري', quarterly: '3 شهور', yearly: 'سنوي' };

// ألوان العدسات الشائعة — تُستخدم إذا لم يُكتب كود اللون في الملف
const NAMED = {
  'عسلي': '#A0703C', 'رمادي': '#8D9499', 'رمادي فضي': '#A4AAB0', 'فضي': '#A4AAB0', 'أزرق': '#4A7FB5', 'ازرق': '#4A7FB5',
  'أخضر': '#5E8C61', 'اخضر': '#5E8C61', 'بني': '#6B4A2F', 'زيتي': '#7A7A3A', 'فيروزي': '#3FA7A3', 'بندقي': '#8E6B3E',
  'أسود': '#2A2328', 'اسود': '#2A2328', 'كحلي': '#2E3F66', 'سماوي': '#7FB3D9', 'بنفسجي': '#7A5BA8', 'عسلي فاتح': '#C09050',
  'عسلي غامق': '#7E5528', 'بني فاتح': '#9C7453', 'شوكولا': '#5A3A22', 'كراميل': '#B3773A', 'ذهبي': '#C49A3A',
};
function hexFor(c) {
  if (/^#?[0-9a-f]{6}$/i.test(c.hex || '')) return c.hex[0] === '#' ? c.hex : '#' + c.hex;
  const n = String(c.name).trim();
  if (NAMED[n]) return NAMED[n];
  const key = Object.keys(NAMED).find(k => n.includes(k));
  return key ? NAMED[key] : '#8E7A92';
}
function shade(hex, amt) {
  const v = parseInt(hex.slice(1), 16);
  const f = x => Math.max(0, Math.min(255, Math.round(amt > 0 ? x + (255 - x) * amt : x * (1 + amt))));
  return '#' + [v >> 16, (v >> 8) & 255, v & 255].map(f).map(x => x.toString(16).padStart(2, '0')).join('');
}
const cv = c => { const h = hexFor(c); return `--c:${h};--c2:${shade(h, .35)};--c3:${shade(h, -.45)}`; };
const sw = c => { const h = hexFor(c); return `radial-gradient(circle,${shade(h, .35)},${h} 58%,${shade(h, -.45)})`; };
const irisHTML = c => `<div class="iris" style="${cv(c)}"></div>`;
const small = u => String(u).replace(/([?&]sz=)w\d+/, '$1w600');
const visual = (c, alt, sm) => c.img ? `<img src="${esc(sm ? small(c.img) : c.img)}" decoding="async" alt="${esc(alt || c.name)}" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'iris'}))">` : irisHTML(c);

// ------------------------------------------------------------------ أدوات
const ils = v => `${Number(v).toLocaleString('en', { maximumFractionDigits: 2 })} ₪`;
const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const $ = s => document.querySelector(s);
const app = $('#app');
const stockOf = p => p.colors.reduce((s, c) => s + c.stock, 0);
function normPhone(p) { p = String(p).replace(/[\s-]/g, '').replace(/^(\+|00)97[02]/, '0'); return /^05[69]\d{7}$/.test(p) ? p : null; }
function toast(m) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(t._t); t._t = setTimeout(() => { t.hidden = true; }, 2600); }
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* تخزين غير متاح */ } },
};

// ------------------------------------------------------------------ الحالة
let products = [];
let settings = { open: true, jawwal: { number: '', name: '' }, bank: { number: '', name: '' }, fees: {}, instagram: 'yaqot_store9', whatsapp: '' };
let cart = store.get('yaqot_cart', []);
let loadError = null;
let loaded = false;
let view = 'home';
let state = { brand: null, color: null, dur: null, q: '', sort: 'new' };
const METHODS = [
  { k: 'jawwal', label: 'جوال باي', row: 'محفظة جوال باي', hint: 'حوّلي من تطبيق جوال باي إلى المحفظة:' },
  { k: 'palpay', label: 'بال باي', row: 'محفظة بال باي', hint: 'حوّلي من تطبيق بال باي إلى المحفظة:' },
  { k: 'bank', label: 'بنك فلسطين', row: 'حساب بنك فلسطين', hint: 'حوّلي من تطبيق بنك فلسطين إلى الحساب:' },
];
const methods = () => METHODS.filter(m => settings[m.k] && settings[m.k].number);
let pay = { method: 'jawwal', receipt: null, receiptUrl: null, ref: '', sending: false, done: null, error: '' };

function saveCart() { store.set('yaqot_cart', cart); }
function feeOf(k) { return Number(settings.fees[k] || 0); }
function cartTotal() { return cart.reduce((s, i) => s + i.price * i.qty, 0); }

/** يربط السلة بالمنتجات الحالية: يحدّث السعر ويحذف ما لم يعد متوفراً. */
function syncCart() {
  const before = cart.length;
  cart = cart.filter(i => {
    const p = products.find(x => x.id === i.pid);
    const c = p && p.colors.find(x => x.name === i.color);
    if (!p || !c || !c.stock) return false;
    i.price = p.price; i.img = c.img; i.hex = c.hex;
    if (i.qty > c.stock) i.qty = c.stock;
    return true;
  });
  if (cart.length !== before) toast('تم تحديث السلة حسب المتوفر');
  saveCart();
}

// ------------------------------------------------------------------ تحميل المنتجات
const DEMO_DATA = {
  products: [
    { id: 'B1', brand: 'Bella', name: 'Elite Collection', price: 95, old: 120, dur: 'quarterly', powers: ['0.00'], desc: 'عدسات بلمسة طبيعية تدوم 3 شهور.', colors: [{ name: 'عسلي', stock: 8 }, { name: 'رمادي', stock: 4 }, { name: 'بندقي', stock: 0 }] },
    { id: 'L1', brand: 'Lensme', name: 'Glow Series', price: 70, dur: 'monthly', powers: ['0.00', '-0.50', '-1.00', '-1.50', '-2.00', '-3.00'], desc: '', colors: [{ name: 'أزرق', stock: 6 }, { name: 'أخضر', stock: 5 }] },
    { id: 'A1', brand: 'Anesthesia', name: 'Addict Hazel', price: 110, dur: 'yearly', powers: ['0.00'], desc: '', colors: [{ name: 'عسلي', stock: 3 }, { name: 'زيتي', stock: 7 }] },
    { id: 'F1', brand: 'FreshLook', name: 'Colorblends', price: 60, old: 75, dur: 'monthly', powers: ['0.00', '-0.75', '-1.25', '-2.50'], desc: '', colors: [{ name: 'فيروزي', stock: 9 }, { name: 'رمادي', stock: 6 }, { name: 'بني', stock: 5 }] },
    { id: 'D1', brand: 'Desio', name: 'Sensual Beauty', price: 120, dur: 'quarterly', powers: ['0.00'], desc: '', colors: [{ name: 'رمادي فضي', stock: 2 }, { name: 'عسلي', stock: 6 }] },
    { id: 'L2', brand: 'Lensme', name: 'Daily Natural', price: 45, dur: 'daily', powers: ['0.00', '-1.00', '-2.00'], desc: '', colors: [{ name: 'بني', stock: 12 }] },
  ],
  settings: { open: true, jawwal: { number: '0567602284', name: '' }, palpay: { number: '0567602284', name: '' }, bank: { number: '0595030092', name: 'روان أبو سمره' }, fees: { north: 15, gaza: 10, middle: 15, khanyounis: 20 }, instagram: 'yaqot_store9', whatsapp: '' },
};

// الكتالوج: يظهر فوراً من آخر نسخة محفوظة على الجهاز، ثم يتحدّث من الملف بالخلفية
const CAT_KEY = 'yaqot_catalog_v1';
let catSig = '';
function applyCatalog(data) {
  products = data.products || [];
  settings = Object.assign(settings, data.settings || {});
  if (!methods().some(m => m.k === pay.method)) pay.method = (methods()[0] || { k: 'jawwal' }).k;
  syncCart();
}
async function fetchCatalog() {
  if (DEMO) return JSON.parse(JSON.stringify(DEMO_DATA));
  const res = await fetch(API + (API.includes('?') ? '&' : '?') + 'action=catalog', { cache: 'no-store' });
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || 'error');
  return data;
}
async function load(silent) {
  if (!loaded && !DEMO) {
    try {
      const cached = localStorage.getItem(CAT_KEY);
      if (cached) { applyCatalog(JSON.parse(cached)); catSig = cached; loaded = true; }
    } catch (e) { /* لا يوجد تخزين */ }
  }
  if (!silent) render(!loaded ? false : true);
  try {
    const data = await fetchCatalog();
    const sig = JSON.stringify({ products: data.products, settings: data.settings });
    loadError = null;
    if (sig !== catSig || !loaded) {
      catSig = sig;
      try { if (!DEMO) localStorage.setItem(CAT_KEY, sig); } catch (e) { /* ممتلئ */ }
      applyCatalog(data);
      loaded = true;
      safeRender();
    }
  } catch (e) {
    if (!loaded) { loadError = 'تعذر تحميل المنتجات. تأكدي من الاتصال بالإنترنت وحاولي مرة أخرى.'; loaded = true; render(); }
  }
}
// إعادة الرسم بدون إزعاج: لا نعيد رسم صفحة فيها خانة تكتب فيها الزبونة أو أثناء الإرسال
function safeRender() {
  const a = document.activeElement;
  const typing = a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && app.contains(a);
  if (pay.sending || typing || view === 'checkout' || (view === 'pay' && pay.receipt)) { renderChrome(); return; }
  render(true);
}
setInterval(() => { if (!document.hidden) load(true); }, 45000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && loaded) load(true); });

// ------------------------------------------------------------------ التنقل
const TABS = [['home', 'home', 'الرئيسية'], ['cart', 'bag', 'السلة']];
const tabOf = v => ({ product: 'home', checkout: 'cart', pay: 'cart' }[v] || v);
function go(v, data) { view = v; Object.assign(state, data || {}); render(); window.scrollTo({ top: 0 }); }
function renderChrome() {
  const n = cart.reduce((s, i) => s + i.qty, 0);
  const cc = $('#cartCount'); cc.textContent = n; cc.hidden = !n;
  const t = tabOf(view);
  $('#tabbar').innerHTML = TABS.map(([k, i, l]) => `<button data-go="${k}" aria-current="${t === k}">${ic(i)}${l}${k === 'cart' && n ? `<span class="badge-n num">${n}</span>` : ''}</button>`).join('');
  $('#topnav').innerHTML = TABS.filter(x => x[0] !== 'cart').map(([k, , l]) => `<button data-go="${k}" aria-current="${t === k}">${l}</button>`).join('');
  document.querySelectorAll('[data-go]').forEach(b => { b.onclick = () => go(b.dataset.go); });
  $('#demoBar').hidden = !DEMO;
}
function render(quiet) {
  renderChrome();
  const y = window.scrollY;
  if (!quiet) { app.classList.remove('fade'); void app.offsetWidth; app.classList.add('fade'); }
  ({ home, product, cart: cartView, checkout, pay: payView })[view]();
  if (quiet) window.scrollTo(0, y);
}
function addToCart(p, c, power, qty) {
  const key = p.id + '|' + c.name + '|' + power;
  const ex = cart.find(i => i.key === key);
  const have = ex ? ex.qty : 0;
  if (have + qty > c.stock) { toast(`المتوفر من هذا اللون ${c.stock} فقط`); return; }
  if (ex) ex.qty += qty;
  else cart.push({ key, pid: p.id, brand: p.brand, name: p.name, color: c.name, hex: c.hex, img: c.img, power, price: p.price, qty });
  saveCart(); toast(`أضيفت ${p.name} (${c.name}) إلى السلة`); renderChrome();
}

// ------------------------------------------------------------------ الرئيسية
const HERO = ['assets/hero1.jpg', 'assets/hero2.jpg'];
let heroIdx = 0;
setInterval(() => {
  if (view !== 'home' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  heroIdx = (heroIdx + 1) % HERO.length;
  const sl = document.getElementById('slides'); if (sl) sl.style.transform = `translateX(${heroIdx * 100}%)`;
  document.querySelectorAll('.hdots i').forEach((d, i) => { d.className = i === heroIdx ? 'on' : ''; });
}, 5000);

function heroHTML() {
  const ig = settings.instagram ? `<a class="btn ghost" href="https://www.instagram.com/${esc(settings.instagram)}/" target="_blank" rel="noopener">تابعينا على إنستغرام</a>` : '';
  return `<section class="hero photo" aria-label="ياقوت ستور">
   <div class="slides" id="slides" style="transform:translateX(${heroIdx * 100}%)">${HERO.map((u, i) => `<img src="${u}" alt="عدسات ياقوت — صورة ${i + 1}" ${i ? 'loading="lazy"' : ''}>`).join('')}</div>
   <div class="shade"></div>
   <div class="over"><span class="kicker">${ic('shield')} عدسات أصلية ومضمونة</span>
    <h1>لون عيونك<br><em>كما تحبينه</em></h1>
    <p>توصيل لغزة والشمال والوسطى وخانيونس • الدفع عبر جوال باي، بال باي أو بنك فلسطين</p>
    <div class="ctas"><a href="#shop" class="btn" id="toShop">تسوّقي الآن</a>${ig}</div>
    <div class="hdots">${HERO.map((_, i) => `<i class="${i === heroIdx ? 'on' : ''}"></i>`).join('')}</div></div></section>`;
}

function home() {
  if (loadError) {
    app.innerHTML = `${heroHTML()}<div class="empty"><div class="circle">${ic('alert')}</div><b>${loadError}</b><button class="btn" id="retry">إعادة المحاولة</button></div>`;
    $('#retry').onclick = load; bindHero(); return;
  }
  const loading = !loaded;
  const brands = [...new Set(products.map(p => p.brand))];
  const colors = {}; products.forEach(p => p.colors.forEach(c => { colors[c.name] = colors[c.name] || c; }));
  let list = products.filter(p => (!state.brand || p.brand === state.brand) && (!state.dur || p.dur === state.dur) &&
    (!state.color || p.colors.some(c => c.name === state.color)) &&
    (!state.q || (p.brand + ' ' + p.name + ' ' + p.colors.map(c => c.name).join(' ')).toLowerCase().includes(state.q.toLowerCase())));
  if (state.sort === 'low') list.sort((a, b) => a.price - b.price);
  if (state.sort === 'high') list.sort((a, b) => b.price - a.price);
  const any = state.brand || state.color || state.dur || state.q;
  const minFee = Math.min(...GOV.map(g => feeOf(g.k)).filter(x => x > 0));
  app.innerHTML = `${heroHTML()}
   ${settings.open ? '' : '<div class="banner">المتجر لا يستقبل طلبات حالياً — تابعينا على إنستغرام لمعرفة موعد العودة</div>'}
   <div class="trust">
    <div>${ic('shield')}<b>أصلي 100%</b>ماركات معتمدة</div>
    <div>${ic('truck')}<b>توصيل لباب البيت</b>${isFinite(minFee) ? 'من ' + ils(minFee) : 'غزة والوسطى وخانيونس'}</div>
    <div>${ic('wallet')}<b>دفع سهل</b>جوال باي، بال باي أو بنك فلسطين</div>
   </div>
   <div class="sec-title" id="shop"><h2>الماركات</h2>${any ? '<button class="btn soft sm" id="clear">مسح الفلاتر</button>' : ''}</div>
   ${loading ? '<div class="brands">' + '<div class="skeleton" style="width:64px;height:64px;border-radius:50%"></div>'.repeat(5) + '</div>' :
    `<div class="brands"><button class="brand-pill" data-b="" aria-pressed="${!state.brand}"><span class="ring">الكل</span>كل الماركات</button>
    ${brands.map(b => `<button class="brand-pill" data-b="${esc(b)}" aria-pressed="${state.brand === b}"><span class="ring">${esc(b.slice(0, 7))}</span>${esc(b)}</button>`).join('')}</div>`}
   <div class="toolbar"><label class="search">${ic('search')}<input id="q" placeholder="ابحثي عن ماركة أو لون…" value="${esc(state.q)}" aria-label="بحث"></label>
    <select id="sort" aria-label="ترتيب"><option value="new">الأحدث</option><option value="low">الأقل سعراً</option><option value="high">الأعلى سعراً</option></select></div>
   <div class="frow">${Object.values(colors).map(c => `<button class="chip" data-c="${esc(c.name)}" aria-pressed="${state.color === c.name}"><span class="sw" style="background:${sw(c)}"></span>${esc(c.name)}</button>`).join('')}</div>
   <div class="frow">${Object.entries(DUR).map(([k, v]) => `<button class="chip" data-d="${k}" aria-pressed="${state.dur === k}">${v}</button>`).join('')}</div>
   <div class="sec-title"><h2>${state.brand ? esc(state.brand) : 'كل العدسات'}</h2><span class="muted num">${loading ? '' : list.length + ' منتج'}</span></div>
   ${loading ? `<div class="grid">${'<div class="skeleton" style="aspect-ratio:.72"></div>'.repeat(4)}</div>` :
    list.length ? `<div class="grid">${list.map(card).join('')}</div>` :
    `<div class="empty"><div class="circle">${ic('search')}</div><b>${products.length ? 'لا توجد نتائج' : 'لا توجد منتجات حالياً'}</b><span class="muted">${products.length ? 'جرّبي لوناً أو ماركة أخرى' : 'تابعينا على إنستغرام لمعرفة الجديد'}</span></div>`}`;
  $('#sort').value = state.sort;
  $('#sort').onchange = e => { state.sort = e.target.value; home(); };
  $('#q').oninput = e => { state.q = e.target.value; const pos = e.target.selectionStart; home(); const q = $('#q'); q.focus(); q.setSelectionRange(pos, pos); };
  if ($('#clear')) $('#clear').onclick = () => { Object.assign(state, { brand: null, color: null, dur: null, q: '' }); home(); };
  app.querySelectorAll('[data-b]').forEach(b => { b.onclick = () => { state.brand = b.dataset.b || null; home(); }; });
  app.querySelectorAll('[data-c]').forEach(b => { b.onclick = () => { state.color = state.color === b.dataset.c ? null : b.dataset.c; home(); }; });
  app.querySelectorAll('[data-d]').forEach(b => { b.onclick = () => { state.dur = state.dur === b.dataset.d ? null : b.dataset.d; home(); }; });
  app.querySelectorAll('[data-open]').forEach(b => { b.onclick = () => go('product', { pid: b.dataset.open, ci: null, power: null, qty: 1 }); });
  app.querySelectorAll('[data-quick]').forEach(b => {
    b.onclick = () => {
      const p = products.find(x => x.id === b.dataset.quick);
      const c = (state.color && p.colors.find(x => x.name === state.color && x.stock)) || p.colors.find(x => x.stock);
      if (p.powers.length > 1) { go('product', { pid: p.id, ci: p.colors.indexOf(c), power: null, qty: 1 }); toast('اختاري القوة المناسبة'); return; }
      addToCart(p, c, p.powers[0], 1);
    };
  });
  bindHero();
}
function bindHero() {
  const t = $('#toShop'); if (t) t.onclick = e => { e.preventDefault(); const s = $('#shop'); if (s) s.scrollIntoView({ behavior: 'smooth' }); };
}
function card(p) {
  const cov = (state.color && p.colors.find(c => c.name === state.color)) || p.colors.find(c => c.stock) || p.colors[0];
  const off = p.old && p.old > p.price ? Math.round((1 - p.price / p.old) * 100) : 0;
  return `<article class="card" style="${cv(cov)}"><button class="ph ${cov.img ? 'has-img' : ''}" data-open="${esc(p.id)}" aria-label="${esc(p.name)}">${visual(cov, p.name + ' ' + cov.name, 1)}${off ? `<span class="tag">-${off}%</span>` : ''}${!stockOf(p) ? '<span class="tag out">نفدت</span>' : ''}</button>
   <div class="meta"><span class="brand">${esc(p.brand)} • ${DUR[p.dur] || ''}</span><button class="name" data-open="${esc(p.id)}">${esc(p.name)}</button>
   <div class="dots">${p.colors.map(c => `<span class="sw" style="background:${hexFor(c)}" title="${esc(c.name)}"></span>`).join('')}</div>
   <div class="foot"><span class="price num">${ils(p.price)}${off ? `<span class="old">${ils(p.old)}</span>` : ''}</span>
   <button class="quick" data-quick="${esc(p.id)}" aria-label="أضيفي للسلة" ${stockOf(p) && settings.open ? '' : 'disabled'}>${ic('plus')}</button></div></div></article>`;
}

// ------------------------------------------------------------------ صفحة المنتج
function product() {
  const p = products.find(x => x.id === state.pid);
  if (!p) return go('home');
  if (state.ci == null || !p.colors[state.ci]) { const i = p.colors.findIndex(c => c.stock); state.ci = i < 0 ? 0 : i; }
  state.power = state.power && p.powers.includes(state.power) ? state.power : p.powers[0];
  const c = p.colors[state.ci];
  const off = p.old && p.old > p.price;
  app.innerHTML = `<button class="back" id="back">${ic('back')} رجوع للمتجر</button>
  <div class="pd"><div class="gallery ${c.img ? 'has-img' : ''}" style="${cv(c)}">${visual(c, p.name + ' ' + c.name)}</div>
  <div class="stack">
   <div><span class="brandline">${esc(p.brand)}</span><h1>${esc(p.name)}</h1></div>
   <div><span class="price num" style="font-size:26px">${ils(p.price)}</span>${off ? `<span class="old" style="font-size:15px">${ils(p.old)}</span>` : ''}</div>
   <div class="specs"><div><small>مدة الاستخدام</small><b>${DUR[p.dur] || ''}</b></div><div><small>العبوة</small><b>زوج عدسات</b></div></div>
   <div><b>اللون: <span style="color:var(--plum)">${esc(c.name)}</span></b>
    <div class="swatches">${p.colors.map((x, i) => `<button class="swatch ${x.stock ? '' : 'out'}" data-i="${i}" aria-pressed="${i === state.ci}"><span style="background:${sw(x)}"></span>${esc(x.name)}</button>`).join('')}</div>
    ${!c.stock ? '<p class="hint" style="color:var(--bad)">هذا اللون نفد حالياً — اختاري لوناً آخر</p>' : c.stock <= 3 ? `<p class="hint" style="color:var(--warn)">باقي ${c.stock} فقط!</p>` : '<p class="hint" style="color:var(--ok)">متوفر</p>'}</div>
   ${p.powers.length > 1 ? `<div class="field"><label for="pw">القوة (النظر)</label><select id="pw">${p.powers.map(x => `<option value="${x}" ${x === state.power ? 'selected' : ''}>${x === '0.00' ? '0.00 — بدون نظر' : x}</option>`).join('')}</select></div>`
    : `<p class="muted" style="margin:0">${p.powers[0] === '0.00' ? 'عدسات تجميلية بدون نظر (0.00)' : 'القوة: ' + p.powers[0]}</p>`}
   ${p.desc ? `<p class="desc">${esc(p.desc)}</p>` : ''}
   <div class="note">${ic('info')}<span>احفظي العدسات في محلول خاص بعد كل استخدام، ولا تستخدميها أكثر من المدة المحددة.</span></div>
   <div class="buybar"><div class="qty"><button id="qp" aria-label="أكثر">+</button><span class="num">${state.qty}</span><button id="qm" aria-label="أقل">−</button></div>
    <button class="btn" id="add" style="flex:1" ${c.stock && settings.open ? '' : 'disabled'}>${ic('bag')} أضيفي للسلة • <span class="num">${ils(p.price * state.qty)}</span></button></div>
  </div></div>`;
  $('#back').onclick = () => go('home');
  app.querySelectorAll('.swatch').forEach(b => { b.onclick = () => { state.ci = +b.dataset.i; state.qty = 1; product(); }; });
  if ($('#pw')) $('#pw').onchange = e => { state.power = e.target.value; };
  $('#qm').onclick = () => { if (state.qty > 1) { state.qty--; product(); } };
  $('#qp').onclick = () => { if (state.qty < c.stock) { state.qty++; product(); } };
  $('#add').onclick = () => addToCart(p, c, state.power, state.qty);
}

// ------------------------------------------------------------------ السلة
const progress = step => `<div class="progress">${['السلة', 'العنوان', 'الدفع', 'تم'].map((l, i) => `${i ? '<hr>' : ''}<div class="${i <= step ? 'on' : ''}"><i>${i < step ? '✓' : i + 1}</i>${l}</div>`).join('')}</div>`;
const cColor = i => ({ name: i.color, hex: i.hex, img: i.img });

function cartView() {
  if (!cart.length) {
    app.innerHTML = `<div class="empty"><div class="circle">${ic('bag')}</div><h2>سلتك فارغة</h2><span class="muted">أضيفي عدساتك المفضلة لتظهر هنا</span><button class="btn" id="shop">تصفحي المتجر</button></div>`;
    $('#shop').onclick = () => go('home'); return;
  }
  app.innerHTML = `<div class="narrow">${progress(0)}<h2 style="margin:14px 0">سلة المشتريات</h2><div class="stack">
   ${cart.map((i, k) => `<div class="panel line-item"><div class="mini ${i.img ? 'has-img' : ''}" style="${cv(cColor(i))}">${visual(cColor(i), i.name, 1)}</div><div class="grow"><b>${esc(i.name)}</b><div class="muted" style="font-size:13px">${esc(i.brand)} • ${esc(i.color)}${i.power !== '0.00' ? ' • قوة ' + esc(i.power) : ''}</div><b class="price num">${ils(i.price * i.qty)}</b></div>
   <div class="qty"><button data-k="${k}" data-d="1" aria-label="أكثر">+</button><span class="num">${i.qty}</span><button data-k="${k}" data-d="-1" aria-label="أقل">−</button></div></div>`).join('')}
   <div class="panel stack" style="gap:8px"><div class="summary-row"><span>المجموع</span><span class="num">${ils(cartTotal())}</span></div><div class="summary-row muted"><span>التوصيل</span><span>حسب المحافظة</span></div></div>
   ${settings.open ? '<button class="btn block" id="co">متابعة لإدخال العنوان</button>' : '<div class="banner">المتجر لا يستقبل طلبات حالياً</div>'}</div></div>`;
  app.querySelectorAll('[data-k]').forEach(b => {
    b.onclick = () => {
      const i = cart[+b.dataset.k];
      const p = products.find(x => x.id === i.pid); const c = p && p.colors.find(x => x.name === i.color);
      const next = i.qty + +b.dataset.d;
      if (c && next > c.stock) { toast(`المتوفر ${c.stock} فقط`); return; }
      i.qty = next; if (i.qty <= 0) cart.splice(+b.dataset.k, 1);
      saveCart(); render();
    };
  });
  if ($('#co')) $('#co').onclick = () => go('checkout');
}

// ------------------------------------------------------------------ العنوان
function checkout() {
  if (!cart.length) return go('cart');
  const f = state.form || (state.form = store.get('yaqot_addr', { name: '', phone: '', gov: '', area: '', details: '' }));
  f.notes = f.notes || '';
  const g = GOV.find(x => x.k === f.gov);
  const fee = g ? feeOf(g.k) : 0;
  const areas = g ? [...g.a, ...(g.other ? ['أخرى'] : [])] : [];
  app.innerHTML = `<form class="narrow" id="cf" novalidate>${progress(1)}<h2 style="margin:14px 0">عنوان التوصيل</h2><div class="stack">
   <div class="panel stack">
    <div class="field"><label for="fn">الاسم الكامل</label><input id="fn" autocomplete="name" value="${esc(f.name)}" placeholder="مثال: سارة أحمد"><span class="err" id="e-fn"></span></div>
    <div class="field"><label for="fp">رقم الجوال</label><input id="fp" dir="ltr" inputmode="tel" autocomplete="tel" value="${esc(f.phone)}" placeholder="059 123 4567"><span class="err" id="e-fp"></span></div></div>
   <div class="panel stack">
    <div class="two"><div class="field"><label for="fg">المحافظة</label><select id="fg"><option value="">اختاري</option>${GOV.map(x => `<option value="${x.k}" ${x.k === f.gov ? 'selected' : ''}>${x.n}</option>`).join('')}</select><span class="err" id="e-fg"></span></div>
    <div class="field"><label for="fa">المنطقة</label><select id="fa" ${g ? '' : 'disabled'}><option value="">${g ? 'اختاري' : 'اختاري المحافظة أولاً'}</option>${areas.map(a => `<option ${a === f.area ? 'selected' : ''}>${a}</option>`).join('')}</select><span class="err" id="e-fa"></span></div></div>
    ${g && !g.other ? '<p class="muted" style="margin:0;font-size:13px">التوصيل في خانيونس متاح للمواصي والبلد والضهرة فقط.</p>' : ''}
    <div class="field"><label for="fd">العنوان بالتفصيل</label><textarea id="fd" rows="2" placeholder="الشارع، أقرب معلم، اسم المدرسة أو مركز الإيواء…">${esc(f.details)}</textarea><span class="err" id="e-fd"></span></div>
    <div class="field"><label for="fo">ملاحظات (اختياري)</label><input id="fo" value="${esc(f.notes)}"></div></div>
   <div class="panel stack" style="gap:8px">${cart.map(i => `<div class="summary-row"><span>${i.qty} × ${esc(i.name)} <span class="muted">(${esc(i.color)})</span></span><span class="num">${ils(i.price * i.qty)}</span></div>`).join('')}
    <div class="hr"></div><div class="summary-row"><span>المجموع</span><span class="num">${ils(cartTotal())}</span></div>
    <div class="summary-row"><span>التوصيل ${g ? '— ' + g.n : ''}</span><span class="num">${g ? ils(fee) : '—'}</span></div><div class="hr"></div>
    <div class="summary-row total-row"><span>الإجمالي</span><span class="num">${ils(cartTotal() + fee)}</span></div></div>
   <button class="btn block" type="submit">متابعة للدفع</button></div></form>`;
  const keep = () => Object.assign(f, { name: $('#fn').value, phone: $('#fp').value, details: $('#fd').value, notes: $('#fo').value });
  $('#fg').onchange = e => { keep(); f.gov = e.target.value; f.area = ''; checkout(); };
  $('#fa').onchange = e => { f.area = e.target.value; };
  $('#cf').onsubmit = e => {
    e.preventDefault(); keep();
    let ok = true;
    const set = (id, m) => { $('#e-' + id).textContent = m || ''; if (m) ok = false; };
    set('fn', f.name.trim().length < 3 ? 'أدخلي الاسم الكامل' : '');
    set('fp', normPhone(f.phone) ? '' : 'رقم غير صحيح — مثال: 0591234567');
    set('fg', g ? '' : 'اختاري المحافظة');
    set('fa', f.area ? '' : 'اختاري المنطقة');
    set('fd', f.details.trim().length < 5 ? 'اكتبي العنوان بالتفصيل' : '');
    if (!ok) { const el = app.querySelector('.err:not(:empty)'); if (el && el.previousElementSibling) el.previousElementSibling.focus(); return; }
    store.set('yaqot_addr', { name: f.name, phone: f.phone, gov: f.gov, area: f.area, details: f.details });
    pay.done = null; pay.error = '';
    go('pay');
  };
}

// ------------------------------------------------------------------ الدفع ورفع الإشعار
/** يصغّر الصورة قبل الإرسال (أسرع على الإنترنت الضعيف). */
function shrink(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.width, img.height));
      const cnv = document.createElement('canvas');
      cnv.width = Math.round(img.width * k); cnv.height = Math.round(img.height * k);
      cnv.getContext('2d').drawImage(img, 0, 0, cnv.width, cnv.height);
      URL.revokeObjectURL(url);
      resolve({ type: 'image/jpeg', data: cnv.toDataURL('image/jpeg', 0.82).split(',')[1], preview: cnv.toDataURL('image/jpeg', 0.5) });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      if (file.size > 8 * 1024 * 1024 || !/^image\//.test(file.type)) { reject(new Error('bad')); return; }
      const r = new FileReader();
      r.onload = () => resolve({ type: file.type, data: String(r.result).split(',')[1], preview: '' });
      r.onerror = reject; r.readAsDataURL(file);
    };
    img.src = url;
  });
}

function numberRow(label, number, name) {
  return `<div class="row wallet" style="background:var(--soft);border-radius:14px;padding:12px 14px"><div><small class="muted">${label}</small><div class="n num">${esc(number)}</div>${name ? `<small class="muted">باسم: ${esc(name)}</small>` : ''}</div><button class="btn ghost sm" type="button" data-copy="${esc(number)}">${ic('copy')} نسخ</button></div>`;
}

function payView() {
  if (pay.done) {
    const o = pay.done;
    app.innerHTML = `<div class="narrow">${progress(3)}<div class="panel stack" style="text-align:center;margin-top:14px;padding:28px">
     <div class="done-ic">${ic('check')}</div><h2>تم حجز طلبك!</h2>
     <p class="muted" style="margin:0">وصلنا إشعار التحويل. بعد مراجعته نتواصل معكِ على <span dir="ltr" class="num">${esc(o.phone)}</span> لترتيب التوصيل.</p>
     <div class="panel" style="background:var(--soft);border:0"><small class="muted">رقم الطلب</small><div class="price" style="font-size:24px">${esc(o.number)}</div><small class="muted">الإجمالي ${ils(o.total)}</small></div>
     ${DEMO ? '<p class="muted" style="font-size:13px;margin:0">هذه نسخة تجريبية — لم يُحفظ الطلب.</p>' : ''}
     <button class="btn" id="hm">متابعة التسوق</button></div></div>`;
    $('#hm').onclick = () => { pay.done = null; go('home'); };
    return;
  }
  if (!cart.length) return go('cart');
  const f = state.form; const g = f && GOV.find(x => x.k === f.gov);
  if (!g) return go('checkout');
  const total = cartTotal() + feeOf(g.k);
  const ms = methods();
  const m = ms.find(x => x.k === pay.method) || ms[0] || METHODS[0];
  pay.method = m.k;
  app.innerHTML = `<div class="narrow">${progress(2)}<div class="stack" style="margin-top:14px">
   <div class="amount"><div style="opacity:.85">المبلغ المطلوب تحويله</div><strong>${ils(total)}</strong><div style="opacity:.85">${cart.reduce((s, i) => s + i.qty, 0)} قطعة + توصيل ${esc(g.n)}</div></div>
   <div class="panel stack"><div class="row" style="justify-content:flex-start"><span class="stepnum">1</span><b>حوّلي المبلغ</b></div>
    ${ms.length > 1 ? `<div class="seg" role="group" aria-label="طريقة الدفع">${ms.map(x => `<button type="button" data-m="${x.k}" aria-pressed="${pay.method === x.k}">${x.label}</button>`).join('')}</div>` : ''}
    <p class="muted" style="margin:0;font-size:14px">${m.hint}</p>${numberRow(m.row, settings[m.k].number, settings[m.k].name)}
   </div>
   <div class="panel stack"><div class="row" style="justify-content:flex-start"><span class="stepnum">2</span><b>ارفعي صورة إشعار التحويل</b></div>
    <label class="upload req ${pay.receipt ? 'done' : ''}" for="rcpt">${pay.receipt
      ? `<div class="receipt-prev">${pay.receipt.preview ? `<img src="${pay.receipt.preview}" alt="إشعار التحويل">` : ''}<span>${ic('check')} تم إرفاق الإشعار — اضغطي للتغيير</span></div>`
      : `${ic('image')}<div>اضغطي لاختيار صورة الإشعار (سكرين شوت)</div>`}</label>
    <input type="file" accept="image/*" id="rcpt" hidden>
    <span class="err" id="e-rcpt"></span>
    <div class="field"><label for="ref">رقم العملية (اختياري)</label><input id="ref" dir="ltr" value="${esc(pay.ref)}" placeholder="TX12345678"></div>
    <input class="hp" id="website" tabindex="-1" autocomplete="off" aria-hidden="true">
   </div>
   ${pay.error ? `<div class="note" style="color:var(--bad)">${ic('alert')}<span>${esc(pay.error)}</span></div>` : ''}
   <button class="btn block" id="send" ${pay.sending ? 'disabled' : ''}>${pay.sending ? '<span class="spin"></span> جاري الإرسال…' : 'تأكيد الحجز'}</button>
   <p class="muted" style="text-align:center;margin:0;font-size:13px">بالضغط على تأكيد الحجز يُحجز طلبك حتى نراجع الإشعار.</p>
  </div></div>`;
  app.querySelectorAll('[data-m]').forEach(b => { b.onclick = () => { pay.ref = $('#ref').value; pay.method = b.dataset.m; payView(); }; });
  app.querySelectorAll('[data-copy]').forEach(b => {
    b.onclick = () => {
      const n = b.dataset.copy.replace(/\s/g, '');
      (navigator.clipboard ? navigator.clipboard.writeText(n) : Promise.reject()).then(() => toast('تم نسخ الرقم ' + n), () => toast('انسخي الرقم يدوياً: ' + n));
    };
  });
  $('#rcpt').onchange = async e => {
    const file = e.target.files[0]; if (!file) return;
    pay.ref = $('#ref').value;
    try { pay.receipt = await shrink(file); pay.error = ''; } catch (err) { pay.receipt = null; pay.error = 'تعذر قراءة الصورة، جرّبي سكرين شوت آخر'; }
    payView();
  };
  $('#send').onclick = () => submitOrder(g, total);
}

async function submitOrder(g, total) {
  pay.ref = $('#ref').value.trim();
  if (!pay.receipt) { $('#e-rcpt').textContent = 'ارفعي صورة إشعار التحويل أولاً'; return; }
  const f = state.form;
  const body = {
    name: f.name.trim(), phone: f.phone, gov: g.k, area: f.area, details: f.details.trim(), notes: (f.notes || '').trim(),
    method: pay.method, reference: pay.ref, website: $('#website').value,
    receipt: { type: pay.receipt.type, data: pay.receipt.data },
    items: cart.map(i => ({ id: i.pid, color: i.color, power: i.power, qty: i.qty })),
  };
  pay.sending = true; pay.error = ''; payView();
  try {
    let res;
    if (DEMO) {
      await new Promise(r => setTimeout(r, 700));
      res = { ok: true, number: 'YQ-' + (1000 + Math.floor(Math.random() * 900)), total };
    } else {
      const r = await fetch(API, { method: 'POST', body: JSON.stringify(body) }); // نص عادي: بدون طلب CORS مسبق
      res = await r.json();
    }
    pay.sending = false;
    if (!res.ok) { pay.error = res.error || 'حدث خطأ، حاولي مرة أخرى'; if (!DEMO) load(); else payView(); return; }
    pay.done = { number: res.number, total: res.total, phone: normPhone(f.phone) };
    cart = []; saveCart(); pay.receipt = null; pay.ref = '';
    if (!DEMO) load(); else render();
  } catch (err) {
    pay.sending = false;
    pay.error = 'تعذر الإرسال — تأكدي من الإنترنت وحاولي مرة أخرى. لم يُخصم أي شيء من المتجر.';
    payView();
  }
}

// ------------------------------------------------------------------ تشغيل
$('#goHome').onclick = () => go('home');
$('#goCart').onclick = () => go('cart');
load();
})();
