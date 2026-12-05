/* لوحة تحكم متجر ياقوت — خاصة بصاحبة المتجر فقط */
(() => {
'use strict';

const API = (window.YAQOT_API_URL || '').trim();
const DEMO = !API;
const STATUSES = ['بانتظار المراجعة', 'تم تأكيد الدفع', 'قيد التوصيل', 'تم التسليم', 'ملغي'];
const NEXT = { 'بانتظار المراجعة': 'تم تأكيد الدفع', 'تم تأكيد الدفع': 'قيد التوصيل', 'قيد التوصيل': 'تم التسليم' };
const NEXT_LABEL = { 'بانتظار المراجعة': 'تأكيد الدفع ✓', 'تم تأكيد الدفع': 'خرج للتوصيل', 'قيد التوصيل': 'تم التسليم ✓' };
const DUR = { daily: 'يومي', monthly: 'شهري', quarterly: '3 شهور', yearly: 'سنوي' };
const POWERS = ['0.00', '-0.50', '-0.75', '-1.00', '-1.25', '-1.50', '-1.75', '-2.00', '-2.25', '-2.50', '-2.75', '-3.00', '-3.50', '-4.00', '-4.50', '-5.00', '-5.50', '-6.00'];
const TOGGLES = ['المتجر مفتوح للطلبات', 'إيميل عند كل طلب جديد'];

// ------------------------------------------------------------------ أدوات
const $ = s => document.querySelector(s);
const root = $('#root');
const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const ils = v => `${Number(v || 0).toLocaleString('en', { maximumFractionDigits: 2 })} ₪`;
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* غير متاح */ } },
};
function toast(m) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(t._t); t._t = setTimeout(() => { t.hidden = true; }, 2800); }
function fmtDate(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return esc(iso);
  return d.toLocaleString('ar-EG-u-nu-latn', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}
const sIdx = s => Math.max(0, STATUSES.indexOf(s));
function phoneIntl(p) { p = String(p).replace(/\D/g, ''); return p.startsWith('0') ? '970' + p.slice(1) : p; }

const NAMED = { 'عسلي': '#A0703C', 'رمادي': '#8D9499', 'رمادي فضي': '#A4AAB0', 'فضي': '#A4AAB0', 'أزرق': '#4A7FB5', 'ازرق': '#4A7FB5', 'أخضر': '#5E8C61', 'اخضر': '#5E8C61', 'بني': '#6B4A2F', 'زيتي': '#7A7A3A', 'فيروزي': '#3FA7A3', 'بندقي': '#8E6B3E', 'أسود': '#2A2328', 'كحلي': '#2E3F66', 'سماوي': '#7FB3D9', 'بنفسجي': '#7A5BA8', 'كراميل': '#B3773A', 'ذهبي': '#C49A3A' };
function hexFor(c) {
  if (/^#?[0-9a-f]{6}$/i.test(c.hex || '')) return c.hex[0] === '#' ? c.hex : '#' + c.hex;
  const n = String(c.name || '').trim();
  const key = NAMED[n] ? n : Object.keys(NAMED).find(k => n.includes(k));
  return key ? NAMED[key] : '#8E7A92';
}
function shade(hex, amt) {
  const v = parseInt(hex.slice(1), 16);
  const f = x => Math.max(0, Math.min(255, Math.round(amt > 0 ? x + (255 - x) * amt : x * (1 + amt))));
  return '#' + [v >> 16, (v >> 8) & 255, v & 255].map(f).map(x => x.toString(16).padStart(2, '0')).join('');
}
const iris = c => { const h = hexFor(c); return `<div class="iris" style="--c:${h};--c2:${shade(h, .35)};--c3:${shade(h, -.45)}"></div>`; };

function shrink(file, max = 1600) {
  return new Promise((resolve, reject) => {
    if (!/^image\//.test(file.type || 'image/')) { reject(new Error('الملف ليس صورة')); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const cnv = document.createElement('canvas');
      cnv.width = Math.round(img.width * k); cnv.height = Math.round(img.height * k);
      cnv.getContext('2d').drawImage(img, 0, 0, cnv.width, cnv.height);
      URL.revokeObjectURL(url);
      const dataUrl = cnv.toDataURL('image/jpeg', 0.85);
      resolve({ type: 'image/jpeg', data: dataUrl.split(',')[1], preview: dataUrl, name: (file.name || 'photo').replace(/\.[^.]+$/, '') + '.jpg' });
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('تعذّر قراءة الصورة')); };
    img.src = url;
  });
}

const ICON = {
  orders: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5h10M9 12h10M9 19h10M4.5 5h.01M4.5 12h.01M4.5 19h.01"/></svg>',
  products: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.2"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>',
  help: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.4M12 17h.01"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4"/></svg>',
};

// ------------------------------------------------------------------ بيانات تجريبية
function demoDB() {
  const now = Date.now(), h = 3600e3;
  return {
    orders: [
      { number: 'YQ-1006', date: new Date(now - 0.4 * h).toISOString(), status: 'بانتظار المراجعة', name: 'سارة أحمد', phone: '0599123456', gov: 'غزة', area: 'الرمال', details: 'شارع الشهداء، قرب مفترق السرايا، عمارة النور ط3', items: 'Bella Elite Collection — عسلي — 0.00 × 1\nLensme Glow Series — أزرق — -1.50 × 1', count: 2, subtotal: 165, fee: 10, total: 175, method: 'جوال باي', reference: '88231907', receipt: 'demo', notes: 'الرجاء الاتصال قبل الوصول' },
      { number: 'YQ-1005', date: new Date(now - 3 * h).toISOString(), status: 'بانتظار المراجعة', name: 'مريم خالد', phone: '0567000111', gov: 'خانيونس', area: 'المواصي', details: 'خيمة رقم 14 بجانب نقطة المياه', items: 'FreshLook Colorblends — فيروزي — 0.00 × 1', count: 1, subtotal: 60, fee: 20, total: 80, method: 'بنك فلسطين', reference: '', receipt: 'demo', notes: '' },
      { number: 'YQ-1004', date: new Date(now - 20 * h).toISOString(), status: 'تم تأكيد الدفع', name: 'هبة يوسف', phone: '0598765432', gov: 'الوسطى', area: 'دير البلح', details: 'البلد، قرب مسجد الشهداء', items: 'Desio Sensual Beauty — عسلي — 0.00 × 1', count: 1, subtotal: 120, fee: 15, total: 135, method: 'جوال باي', reference: '77120045', receipt: 'demo', notes: '' },
      { number: 'YQ-1003', date: new Date(now - 30 * h).toISOString(), status: 'قيد التوصيل', name: 'لينا محمود', phone: '0592223344', gov: 'شمال غزة', area: 'جباليا', details: 'مخيم جباليا، بلوك 4', items: 'Anesthesia Addict Hazel — زيتي — 0.00 × 2', count: 2, subtotal: 220, fee: 15, total: 235, method: 'بنك فلسطين', reference: '', receipt: 'demo', notes: '' },
      { number: 'YQ-1002', date: new Date(now - 72 * h).toISOString(), status: 'تم التسليم', name: 'رنا سمير', phone: '0569998877', gov: 'غزة', area: 'تل الهوى', details: 'قرب جامعة القدس المفتوحة', items: 'Lensme Daily Natural — بني — -2.00 × 3', count: 3, subtotal: 135, fee: 10, total: 145, method: 'جوال باي', reference: '66012233', receipt: 'demo', notes: '' },
      { number: 'YQ-1001', date: new Date(now - 120 * h).toISOString(), status: 'ملغي', name: 'آلاء حسن', phone: '0595554433', gov: 'غزة', area: 'الشجاعية', details: 'شارع بغداد', items: 'Bella Elite Collection — رمادي — 0.00 × 1', count: 1, subtotal: 95, fee: 10, total: 105, method: 'جوال باي', reference: '', receipt: 'demo', notes: 'الإشعار غير واضح' },
      { number: 'YQ-0998', date: new Date(now - 400 * h).toISOString(), status: 'تم التسليم', name: 'نور الهدى', phone: '0597771122', gov: 'الوسطى', area: 'النصيرات', details: 'السوق', items: 'Bella Elite Collection — عسلي — 0.00 × 1', count: 1, subtotal: 95, fee: 15, total: 110, method: 'بنك فلسطين', reference: '', receipt: 'demo', notes: '', archived: true },
    ],
    products: [
      { id: 'B1', brand: 'Bella', name: 'Elite Collection', price: 95, old: 120, dur: 'quarterly', powers: ['0.00'], desc: 'عدسات بلمسة طبيعية تدوم 3 شهور.', active: true, colors: [{ name: 'عسلي', stock: 8, active: true }, { name: 'رمادي', stock: 4, active: true }, { name: 'بندقي', stock: 0, active: true }] },
      { id: 'L1', brand: 'Lensme', name: 'Glow Series', price: 70, dur: 'monthly', powers: ['0.00', '-0.50', '-1.00', '-1.50', '-2.00', '-3.00'], desc: '', active: true, colors: [{ name: 'أزرق', stock: 6, active: true }, { name: 'أخضر', stock: 5, active: true }] },
      { id: 'A1', brand: 'Anesthesia', name: 'Addict Hazel', price: 110, dur: 'yearly', powers: ['0.00'], desc: '', active: true, colors: [{ name: 'عسلي', stock: 3, active: true }, { name: 'زيتي', stock: 7, active: true }] },
      { id: 'F1', brand: 'FreshLook', name: 'Colorblends', price: 60, old: 75, dur: 'monthly', powers: ['0.00', '-0.75', '-1.25', '-2.50'], desc: '', active: true, colors: [{ name: 'فيروزي', stock: 9, active: true }, { name: 'رمادي', stock: 6, active: true }, { name: 'بني', stock: 5, active: true }] },
      { id: 'D1', brand: 'Desio', name: 'Sensual Beauty', price: 120, dur: 'quarterly', powers: ['0.00'], desc: '', active: false, colors: [{ name: 'رمادي فضي', stock: 2, active: true }, { name: 'عسلي', stock: 6, active: true }] },
    ],
    settings: {
      'المتجر مفتوح للطلبات': 'نعم', 'رقم محفظة جوال باي': '0567602284', 'اسم صاحب محفظة جوال باي': '', 'رقم محفظة بال باي': '0567602284', 'اسم صاحب محفظة بال باي': '', 'رقم حساب بنك فلسطين': '0595030092', 'اسم صاحب حساب بنك فلسطين': 'روان أبو سمره',
      'رسوم توصيل شمال غزة': '15', 'رسوم توصيل غزة': '10', 'رسوم توصيل الوسطى': '15', 'رسوم توصيل خانيونس': '20', 'حساب إنستغرام': 'yaqot_store9', 'رقم واتساب المتجر': '', 'إيميل عند كل طلب جديد': 'لا',
    },
  };
}
const DEMO_RECEIPT = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="360" height="520"><rect width="100%" height="100%" fill="#f4f1f6"/><rect x="30" y="30" width="300" height="460" rx="18" fill="#fff" stroke="#e3dbe8"/><text x="180" y="90" font-family="sans-serif" font-size="22" text-anchor="middle" fill="#5B2A6B">إشعار تحويل</text><text x="180" y="150" font-family="sans-serif" font-size="16" text-anchor="middle" fill="#777">صورة تجريبية</text><text x="180" y="260" font-family="sans-serif" font-size="40" text-anchor="middle" fill="#2a2328">175 ₪</text><text x="180" y="330" font-family="sans-serif" font-size="15" text-anchor="middle" fill="#777">0567602284</text></svg>');
let demo = null;
let demoNext = 7;

async function demoCall(action, d) {
  await new Promise(r => setTimeout(r, 250));
  demo = demo || demoDB();
  const find = n => demo.orders.find(o => o.number === n);
  switch (action) {
    case 'login': return { token: 'demo' };
    case 'orders': return { orders: JSON.parse(JSON.stringify(demo.orders)) };
    case 'receipt': return { type: 'demo', data: DEMO_RECEIPT };
    case 'setStatus': { const o = find(d.number); if (o) o.status = d.status; return {}; }
    case 'archive': { let n = 0; demo.orders.forEach(o => { if (o.status === 'تم التسليم' && !o.archived) { o.archived = true; n++; } }); return { moved: n }; }
    case 'products': return { products: JSON.parse(JSON.stringify(demo.products)) };
    case 'saveProduct': {
      const p = JSON.parse(JSON.stringify(d.product));
      if (!p.id) { p.id = ((p.brand.match(/[A-Za-z]/) || ['P'])[0].toUpperCase()) + (demoNext++); demo.products.push(p); }
      else demo.products = demo.products.map(x => x.id === p.id ? p : x);
      return { id: p.id };
    }
    case 'deleteProduct': demo.products = demo.products.filter(x => x.id !== d.id); return { deleted: 1 };
    case 'uploadImage': return { url: 'data:' + d.image.type + ';base64,' + d.image.data };
    case 'settings': return { settings: Object.assign({}, demo.settings) };
    case 'saveSettings': { const s = Object.assign({}, d.settings); delete s['كلمة سر لوحة التحكم']; Object.assign(demo.settings, s); return { settings: Object.assign({}, demo.settings) }; }
    default: return {};
  }
}

// ------------------------------------------------------------------ الاتصال بالخادم
let token = store.get('yaqot_admin_token', null);
async function call(action, extra = {}) {
  if (DEMO) return demoCall(action, extra);
  let res;
  try {
    res = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ action, token }, extra)) });
  } catch (e) { throw new Error('لا يوجد اتصال بالإنترنت. تأكدي من الشبكة وحاولي مرة أخرى'); }
  let data;
  try { data = await res.json(); } catch (e) { throw new Error('رد غير متوقع من الخادم. تأكدي من رابط النشر في config.js'); }
  if (!data.ok) {
    if (data.auth && action !== 'login') { logout(true); }
    throw new Error(data.error || 'حدث خطأ');
  }
  return data;
}

// ------------------------------------------------------------------ الحالة
const S = {
  tab: 'orders', orders: null, products: null, settings: null,
  filter: 'بانتظار المراجعة', q: '', loading: false, editing: null, confirmDel: false, err: '',
  seen: store.get('yaqot_admin_seen', []), newCount: 0,
};
let timer = null;

function logout(expired) {
  if (!expired && token && !DEMO) call('logout').catch(() => {});
  token = null; store.set('yaqot_admin_token', null);
  ['orders', 'products', 'settings'].forEach(k => store.set(cacheKey(k), null));
  clearInterval(timer);
  S.orders = S.products = S.settings = null;
  renderLogin(expired ? 'انتهت الجلسة، سجّلي الدخول مرة أخرى' : '');
}

// ------------------------------------------------------------------ تسجيل الدخول
function renderLogin(msg = '') {
  root.innerHTML = `
  <main class="login">
    <form class="box" id="loginForm" novalidate>
      <div class="lock">${ICON.lock}</div>
      <h1 style="text-align:center;font-size:22px;margin:0">لوحة تحكم ياقوت</h1>
      <p class="muted" style="text-align:center;margin:0">خاصة بصاحبة المتجر فقط</p>
      <div class="field">
        <label for="pw">كلمة السر</label>
        <input id="pw" type="password" autocomplete="current-password" required>
        <div class="err" id="pwErr">${esc(msg)}</div>
      </div>
      <button class="btn block" id="loginBtn" type="submit">دخول</button>
    </form>
  </main>`;
  $('#pw').focus();
  $('#loginForm').onsubmit = async e => {
    e.preventDefault();
    const pw = $('#pw').value;
    if (!pw) { $('#pwErr').textContent = 'اكتبي كلمة السر'; return; }
    const b = $('#loginBtn'); b.disabled = true; b.innerHTML = '<span class="spin"></span>';
    try {
      const r = await call('login', { password: pw });
      token = r.token; store.set('yaqot_admin_token', token);
      start();
    } catch (err) {
      $('#pwErr').textContent = err.message; b.disabled = false; b.textContent = 'دخول';
    }
  };
}

// ------------------------------------------------------------------ الإطار
function start() {
  S.orders = S.orders || cacheGet('orders');
  S.products = S.products || cacheGet('products');
  S.settings = S.settings || cacheGet('settings');
  shell();
  if (S.orders) { renderOrders(); updateBadge(); }
  loadOrders(!!S.orders);
  clearInterval(timer);
  timer = setInterval(() => {
    if (document.hidden) return;
    loadOrders(true);
    if (S.tab === 'products') loadProducts(true);
  }, 20000);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !token) return;
  loadOrders(true);
  if (S.tab === 'products') loadProducts(true);
});
// لا نعيد رسم الصفحة وهي تكتب أو تختار أو نافذة مفتوحة
function busy() {
  const a = document.activeElement;
  return !$('#modal').hidden || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
}
// نسخة محفوظة على الجهاز تظهر فوراً عند فتح اللوحة، ثم تتحدّث من الملف
const cacheKey = k => 'yaqot_admin_' + k + (DEMO ? '_demo' : '');
function cacheSet(k, v) { if (!DEMO) store.set(cacheKey(k), v); }
function cacheGet(k) { return DEMO ? null : store.get(cacheKey(k), null); }

function shell() {
  root.innerHTML = `
  <header class="ahead"><div class="in">
    <h1><img src="assets/favicon.png" alt="" width="30" height="30" style="border-radius:9px"> لوحة ياقوت</h1>
    <a class="btn ghost sm" href="./" target="_blank" rel="noopener">فتح المتجر</a>
    <button class="btn ghost sm" id="outBtn" type="button">خروج</button>
  </div></header>
  <nav class="atabs" id="tabs">
    ${[['orders', 'الطلبات'], ['products', 'المنتجات'], ['settings', 'الإعدادات'], ['help', 'الشرح']].map(([k, l]) =>
      `<button type="button" data-tab="${k}" aria-current="${S.tab === k}">${ICON[k]}<span>${l}</span>${k === 'orders' ? '<b class="cnt" id="newCnt" hidden></b>' : ''}</button>`).join('')}
  </nav>
  <main class="awrap" id="view"></main>`;
  $('#outBtn').onclick = () => logout(false);
  $('#tabs').onclick = e => {
    const b = e.target.closest('[data-tab]'); if (!b) return;
    S.tab = b.dataset.tab; S.editing = null; S.confirmDel = false;
    document.querySelectorAll('#tabs [data-tab]').forEach(x => x.setAttribute('aria-current', x === b));
    window.scrollTo(0, 0);
    if (S.tab === 'orders') { if (S.orders) renderOrders(); loadOrders(true); }
    else if (S.tab === 'products') { if (S.products) renderProducts(); loadProducts(true); }
    else if (S.tab === 'settings') { if (S.settings) renderSettings(); else loadSettings(); }
    else renderHelp();
  };
}
const view = () => $('#view');
function loading() { view().innerHTML = '<div class="skeleton" style="height:90px;margin-bottom:12px"></div><div class="skeleton" style="height:180px;margin-bottom:12px"></div><div class="skeleton" style="height:180px"></div>'; }
function failed(msg, retry) {
  view().innerHTML = `<div class="banner" style="display:grid;gap:10px">${esc(msg)}<button class="btn sm" id="retry" type="button">إعادة المحاولة</button></div>`;
  $('#retry').onclick = retry;
}

// ------------------------------------------------------------------ الطلبات
async function loadOrders(silent) {
  if (!silent && !S.orders) loading();
  const rb = $('#refBtn'); if (rb) rb.classList.add('spinning');
  try {
    const r = await call('orders');
    const before = new Set((S.orders || []).map(o => o.number));
    const fresh = S.orders ? r.orders.filter(o => !before.has(o.number)) : [];
    const changed = JSON.stringify(r.orders) !== JSON.stringify(S.orders);
    S.orders = r.orders; cacheSet('orders', S.orders);
    if (silent && fresh.length) toast(fresh.length === 1 ? 'وصل طلب جديد 🎉' : `وصلت ${fresh.length} طلبات جديدة 🎉`);
    updateBadge();
    if (S.tab === 'orders' && (changed || !silent) && !busy()) renderOrders();
  } catch (e) {
    if (!token) return;
    if (!silent) failed(e.message, () => loadOrders());
  } finally { const b = $('#refBtn'); if (b) b.classList.remove('spinning'); }
}
function updateBadge() {
  const n = (S.orders || []).filter(o => o.status === 'بانتظار المراجعة' && !o.archived).length;
  const c = $('#newCnt'); if (c) { c.hidden = !n; c.textContent = n; }
  document.title = n ? `(${n}) لوحة تحكم ياقوت` : 'لوحة تحكم ياقوت';
}

function orderMatches(o) {
  const f = S.filter;
  if (f === 'الأرشيف') { if (!o.archived) return false; }
  else if (f === 'الكل') { /* الكل */ }
  else if (o.archived || o.status !== f) return false;
  if (!S.q) return true;
  const q = S.q.trim().toLowerCase();
  return [o.number, o.name, o.phone, o.area, o.gov].some(v => String(v).toLowerCase().includes(q));
}

function renderOrders() {
  const all = S.orders || [];
  const active = all.filter(o => !o.archived);
  const count = s => active.filter(o => o.status === s).length;
  const today = new Date().toDateString();
  const todays = all.filter(o => new Date(o.date).toDateString() === today && o.status !== 'ملغي');
  const filters = [...STATUSES.map(s => [s, count(s)]), ['الأرشيف', all.filter(o => o.archived).length], ['الكل', all.length]];
  const list = all.filter(orderMatches);
  const deliveredActive = count('تم التسليم');

  view().innerHTML = `
  <div class="stats">
    <button class="stat hl" type="button" data-f="بانتظار المراجعة"><small>طلبات جديدة تحتاج مراجعة</small><b>${count('بانتظار المراجعة')}</b></button>
    <div class="stat"><small>طلبات اليوم</small><b>${todays.length}</b></div>
    <div class="stat"><small>مبيعات اليوم</small><b>${ils(todays.reduce((s, o) => s + o.total, 0))}</b></div>
  </div>
  <div style="display:flex;gap:8px;margin-bottom:10px">
    <div class="field" style="flex:1"><input id="q" type="search" placeholder="ابحثي بالاسم أو الجوال أو رقم الطلب" value="${esc(S.q)}" aria-label="بحث"></div>
    <button class="refresh" id="refBtn" type="button" aria-label="تحديث">${ICON.refresh}</button>
  </div>
  <div class="chips" style="display:flex;gap:8px;overflow-x:auto;padding-bottom:6px;margin-bottom:8px" id="fchips">
    ${filters.map(([f, n]) => `<button class="chip" type="button" data-f="${esc(f)}" aria-pressed="${S.filter === f}">${esc(f)} <span class="muted">${n}</span></button>`).join('')}
  </div>
  ${S.filter === 'تم التسليم' && deliveredActive ? `<div class="banner" style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0 0 12px;text-align:start"><span>الطلبات المسلّمة تظهر رمادية في ملف الطلبات. تقدري تنقليها للأرشيف لترتيب الملف.</span><button class="btn sm" id="archBtn" type="button">نقل ${deliveredActive} للأرشيف</button></div>` : ''}
  <div style="display:grid;gap:12px" id="olist">
    ${list.length ? list.map(orderCard).join('') : `<div class="muted" style="text-align:center;padding:40px 10px">${S.q ? 'لا توجد نتائج للبحث' : S.filter === 'بانتظار المراجعة' ? 'لا توجد طلبات جديدة حالياً ✨' : 'لا توجد طلبات هنا'}</div>`}
  </div>`;

  const q = $('#q');
  q.oninput = () => { S.q = q.value; const pos = q.selectionStart; renderOrders(); const n = $('#q'); n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} };
  view().querySelectorAll('[data-f]').forEach(b => { b.onclick = () => { S.filter = b.dataset.f; renderOrders(); }; });
  $('#refBtn').onclick = () => loadOrders(true).then(() => toast('تم التحديث'));
  const ab = $('#archBtn');
  if (ab) ab.onclick = async () => {
    ab.disabled = true; ab.innerHTML = '<span class="spin"></span>';
    try { const r = await call('archive'); toast(`تم نقل ${r.moved} طلب للأرشيف`); await loadOrders(true); }
    catch (e) { toast(e.message); ab.disabled = false; }
  };
  $('#olist').onclick = onOrderClick;
  $('#olist').onchange = e => {
    const sel = e.target.closest('select[data-status]');
    if (sel) changeStatus(sel.dataset.status, sel.value, sel);
  };
}

function orderCard(o) {
  const i = sIdx(o.status);
  const cls = o.status === 'بانتظار المراجعة' && !o.archived ? 'new' : (o.status === 'تم التسليم' || o.status === 'ملغي') ? 'done' : '';
  const next = !o.archived && NEXT[o.status];
  return `
  <article class="ocard ${cls}" data-n="${esc(o.number)}">
    <div class="otop">
      <div><div class="num">${esc(o.number)}</div><small class="muted">${fmtDate(o.date)}</small></div>
      <span class="pill s${i}">${esc(o.status)}${o.archived ? ' · بالأرشيف' : ''}</span>
    </div>
    <div class="kv">
      <span>الاسم</span><b>${esc(o.name)}</b>
      <span>الجوال</span><b dir="ltr" style="text-align:end">${esc(o.phone)}</b>
      <span>العنوان</span><div>${esc(o.gov)} — ${esc(o.area)}<br><small class="muted">${esc(o.details)}</small></div>
      ${o.notes ? `<span>ملاحظة</span><div>${esc(o.notes)}</div>` : ''}
    </div>
    <div class="items">${esc(o.items)}</div>
    <div class="kv">
      <span>المبلغ</span><div>${ils(o.subtotal)} + توصيل ${ils(o.fee)} = <b>${ils(o.total)}</b></div>
      <span>الدفع</span><div>${esc(o.method)}${o.reference ? ` · رقم العملية <b dir="ltr">${esc(o.reference)}</b>` : ''}</div>
    </div>
    <div class="acts">
      ${o.receipt ? `<button class="btn soft sm" type="button" data-act="receipt">🧾 عرض الإشعار</button>` : '<span class="muted" style="align-self:center">لا يوجد إشعار</span>'}
      <a class="btn ghost sm" href="tel:${esc(o.phone)}">اتصال</a>
      <a class="btn ghost sm" href="https://wa.me/${phoneIntl(o.phone)}?text=${encodeURIComponent(`مرحباً ${o.name}، بخصوص طلبك ${o.number} من متجر ياقوت`)}" target="_blank" rel="noopener">واتساب</a>
    </div>
    ${o.archived ? '' : `
    <div class="acts">
      ${next ? `<button class="btn sm" type="button" data-act="next">${NEXT_LABEL[o.status]}</button>` : ''}
      <div class="field" style="flex:1 1 160px"><select data-status="${esc(o.number)}" aria-label="تغيير الحالة">${STATUSES.map(s => `<option ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
    </div>`}
  </article>`;
}

function onOrderClick(e) {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const n = b.closest('[data-n]').dataset.n;
  const o = S.orders.find(x => x.number === n);
  if (b.dataset.act === 'receipt') showReceipt(o);
  if (b.dataset.act === 'next') changeStatus(n, NEXT[o.status], b);
}

async function changeStatus(n, status, el) {
  const o = S.orders.find(x => x.number === n);
  if (!o || o.status === status) return;
  if (status === 'ملغي' && !el.dataset.sure) {
    // تأكيد داخل الصفحة بدل نافذة المتصفح
    openModal(`<h3 style="margin:0">إلغاء الطلب ${esc(n)}؟</h3><p class="muted" style="margin:0">سيتم إرجاع الكمية للمخزون تلقائياً.</p>
      <div class="acts"><button class="btn danger" id="yes" type="button">نعم، إلغاء الطلب</button><button class="btn ghost" id="no" type="button">رجوع</button></div>`);
    $('#no').onclick = () => { closeModal(); renderOrders(); };
    $('#yes').onclick = () => { closeModal(); el.dataset.sure = '1'; changeStatus(n, status, el); };
    return;
  }
  el.disabled = true;
  try {
    await call('setStatus', { number: n, status });
    o.status = status;
    toast(`الطلب ${n}: ${status}`);
    updateBadge(); renderOrders();
  } catch (e) { toast(e.message); el.disabled = false; renderOrders(); }
}

async function showReceipt(o) {
  openModal(`<div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">إشعار الطلب ${esc(o.number)}</h3><button class="btn ghost sm" id="mClose" type="button">إغلاق</button></div>
    <div class="kv" style="display:grid;grid-template-columns:auto 1fr;gap:4px 12px"><span class="muted">المطلوب</span><b>${ils(o.total)}</b><span class="muted">الطريقة</span><span>${esc(o.method)}</span>${o.reference ? `<span class="muted">رقم العملية</span><b dir="ltr" style="text-align:end">${esc(o.reference)}</b>` : ''}</div>
    <div id="rImg" class="skeleton" style="height:320px"></div>
    <p class="muted" style="margin:0;font-size:13px">تأكدي إن المبلغ والرقم المحوَّل له صحيحين قبل الضغط على «تأكيد الدفع».</p>`);
  $('#mClose').onclick = closeModal;
  try {
    const r = await call('receipt', { number: o.number });
    const src = r.type === 'demo' ? r.data : `data:${r.type};base64,${r.data}`;
    const box = $('#rImg'); if (!box) return;
    box.className = ''; box.style.height = '';
    if (/pdf/.test(r.type)) box.innerHTML = `<a class="btn block" href="${src}" download="${esc(o.number)}.pdf">تحميل الإشعار (PDF)</a>`;
    else box.innerHTML = `<a href="${src}" target="_blank" rel="noopener"><img src="${src}" alt="إشعار التحويل"></a>`;
  } catch (e) { const box = $('#rImg'); if (box) { box.className = 'banner'; box.style.height = ''; box.textContent = e.message; } }
}

function openModal(html) { $('#modalBody').innerHTML = html; $('#modal').hidden = false; }
function closeModal() { $('#modal').hidden = true; $('#modalBody').innerHTML = ''; }
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });

// ------------------------------------------------------------------ المنتجات
async function loadProducts(silent) {
  if (!S.products) loading();
  try {
    const ps = (await call('products')).products;
    const changed = JSON.stringify(ps) !== JSON.stringify(S.products);
    S.products = ps; cacheSet('products', ps);
    if (S.tab === 'products' && !S.editing && (changed || !silent) && !busy()) renderProducts();
  } catch (e) { if (token && !silent) failed(e.message, () => loadProducts()); }
}

function renderProducts() {
  if (S.editing) { renderEditor(); return; }
  const ps = S.products || [];
  view().innerHTML = `
  <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px">
    <h2 style="margin:0;font-size:20px">المنتجات <small class="muted">(${ps.length})</small></h2>
    <button class="btn" id="addBtn" type="button">+ إضافة منتج</button>
  </div>
  <div style="display:grid;gap:10px" id="plist">
    ${ps.length ? ps.map(p => {
      const stock = p.colors.reduce((s, c) => s + (Number(c.stock) || 0), 0);
      const c0 = p.colors.find(c => c.img) || p.colors[0] || { name: '' };
      return `<div class="prow ${p.active ? '' : 'off'}" data-id="${esc(p.id)}">
        <div class="th">${c0.img ? `<img src="${esc(String(c0.img).replace(/([?&]sz=)w\d+/, '$1w200'))}" alt="" loading="lazy" decoding="async">` : iris(c0)}</div>
        <div class="info">
          <b>${esc(p.brand)} ${esc(p.name)}</b>
          <div class="muted" style="font-size:13px">${ils(p.price)} · ${esc(DUR[p.dur] || '')} · ${p.colors.map(c => esc(c.name)).join('، ')}</div>
          <div style="font-size:13px;${stock ? '' : 'color:var(--bad);font-weight:600'}">${stock ? `المتوفر: ${stock} قطعة` : 'نفدت الكمية'}${p.active ? '' : ' · <span class="muted">مخفي عن الزبائن</span>'}</div>
        </div>
        <button class="switch" type="button" role="switch" aria-checked="${!!p.active}" aria-label="ظاهر في المتجر" data-toggle></button>
        <button class="btn ghost sm" type="button" data-edit>تعديل</button>
      </div>`;
    }).join('') : '<div class="muted" style="text-align:center;padding:40px">لا توجد منتجات بعد. اضغطي «إضافة منتج».</div>'}
  </div>`;
  $('#addBtn').onclick = () => { S.editing = { brand: '', name: '', price: '', old: '', dur: 'monthly', powers: ['0.00'], desc: '', active: true, colors: [{ name: '', stock: '', img: '', active: true }] }; S.confirmDel = false; S.err = ''; renderEditor(); };
  $('#plist').onclick = async e => {
    const row = e.target.closest('[data-id]'); if (!row) return;
    const p = S.products.find(x => x.id === row.dataset.id);
    if (e.target.closest('[data-edit]')) { S.editing = JSON.parse(JSON.stringify(p)); S.confirmDel = false; S.err = ''; renderEditor(); window.scrollTo(0, 0); }
    const t = e.target.closest('[data-toggle]');
    if (t) {
      t.disabled = true;
      const upd = Object.assign({}, p, { active: !p.active });
      try { await call('saveProduct', { product: upd }); p.active = upd.active; toast(p.active ? 'المنتج ظاهر الآن في المتجر' : 'تم إخفاء المنتج من المتجر'); renderProducts(); }
      catch (err) { toast(err.message); t.disabled = false; }
    }
  };
}

function renderEditor() {
  const p = S.editing;
  const isNew = !p.id;
  const powerSet = new Set(p.powers || []);
  const extraPowers = (p.powers || []).filter(x => !POWERS.includes(x));
  view().innerHTML = `
  <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px">
    <button class="btn ghost sm" id="back" type="button">→ رجوع</button>
    <h2 style="margin:0;font-size:20px">${isNew ? 'منتج جديد' : 'تعديل ' + esc(p.brand + ' ' + p.name)}</h2>
  </div>
  <form id="pform" novalidate style="display:grid;gap:14px;background:var(--surface);border:1px solid var(--line);border-radius:20px;padding:16px">
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
      <div class="field"><label for="f_brand">الماركة *</label><input id="f_brand" value="${esc(p.brand)}" placeholder="مثال: Bella" required></div>
      <div class="field"><label for="f_name">اسم المنتج *</label><input id="f_name" value="${esc(p.name)}" placeholder="مثال: Elite Collection" required></div>
      <div class="field"><label for="f_price">السعر (₪) *</label><input id="f_price" type="number" inputmode="decimal" min="0" value="${esc(p.price)}" required></div>
      <div class="field"><label for="f_old">السعر قبل الخصم <small class="muted">(اختياري)</small></label><input id="f_old" type="number" inputmode="decimal" min="0" value="${esc(p.old || '')}"></div>
    </div>
    <div class="field"><label>مدة الاستخدام</label>
      <div class="seg" id="f_dur">${Object.entries(DUR).map(([k, l]) => `<button type="button" data-d="${k}" aria-pressed="${p.dur === k}">${l}</button>`).join('')}</div>
    </div>
    <div class="field"><label>القوة (النظر) المتوفرة <small class="muted">— اختاري كل القياسات المتوفرة. 0.00 = بدون نظر</small></label>
      <div class="pwr" id="f_pw">${[...POWERS, ...extraPowers].map(x => `<button class="chip" type="button" data-p="${x}" aria-pressed="${powerSet.has(x)}" dir="ltr">${x}</button>`).join('')}</div>
    </div>
    <div class="field"><label for="f_desc">وصف قصير <small class="muted">(اختياري)</small></label><textarea id="f_desc" rows="2">${esc(p.desc)}</textarea></div>

    <div class="field"><label>الألوان والكميات *</label>
      <div style="display:grid;gap:10px" id="f_colors">
        ${p.colors.map((c, i) => `
        <div class="crd" data-i="${i}">
          <label class="photo" title="صورة اللون">
            ${c.img ? `<img src="${esc(c.img)}" alt="">` : c.name ? `<div style="width:64%">${iris(c)}</div>` : '+ صورة'}
            <input type="file" accept="image/*" hidden data-img="${i}">
          </label>
          <div class="fields">
            <input class="cname" data-k="name" value="${esc(c.name)}" placeholder="اسم اللون (عسلي، رمادي…)" aria-label="اسم اللون" style="border:1.5px solid var(--line);border-radius:12px;padding:10px 12px">
            <input class="cstock" data-k="stock" type="number" inputmode="numeric" min="0" value="${esc(c.stock)}" placeholder="الكمية" aria-label="الكمية" style="border:1.5px solid var(--line);border-radius:12px;padding:10px 12px">
            <div class="wide" style="justify-content:space-between;align-items:center">
              <small class="muted">${c.img ? '<button type="button" class="btn ghost sm" data-noimg="' + i + '">حذف الصورة</button>' : 'اضغطي المربع لإضافة صورة'}</small>
              ${p.colors.length > 1 ? `<button type="button" class="btn dghost sm" data-rm="${i}">حذف اللون</button>` : ''}
            </div>
          </div>
        </div>`).join('')}
      </div>
      <button class="btn soft" type="button" id="addColor" style="margin-top:4px">+ إضافة لون</button>
    </div>

    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;border-top:1px solid var(--line);padding-top:12px">
      <div><b>ظاهر في المتجر</b><div class="muted" style="font-size:13px">لو أطفأتيه، المنتج يختفي عن الزبائن بدون ما ينحذف</div></div>
      <button class="switch" type="button" role="switch" id="f_active" aria-checked="${!!p.active}" aria-label="ظاهر في المتجر"></button>
    </div>
    <div class="err" id="perr" style="color:var(--bad);font-weight:600">${esc(S.err)}</div>
    <button class="btn block" type="submit" id="saveP">${isNew ? 'إضافة المنتج' : 'حفظ التعديلات'}</button>
    ${isNew ? '' : S.confirmDel ? `
      <div class="confirm"><b>متأكدة إنك بدك تحذفي «${esc(p.brand + ' ' + p.name)}» نهائياً؟</b><span class="muted" style="font-size:13px">لو بدك توقفي بيعه مؤقتاً، الأفضل تطفي «ظاهر في المتجر».</span>
      <div class="acts"><button class="btn danger" type="button" id="delYes">نعم، احذفيه</button><button class="btn ghost" type="button" id="delNo">لا، رجوع</button></div></div>`
      : '<button class="btn dghost block" type="button" id="delP">حذف المنتج</button>'}
  </form>`;

  const form = $('#pform');
  const sync = () => {
    p.brand = $('#f_brand').value.trim(); p.name = $('#f_name').value.trim();
    p.price = $('#f_price').value; p.old = $('#f_old').value; p.desc = $('#f_desc').value;
    form.querySelectorAll('.crd').forEach(row => {
      const c = p.colors[+row.dataset.i];
      c.name = row.querySelector('.cname').value.trim(); c.stock = row.querySelector('.cstock').value;
    });
  };
  $('#back').onclick = () => { S.editing = null; renderProducts(); };
  $('#f_dur').onclick = e => { const b = e.target.closest('[data-d]'); if (!b) return; p.dur = b.dataset.d; $('#f_dur').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); };
  $('#f_pw').onclick = e => {
    const b = e.target.closest('[data-p]'); if (!b) return;
    const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on);
    p.powers = [...$('#f_pw').querySelectorAll('[aria-pressed="true"]')].map(x => x.dataset.p);
  };
  $('#f_active').onclick = e => { p.active = !p.active; e.currentTarget.setAttribute('aria-checked', p.active); };
  $('#addColor').onclick = () => { sync(); p.colors.push({ name: '', stock: '', img: '', active: true }); renderEditor(); const ins = form.ownerDocument.querySelectorAll('.cname'); ins[ins.length - 1].focus(); };
  $('#f_colors').onclick = e => {
    const rm = e.target.closest('[data-rm]'); if (rm) { sync(); p.colors.splice(+rm.dataset.rm, 1); renderEditor(); }
    const ni = e.target.closest('[data-noimg]'); if (ni) { sync(); p.colors[+ni.dataset.noimg].img = ''; renderEditor(); }
  };
  $('#f_colors').onchange = async e => {
    const inp = e.target.closest('[data-img]'); if (!inp || !inp.files[0]) return;
    sync();
    const i = +inp.dataset.img;
    const box = inp.closest('.photo'); box.innerHTML = '<span class="spin"></span>';
    try {
      const img = await shrink(inp.files[0], 1000);
      const r = await call('uploadImage', { image: { type: img.type, data: img.data, name: img.name } });
      p.colors[i].img = r.url; toast('تم رفع الصورة');
    } catch (err) { toast(err.message || 'تعذّر رفع الصورة'); }
    renderEditor();
  };
  const del = $('#delP'); if (del) del.onclick = () => { sync(); S.confirmDel = true; renderEditor(); $('#delYes').scrollIntoView({ block: 'center' }); };
  const dn = $('#delNo'); if (dn) dn.onclick = () => { sync(); S.confirmDel = false; renderEditor(); };
  const dy = $('#delYes'); if (dy) dy.onclick = async () => {
    dy.disabled = true; dy.innerHTML = '<span class="spin"></span>';
    try { await call('deleteProduct', { id: p.id }); S.products = S.products.filter(x => x.id !== p.id); S.editing = null; toast('تم حذف المنتج'); renderProducts(); }
    catch (err) { toast(err.message); dy.disabled = false; dy.textContent = 'نعم، احذفيه'; }
  };
  form.onsubmit = async e => {
    e.preventDefault(); sync();
    const err = validate(p);
    if (err) { S.err = err; $('#perr').textContent = err; $('#perr').scrollIntoView({ block: 'center' }); return; }
    S.err = '';
    const btn = $('#saveP'); btn.disabled = true; btn.innerHTML = '<span class="spin"></span>';
    const out = {
      id: p.id || '', brand: p.brand, name: p.name, price: Number(p.price), old: p.old ? Number(p.old) : '', dur: p.dur,
      powers: p.powers.length ? p.powers : ['0.00'], desc: p.desc.trim(), active: !!p.active,
      colors: p.colors.map(c => ({ name: c.name, stock: Math.floor(Number(c.stock) || 0), img: c.img || '', hex: c.hex || '', active: c.active !== false })),
    };
    try {
      const r = await call('saveProduct', { product: out });
      out.id = r.id || out.id;
      const i = S.products.findIndex(x => x.id === out.id);
      if (i >= 0) S.products[i] = out; else S.products.push(out);
      cacheSet('products', S.products);
      S.editing = null; toast(isNew ? 'تمت إضافة المنتج ✓' : 'تم حفظ التعديلات ✓'); renderProducts(); window.scrollTo(0, 0);
    } catch (er) { S.err = er.message; $('#perr').textContent = er.message; btn.disabled = false; btn.textContent = isNew ? 'إضافة المنتج' : 'حفظ التعديلات'; }
  };
}
function validate(p) {
  if (!p.brand) return 'اكتبي اسم الماركة';
  if (!p.name) return 'اكتبي اسم المنتج';
  if (!(Number(p.price) > 0)) return 'اكتبي سعراً صحيحاً';
  if (p.old && Number(p.old) <= Number(p.price)) return 'السعر قبل الخصم يجب أن يكون أكبر من السعر الحالي (أو اتركيه فارغاً)';
  if (!p.colors.length) return 'أضيفي لوناً واحداً على الأقل';
  if (p.colors.some(c => !c.name)) return 'اكتبي اسم كل لون';
  const names = p.colors.map(c => c.name);
  if (new Set(names).size !== names.length) return 'يوجد لون مكرر';
  if (p.colors.some(c => c.stock === '' || Number(c.stock) < 0)) return 'اكتبي الكمية لكل لون (0 إذا نفد)';
  return '';
}

// ------------------------------------------------------------------ الإعدادات
async function loadSettings() {
  if (!S.settings) loading();
  try { S.settings = (await call('settings')).settings; cacheSet('settings', S.settings); if (S.tab === 'settings') renderSettings(); }
  catch (e) { if (token) failed(e.message, loadSettings); }
}
function renderSettings() {
  const s = S.settings;
  const groups = [
    ['المتجر', ['المتجر مفتوح للطلبات', 'إيميل عند كل طلب جديد', 'حساب إنستغرام', 'رقم واتساب المتجر']],
    ['أرقام الدفع (تظهر للزبونة عند الدفع — اتركي الرقم فارغاً لإخفاء الطريقة)', ['رقم محفظة جوال باي', 'اسم صاحب محفظة جوال باي', 'رقم محفظة بال باي', 'اسم صاحب محفظة بال باي', 'رقم حساب بنك فلسطين', 'اسم صاحب حساب بنك فلسطين']],
    ['رسوم التوصيل (₪)', Object.keys(s).filter(k => k.startsWith('رسوم توصيل'))],
  ];
  const used = new Set(groups.flatMap(g => g[1]));
  const rest = Object.keys(s).filter(k => !used.has(k));
  if (rest.length) groups.push(['أخرى', rest]);
  const hint = { 'المتجر مفتوح للطلبات': 'لو أطفأتيه، الزبائن يشوفوا المنتجات لكن ما يقدروا يطلبوا (مثلاً وقت الإجازة)', 'إيميل عند كل طلب جديد': 'يوصلك إيميل على حساب Google لما ينزل طلب', 'رقم واتساب المتجر': 'مثال: 0599123456 — يظهر زر واتساب في المتجر' };
  view().innerHTML = `
  <form id="sform" novalidate style="display:grid;gap:16px">
    ${groups.map(([title, keys]) => `
    <section style="background:var(--surface);border:1px solid var(--line);border-radius:20px;padding:16px;display:grid;gap:12px">
      <h2 style="margin:0;font-size:17px">${esc(title)}</h2>
      ${keys.filter(k => k in s).map(k => TOGGLES.includes(k) ? `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px">
          <div><b>${esc(k)}</b>${hint[k] ? `<div class="muted" style="font-size:13px">${esc(hint[k])}</div>` : ''}</div>
          <button class="switch" type="button" role="switch" data-key="${esc(k)}" aria-checked="${s[k] === 'نعم'}" aria-label="${esc(k)}"></button>
        </div>` : `
        <div class="field"><label>${esc(k)}</label><input data-key="${esc(k)}" value="${esc(s[k])}" ${/رقم|رسوم/.test(k) ? 'inputmode="numeric" dir="ltr" style="text-align:end"' : ''}>${hint[k] ? `<small class="muted">${esc(hint[k])}</small>` : ''}</div>`).join('')}
    </section>`).join('')}
    <button class="btn block" type="submit" id="saveS">حفظ الإعدادات</button>
  </form>
  <form id="pwform" novalidate style="margin-top:16px;background:var(--surface);border:1px solid var(--line);border-radius:20px;padding:16px;display:grid;gap:12px">
    <h2 style="margin:0;font-size:17px">تغيير كلمة سر اللوحة</h2>
    <div class="field"><label for="np1">كلمة السر الجديدة (6 أحرف أو أكثر)</label><input id="np1" type="password" autocomplete="new-password"></div>
    <div class="field"><label for="np2">أعيدي كتابتها</label><input id="np2" type="password" autocomplete="new-password"><div class="err" id="pwe"></div></div>
    <button class="btn ghost block" type="submit">تغيير كلمة السر</button>
    <small class="muted">بعد التغيير، أي جهاز تاني كان داخل على اللوحة بيطلع تلقائياً.</small>
  </form>`;
  view().querySelectorAll('.switch[data-key]').forEach(b => { b.onclick = () => b.setAttribute('aria-checked', b.getAttribute('aria-checked') !== 'true'); });
  $('#sform').onsubmit = async e => {
    e.preventDefault();
    const out = {};
    view().querySelectorAll('#sform [data-key]').forEach(el => { out[el.dataset.key] = el.classList.contains('switch') ? (el.getAttribute('aria-checked') === 'true' ? 'نعم' : 'لا') : el.value.trim(); });
    const bad = Object.keys(out).find(k => k.startsWith('رسوم') && !(Number(out[k]) >= 0 && out[k] !== ''));
    if (bad) { toast(`اكتبي رقماً في «${bad}»`); return; }
    const b = $('#saveS'); b.disabled = true; b.innerHTML = '<span class="spin"></span>';
    try { S.settings = (await call('saveSettings', { settings: out })).settings; toast('تم حفظ الإعدادات ✓'); }
    catch (er) { toast(er.message); }
    b.disabled = false; b.textContent = 'حفظ الإعدادات';
  };
  $('#pwform').onsubmit = async e => {
    e.preventDefault();
    const a = $('#np1').value, c = $('#np2').value;
    if (a.length < 6) { $('#pwe').textContent = 'كلمة السر قصيرة — 6 أحرف أو أكثر'; return; }
    if (a !== c) { $('#pwe').textContent = 'الكلمتان غير متطابقتين'; return; }
    $('#pwe').textContent = '';
    try {
      await call('saveSettings', { settings: { 'كلمة سر لوحة التحكم': a } });
      if (!DEMO) { const r = await call('login', { password: a }); token = r.token; store.set('yaqot_admin_token', token); }
      $('#np1').value = $('#np2').value = '';
      toast('تم تغيير كلمة السر ✓ احفظيها بمكان آمن');
    } catch (er) { $('#pwe').textContent = er.message; }
  };
}

// ------------------------------------------------------------------ الشرح
function renderHelp() {
  view().innerHTML = `
  <div class="help" style="background:var(--surface);border:1px solid var(--line);border-radius:20px;padding:18px;display:grid;gap:12px;line-height:1.8">
    <h2 style="margin:0;font-size:20px">كيف تستخدمي اللوحة كل يوم</h2>
    <h3>1) لما يوصل طلب جديد</h3>
    <ol>
      <li>افتحي تبويب <b>الطلبات</b>. الطلبات الجديدة لها خط أصفر على الجنب، والرقم الأحمر على التبويب يعني عدد الطلبات اللي تستنى مراجعتك.</li>
      <li>اضغطي <b>🧾 عرض الإشعار</b> وتأكدي من المبلغ ومن إنه التحويل وصل فعلاً لمحفظتك أو حسابك.</li>
      <li>إذا تمام: اضغطي <b>تأكيد الدفع ✓</b>. إذا في مشكلة: كلّمي الزبونة بزر <b>واتساب</b>، وإذا ما انحلّت غيّري الحالة لـ <b>ملغي</b> — الكمية بترجع للمخزون لحالها.</li>
    </ol>
    <h3>2) لما تبعتي الطلب</h3>
    <p>اضغطي <b>خرج للتوصيل</b>، ولما يوصل للزبونة اضغطي <b>تم التسليم ✓</b>. الطلب المسلَّم يصير رمادي في ملف الطلبات.</p>
    <h3>3) الطلبات القديمة</h3>
    <p>من الأزرار فوق القائمة اختاري: <b>تم التسليم</b>، <b>ملغي</b>، <b>الأرشيف</b> أو <b>الكل</b>. وتقدري تبحثي بالاسم أو رقم الجوال أو رقم الطلب. مرة بالأسبوع افتحي «تم التسليم» واضغطي <b>نقل للأرشيف</b> عشان يضل الملف مرتب.</p>
    <h3>4) المنتجات</h3>
    <ul>
      <li><b>إضافة منتج</b>: اكتبي الماركة والاسم والسعر، اختاري المدة والقياسات، وأضيفي كل لون مع كميته وصورته.</li>
      <li><b>نفد لون؟</b> عدّلي المنتج وخلّي كميته 0 — بيظهر للزبائن «نفد» ومش هيقدروا يطلبوه.</li>
      <li><b>بدك توقفي منتج مؤقتاً؟</b> اطفي الزر جنبه بدل الحذف.</li>
      <li>الكمية بتنقص لحالها مع كل طلب، وبترجع لحالها لو ألغيتي الطلب.</li>
    </ul>
    <h3>5) الإعدادات</h3>
    <p>من هنا تغيّري أرقام الدفع، رسوم التوصيل لكل منطقة، وتسكّري المتجر مؤقتاً. وغيّري كلمة السر الافتراضية أول مرة.</p>
    <h3>6) ملفات الإكسل</h3>
    <p>كل اللي بتعمليه هنا بينحفظ تلقائياً في ملفين على Google Drive تبعك: <b>«ياقوت - الطلبات»</b> و <b>«ياقوت - المنتجات»</b> (داخل مجلد «متجر ياقوت»). تقدري تفتحيهم أي وقت أو تنزليهم Excel من: ملف ← تنزيل ← Microsoft Excel.</p>
    <h3>نصائح مهمة</h3>
    <ul>
      <li>ضيفي رابط اللوحة للشاشة الرئيسية بالموبايل عشان يصير زي التطبيق.</li>
      <li>لا تعطي كلمة السر لحدا، ولا تحطي رابط اللوحة على إنستغرام.</li>
      <li>رابط اللوحة هو رابط المتجر + <span dir="ltr">/admin.html</span></li>
    </ul>
  </div>`;
}

// ------------------------------------------------------------------ تشغيل
if (DEMO) $('#demoBar').hidden = false;
if (token) start(); else renderLogin();
})();
