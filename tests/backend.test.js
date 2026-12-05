/**
 * يشغّل Code.gs الحقيقي على نسخة وهمية من Google Sheets / Drive داخل Node،
 * ويجرّب كل خطوات المتجر. التشغيل:  node tests/backend.test.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert/strict');

// ------------------------------------------------------------ أداة سلسلة وهمية
const chain = () => new Proxy(function () {}, {
  get: (t, k) => (k === 'build' ? () => ({}) : () => chain()),
  apply: () => chain(),
});

// ------------------------------------------------------------ أوراق وهمية
let idSeq = 0;
class Range {
  constructor(sheet, r, c, nr, nc) { Object.assign(this, { sheet, r, c, nr, nc }); }
  getValues() {
    const out = [];
    for (let i = 0; i < this.nr; i++) {
      const row = [];
      for (let j = 0; j < this.nc; j++) row.push(this.sheet.get(this.r + i, this.c + j));
      out.push(row);
    }
    return out;
  }
  getFormula() { const v = this.getValue(); return typeof v === 'string' && v.startsWith('=') ? v : ''; }
  getFormulas() { return this.getValues().map(r => r.map(v => (typeof v === 'string' && v.startsWith('=') ? v : ''))); }
  setValues(v) { v.forEach((row, i) => row.forEach((x, j) => this.sheet.set(this.r + i, this.c + j, x))); return rangeProxy(this); }
  getValue() { return this.sheet.get(this.r, this.c); }
  setValue(x) { this.sheet.set(this.r, this.c, x); return rangeProxy(this); }
  getRow() { return this.r; }
  getColumn() { return this.c; }
  getNumRows() { return this.nr; }
  getNumColumns() { return this.nc; }
  getSheet() { return this.sheet; }
}
const rangeProxy = (rng) => new Proxy(rng, { get: (t, k) => (k in t ? (typeof t[k] === 'function' ? t[k].bind(t) : t[k]) : () => rangeProxy(t)) });

class Sheet {
  constructor(name) { this.name = name; this.rows = []; }
  get(r, c) { const row = this.rows[r - 1]; const v = row ? row[c - 1] : undefined; return v === undefined ? '' : v; }
  set(r, c, v) { while (this.rows.length < r) this.rows.push([]); this.rows[r - 1][c - 1] = v; }
  getName() { return this.name; }
  setName(n) { this.name = n; return this; }
  getLastRow() { for (let i = this.rows.length; i > 0; i--) if ((this.rows[i - 1] || []).some(v => v !== '' && v !== undefined)) return i; return 0; }
  getLastColumn() { return Math.max(0, ...this.rows.map(r => r.length)); }
  getRange(a, b, c, d) {
    if (typeof a === 'string') return rangeProxy(new Range(this, 1, 1, 0, 0)); // تنسيق فقط
    return rangeProxy(new Range(this, a, b, c || 1, d || 1));
  }
  getDataRange() { return this.getRange(1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn())); }
  deleteRow(r) { this.rows.splice(r - 1, 1); }
  insertRowsBefore(r, n) { this.rows.splice(r - 1, 0, ...Array.from({ length: n }, () => [])); }
}
const sheetProxy = (s) => new Proxy(s, { get: (t, k) => (k in t ? (typeof t[k] === 'function' ? t[k].bind(t) : t[k]) : () => chain()) });

class Book {
  constructor(name) { this.id = 'book' + (++idSeq); this.name = name; this.sheets = [sheetProxy(new Sheet('Sheet1'))]; }
  getId() { return this.id; }
  getUrl() { return 'https://docs.google.com/spreadsheets/d/' + this.id; }
  rename(n) { this.name = n; }
  getSheets() { return this.sheets; }
  getSheetByName(n) { return this.sheets.find(s => s.getName() === n) || null; }
  insertSheet(n) { const s = sheetProxy(new Sheet(n)); this.sheets.push(s); return s; }
  deleteSheet(s) { this.sheets = this.sheets.filter(x => x !== s); }
  toast() {}
}

// ------------------------------------------------------------ بيئة Apps Script
function makeEnv() {
  const books = {};
  const ordersBook = new Book('Untitled'); books[ordersBook.id] = ordersBook;
  const files = []; const mails = []; const triggers = [];
  const props = {}; const cache = {};
  const folder = (name) => ({
    id: 'f' + (++idSeq), name, getId() { return this.id; }, getUrl() { return 'https://drive/' + this.id; },
    createFolder(n) { return folder(n); },
    createFile(blob) { const id = 'FILE' + String(files.length).padStart(8, '0'); const f = { id, blob, getId: () => id, getUrl: () => 'https://drive.google.com/file/d/' + id + '/view', setDescription() {}, setSharing() { f.shared = true; } }; files.push(f); return f; },
  });
  const folders = {};
  const env = {
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ordersBook, getActive: () => ordersBook,
      openById: (id) => books[id],
      create: (n) => { const b = new Book(n); books[b.id] = b; return b; },
      newDataValidation: chain, newConditionalFormatRule: chain, getUi: chain,
    },
    DriveApp: {
      createFolder: (n) => { const f = folder(n); folders[f.id] = f; return f; },
      getFolderById: (id) => folders[id] || (folders[id] = folder('x')),
      getFileById: (id) => { const f = files.find(x => x.id === id); return { moveTo() {}, getBlob: () => ({ getContentType: () => f.blob.type, getBytes: () => f.blob.bytes }) }; },
      Access: { ANYONE_WITH_LINK: 'link' }, Permission: { VIEW: 'view' },
    },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = v; } }) },
    CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ScriptApp: { getProjectTriggers: () => triggers, deleteTrigger() {}, newTrigger: (fn) => { triggers.push(fn); return chain(); } },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ text: s, setMimeType() { return this; } }) },
    Utilities: {
      base64Decode: (s) => [...Buffer.from(s, 'base64')],
      newBlob: (bytes, type, name) => ({ bytes, type, name }),
      base64Encode: (b) => Buffer.from(b).toString('base64'),
      getUuid: () => 'tok-' + (++idSeq),
    },
    MailApp: { sendEmail: (m) => mails.push(m) },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'owner@example.com' }) },
    Logger: { log() {} },
    console,
  };
  vm.createContext(env);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'backend', 'Code.gs'), 'utf8'), env);
  env.__ = { ordersBook, books, files, mails, triggers, props, cache };
  return env;
}

// ------------------------------------------------------------ مساعدات
const IMG = Buffer.from('fake-jpeg-bytes').toString('base64');
function order(env, over = {}) {
  const body = Object.assign({
    name: 'سارة أحمد', phone: '059 123 4567', gov: 'gaza', area: 'الرمال', details: 'قرب دوار السرايا',
    method: 'jawwal', reference: '', receipt: { type: 'image/jpeg', data: IMG },
    items: [{ id: 'B1', color: 'عسلي', power: '0.00', qty: 1 }],
  }, over);
  const out = env.doPost({ postData: { contents: JSON.stringify(body) } });
  return JSON.parse(out.text);
}
function catalog(env) { return JSON.parse(env.doGet({}).text); }
function productsSheet(env) { return env.SpreadsheetApp.openById(env.__.props.PRODUCTS_ID).getSheetByName('المنتجات'); }
function ordersSheet(env) { return env.__.ordersBook.getSheetByName('الطلبات'); }
function stockOf(env, code, color) {
  const v = productsSheet(env).getDataRange().getValues();
  return v.find(r => r[0] === code && r[3] === color)[4];
}
function setStatus(env, row, status) {
  const sh = ordersSheet(env);
  sh.getRange(row, 3).setValue(status);
  env.onOrdersEdit({ range: sh.getRange(row, 3) });
}
/** متجر جاهز: setup + إظهار المنتجين التجريبيين + إضافة منتج بثلاث قوى */
function ready() {
  const env = makeEnv();
  env.setup();
  const ps = productsSheet(env);
  ps.getRange(2, 11).setValue('نعم');
  ps.getRange(4, 11).setValue('نعم');
  ps.getRange(5, 1, 1, 13).setValues([['D1', 'Desio', 'Sensual', 'بني', 2, 120, '', 'سنوي', -1, 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view?usp=sharing', 'نعم', '', '']]);
  return env;
}

// ------------------------------------------------------------ الاختبارات
const tests = [];
const test = (n, f) => tests.push([n, f]);

test('setup ينشئ ملف الطلبات وملف المنتجات والإعدادات ومجلد الإشعارات والتشغيل التلقائي', () => {
  const env = makeEnv();
  env.setup();
  const ob = env.__.ordersBook;
  assert.equal(ob.name, 'ياقوت - الطلبات');
  assert.deepEqual(ob.getSheets().map(s => s.getName()), ['الطلبات']);
  assert.equal(ordersSheet(env).get(1, 1), 'رقم الطلب');
  const pb = env.SpreadsheetApp.openById(env.__.props.PRODUCTS_ID);
  assert.deepEqual(pb.getSheets().map(s => s.getName()), ['المنتجات', 'الإعدادات']);
  assert.ok(env.__.props.RECEIPTS_ID);
  assert.deepEqual(env.__.triggers, ['onOrdersEdit']);
  const st = pb.getSheetByName('الإعدادات').getDataRange().getValues();
  assert.ok(st.some(r => r[0] === 'رقم محفظة جوال باي' && r[1] === '0567602284'));
  assert.ok(st.some(r => r[0] === 'رقم حساب بنك فلسطين' && r[1] === '0595030092'));
});

test('الأمثلة المخفية لا تظهر في المتجر قبل تفعيلها', () => {
  const env = makeEnv(); env.setup();
  assert.equal(catalog(env).products.length, 0);
});

test('المتجر يقرأ المنتجات ويجمع ألوان المنتج الواحد، ويحوّل رابط Drive إلى صورة', () => {
  const env = ready();
  const c = catalog(env);
  assert.equal(c.ok, true);
  const b1 = c.products.find(p => p.id === 'B1');
  assert.deepEqual(b1.colors.map(x => x.name), ['عسلي', 'رمادي']);
  assert.equal(b1.price, 95); assert.equal(b1.old, 120); assert.equal(b1.dur, 'quarterly');
  const d1 = c.products.find(p => p.id === 'D1');
  assert.deepEqual(d1.powers, ['-1.00']);
  assert.equal(d1.colors[0].img, 'https://drive.google.com/thumbnail?id=1AbCdEfGhIjKlMnOpQrStUvWxYz&sz=w1000');
  assert.deepEqual(c.settings.fees, { north: 15, gaza: 10, middle: 15, khanyounis: 20 });
  assert.equal(c.settings.bank.number, '0595030092');
});

test('طلب مع إشعار: سطر جديد بالأسعار من الملف، صورة في Drive، وحجز الكمية', () => {
  const env = ready();
  const r = order(env, { items: [{ id: 'B1', color: 'عسلي', power: '0.00', qty: 2, price: 1 }] });
  assert.equal(r.ok, true, r.error);
  assert.equal(r.number, 'YQ-1001');
  assert.equal(r.total, 2 * 95 + 10);
  const row = ordersSheet(env).getRange(2, 1, 1, 19).getValues()[0];
  assert.equal(row[2], 'بانتظار المراجعة');
  assert.equal(row[4], '0591234567');
  assert.equal(row[5], 'غزة');
  assert.match(row[8], /Bella Elite Collection — عسلي × 2/);
  assert.equal(row[12], 200);
  assert.equal(row[13], 'جوال باي');
  assert.match(row[15], /^=HYPERLINK\("https:\/\/drive.google.com\/file\/d\/FILE\d+\/view","عرض الإشعار"\)$/);
  assert.equal(env.__.files.length, 1);
  assert.equal(stockOf(env, 'B1', 'عسلي'), 6);
  assert.equal(env.__.mails.length, 0, 'الإيميل مطفأ افتراضياً');
});

test('الدفع عبر بال باي يُسجَّل في الطلب ويظهر رقمه في المتجر', () => {
  const env = ready();
  assert.equal(catalog(env).settings.palpay.number, '0567602284');
  const r = order(env, { method: 'palpay' });
  assert.equal(r.ok, true, r.error);
  const row = ordersSheet(env).getRange(2, 1, 1, 19).getValues()[0];
  assert.equal(row[13], 'بال باي');
  assert.match(order(env, { method: 'cash' }).error, /طريقة الدفع/);
});

test('بدون صورة إشعار لا يتم الحجز', () => {
  const env = ready();
  const r = order(env, { receipt: null });
  assert.equal(r.ok, false);
  assert.match(r.error, /إشعار التحويل/);
  assert.equal(ordersSheet(env).getLastRow(), 1);
  assert.equal(stockOf(env, 'B1', 'عسلي'), 8);
});

test('الدفع عبر بنك فلسطين يُسجَّل في الطلب', () => {
  const env = ready();
  const r = order(env, { method: 'bank', reference: 'BOP 5521907' });
  assert.equal(r.ok, true, r.error);
  const row = ordersSheet(env).getRange(2, 1, 1, 19).getValues()[0];
  assert.equal(row[13], 'بنك فلسطين');
  assert.equal(row[14], 'BOP5521907');
});

test('رقم العملية نفسه لا يُقبل في طلبين', () => {
  const env = ready();
  assert.equal(order(env, { reference: 'TX777777' }).ok, true);
  const r = order(env, { reference: 'TX777777' });
  assert.equal(r.ok, false); assert.match(r.error, /مستخدم/);
});

test('لا يمكن طلب أكثر من المتوفر، ولا قوة غير موجودة، ولا منتج مخفي', () => {
  const env = ready();
  assert.match(order(env, { items: [{ id: 'B1', color: 'رمادي', qty: 5 }] }).error, /المتوفر/);
  assert.match(order(env, { items: [{ id: 'D1', color: 'بني', power: '0.00', qty: 1 }] }).error, /القوة/);
  productsSheet(env).getRange(2, 11).setValue('لا');
  env.CacheService.getScriptCache().remove('catalog');
  assert.match(order(env).error, /لم يعد متوفراً/);
});

test('رفح غير متاحة، وخانيونس فقط المواصي والبلد والضهرة', () => {
  const env = ready();
  assert.equal(order(env, { gov: 'rafah', area: 'تل السلطان' }).ok, false);
  assert.equal(order(env, { gov: 'khanyounis', area: 'بني سهيلا' }).ok, false);
  assert.equal(order(env, { gov: 'khanyounis', area: 'أخرى' }).ok, false);
  const r = order(env, { gov: 'khanyounis', area: 'الضهرة' });
  assert.equal(r.ok, true); assert.equal(r.total, 95 + 20);
});

test('رقم جوال خطأ أو عنوان ناقص يُرفض', () => {
  const env = ready();
  assert.match(order(env, { phone: '12345' }).error, /الجوال/);
  assert.match(order(env, { details: 'غزة' }).error, /العنوان/);
});

test('إلغاء الطلب يُرجع الكمية للمخزون مرة واحدة، والتراجع عن الإلغاء يحجزها من جديد', () => {
  const env = ready();
  order(env, { items: [{ id: 'B1', color: 'عسلي', qty: 3 }] });
  assert.equal(stockOf(env, 'B1', 'عسلي'), 5);
  setStatus(env, 2, 'ملغي');
  assert.equal(stockOf(env, 'B1', 'عسلي'), 8);
  setStatus(env, 2, 'ملغي');
  assert.equal(stockOf(env, 'B1', 'عسلي'), 8, 'لا يُرجع مرتين');
  setStatus(env, 2, 'تم تأكيد الدفع');
  assert.equal(stockOf(env, 'B1', 'عسلي'), 5);
});

test('تغيير الحالة إلى "تم التسليم" لا يغيّر المخزون (والسطر يصبح رمادياً بالتنسيق)', () => {
  const env = ready();
  order(env);
  setStatus(env, 2, 'تم التسليم');
  assert.equal(stockOf(env, 'B1', 'عسلي'), 7);
});

test('أرشفة المسلّم: تُنقل الطلبات المسلّمة فقط مع رابط الإشعار', () => {
  const env = ready();
  order(env); order(env); order(env);
  setStatus(env, 2, 'تم التسليم');
  setStatus(env, 4, 'تم التسليم');
  assert.equal(env.archiveDelivered(), 2);
  const main = ordersSheet(env);
  assert.equal(main.getLastRow(), 2);
  assert.equal(main.get(2, 1), 'YQ-1002');
  const arch = env.__.ordersBook.getSheetByName('الأرشيف');
  assert.deepEqual([arch.get(2, 1), arch.get(3, 1)].sort(), ['YQ-1001', 'YQ-1003']);
  assert.match(arch.get(2, 16), /^=HYPERLINK/);
});

test('إيقاف المتجر من الإعدادات يمنع الطلبات', () => {
  const env = ready();
  const st = env.SpreadsheetApp.openById(env.__.props.PRODUCTS_ID).getSheetByName('الإعدادات');
  const rows = st.getDataRange().getValues();
  const i = rows.findIndex(r => r[0] === 'المتجر مفتوح للطلبات');
  st.getRange(i + 1, 2).setValue('لا');
  assert.match(order(env).error, /لا يستقبل/);
});

test('إخفاء خيار البنك عند ترك رقمه فارغاً', () => {
  const env = ready();
  const st = env.SpreadsheetApp.openById(env.__.props.PRODUCTS_ID).getSheetByName('الإعدادات');
  const rows = st.getDataRange().getValues();
  st.getRange(rows.findIndex(r => r[0] === 'رقم حساب بنك فلسطين') + 1, 2).setValue('');
  assert.equal(catalog(env).settings.bank.number, '');
  assert.match(order(env, { method: 'bank' }).error, /غير متاح/);
});


// ------------------------------------------------------------ لوحة التحكم
function api(env, action, extra = {}) {
  return JSON.parse(env.doPost({ postData: { contents: JSON.stringify(Object.assign({ action }, extra)) } }).text);
}
function loggedIn(env) { const r = api(env, 'login', { password: 'yaqot2026' }); assert.equal(r.ok, true, r.error); return r.token; }

test('لوحة التحكم: كلمة سر خاطئة تُرفض، والصحيحة تعطي جلسة', () => {
  const env = ready();
  const bad = api(env, 'login', { password: 'xxx' });
  assert.equal(bad.ok, false); assert.equal(bad.auth, true);
  assert.equal(api(env, 'orders', { token: 'fake' }).auth, true);
  const t = loggedIn(env);
  assert.equal(api(env, 'orders', { token: t }).ok, true);
});

test('لوحة التحكم: 8 محاولات خاطئة تقفل الدخول مؤقتاً', () => {
  const env = ready();
  for (let i = 0; i < 8; i++) api(env, 'login', { password: 'no' });
  assert.match(api(env, 'login', { password: 'yaqot2026' }).error, /انتظري/);
});

test('لوحة التحكم: الطلبات الجديدة والمؤرشفة تظهر مع رابط الإشعار', () => {
  const env = ready(); const t = loggedIn(env);
  order(env); order(env, { name: 'منى خالد' });
  setStatus(env, 2, 'تم التسليم'); env.archiveDelivered();
  const list = api(env, 'orders', { token: t }).orders;
  assert.equal(list.length, 2);
  const arch = list.find(o => o.archived);
  assert.equal(arch.number, 'YQ-1001');
  assert.match(list[0].receipt, /^FILE/);
  const rc = api(env, 'receipt', { token: t, number: 'YQ-1002' });
  assert.equal(rc.type, 'image/jpeg');
  assert.equal(Buffer.from(rc.data, 'base64').toString(), 'fake-jpeg-bytes');
});

test('لوحة التحكم: تغيير الحالة إلى ملغي يرجع المخزون، وللمؤرشف يعمل أيضاً', () => {
  const env = ready(); const t = loggedIn(env);
  order(env, { items: [{ id: 'B1', color: 'عسلي', qty: 2 }] });
  assert.equal(stockOf(env, 'B1', 'عسلي'), 6);
  assert.equal(api(env, 'setStatus', { token: t, number: 'YQ-1001', status: 'ملغي' }).ok, true);
  assert.equal(stockOf(env, 'B1', 'عسلي'), 8);
  assert.equal(api(env, 'setStatus', { token: t, number: 'YQ-1001', status: 'شيء' }).ok, false);
  api(env, 'setStatus', { token: t, number: 'YQ-1001', status: 'تم التسليم' });
  assert.equal(stockOf(env, 'B1', 'عسلي'), 6);
  assert.equal(api(env, 'archive', { token: t }).moved, 1);
  assert.equal(api(env, 'setStatus', { token: t, number: 'YQ-1001', status: 'قيد التوصيل' }).ok, true);
});

test('لوحة التحكم: إضافة منتج جديد بلونين وصورة، ويظهر في المتجر', () => {
  const env = ready(); const t = loggedIn(env);
  const up = api(env, 'uploadImage', { token: t, image: { type: 'image/jpeg', data: IMG, name: 'x.jpg' } });
  assert.match(up.url, /^https:\/\/drive.google.com\/thumbnail\?id=FILE/);
  const r = api(env, 'saveProduct', { token: t, product: {
    brand: 'Hidrocor', name: 'Rio', price: 85, old: '', dur: 'yearly', powers: ['0.00', '-2.00'], desc: 'جديد', active: true,
    colors: [{ name: 'عسلي', stock: 5, img: up.url }, { name: 'أخضر', stock: 3 }] } });
  assert.equal(r.ok, true, r.error); assert.equal(r.id, 'H1');
  const p = catalog(env).products.find(x => x.id === 'H1');
  assert.equal(p.price, 85); assert.equal(p.dur, 'yearly'); assert.deepEqual(p.powers, ['0.00', '-2.00']);
  assert.deepEqual(p.colors.map(c => [c.name, c.stock]), [['عسلي', 5], ['أخضر', 3]]);
  assert.equal(p.colors[0].img, up.url);
  assert.equal(order(env, { items: [{ id: 'H1', color: 'أخضر', power: '-2.00', qty: 1 }] }).ok, true);
});

test('لوحة التحكم: تعديل منتج يبقيه بنفس مكانه، والإخفاء والحذف يعملان', () => {
  const env = ready(); const t = loggedIn(env);
  const all = api(env, 'products', { token: t }).products;
  assert.deepEqual(all.map(p => p.id), ['B1', 'L1', 'D1']);
  const b1 = all[0]; b1.price = 99; b1.colors.push({ name: 'بني', stock: 2 });
  api(env, 'saveProduct', { token: t, product: b1 });
  const after = api(env, 'products', { token: t }).products;
  assert.deepEqual(after.map(p => p.id), ['B1', 'L1', 'D1']);
  assert.equal(after[0].price, 99); assert.equal(after[0].colors.length, 3);
  after[1].active = false; api(env, 'saveProduct', { token: t, product: after[1] });
  assert.ok(!catalog(env).products.some(p => p.id === 'L1'));
  assert.equal(api(env, 'deleteProduct', { token: t, id: 'D1' }).deleted, 1);
  assert.deepEqual(api(env, 'products', { token: t }).products.map(p => p.id), ['B1', 'L1']);
  assert.match(api(env, 'saveProduct', { token: t, product: { brand: 'X', name: 'Y', price: 0, colors: [{ name: 'a' }] } }).error, /سعر/);
});

test('لوحة التحكم: تعديل الإعدادات وكلمة السر', () => {
  const env = ready(); const t = loggedIn(env);
  const s = api(env, 'settings', { token: t }).settings;
  assert.equal(s['رقم محفظة جوال باي'], '0567602284');
  assert.ok(!('كلمة سر لوحة التحكم' in s));
  api(env, 'saveSettings', { token: t, settings: { 'رسوم توصيل غزة': '12', 'المتجر مفتوح للطلبات': 'لا' } });
  const c = catalog(env);
  assert.equal(c.settings.fees.gaza, 12); assert.equal(c.settings.open, false);
  assert.match(api(env, 'saveSettings', { token: t, settings: { 'كلمة سر لوحة التحكم': '123' } }).error, /6/);
  api(env, 'saveSettings', { token: t, settings: { 'كلمة سر لوحة التحكم': 'newpass99' } });
  assert.equal(api(env, 'orders', { token: t }).auth, true, 'الجلسات القديمة تنتهي');
  assert.equal(api(env, 'login', { password: 'newpass99' }).ok, true);
});

let failed = 0;
for (const [name, fn] of tests) {
  try { fn(); console.log('  ✓ ' + name); } catch (e) { failed++; console.log('  ✗ ' + name + '\n    ' + e.message); }
}
console.log(`\n${tests.length - failed}/${tests.length} نجحت`);
process.exit(failed ? 1 : 0);
