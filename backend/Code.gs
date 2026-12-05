/**
 * ياقوت ستور — نظام المتجر على Google Sheets (بدون قاعدة بيانات)
 * ------------------------------------------------------------------
 * ملفان:
 *   1) "ياقوت - الطلبات"  : هذا الملف (السكربت مربوط به). كل طلب = سطر.
 *   2) "ياقوت - المنتجات" : ينشئه setup() تلقائياً. فيه ورقة المنتجات وورقة الإعدادات.
 * وصور إشعارات التحويل تُحفظ في مجلد "ياقوت - إشعارات الدفع" على Google Drive،
 * ورابط كل صورة يظهر في سطر الطلب.
 *
 * طريقة التشغيل مشروحة في ملف "دليل التشغيل" المرفق.
 */

// ===================================================================== ثوابت

const ORDERS_SHEET = 'الطلبات';
const ARCHIVE_SHEET = 'الأرشيف';
const PRODUCTS_SHEET = 'المنتجات';
const SETTINGS_SHEET = 'الإعدادات';

const STATUS = {
  NEW: 'بانتظار المراجعة',
  CONFIRMED: 'تم تأكيد الدفع',
  SHIPPING: 'قيد التوصيل',
  DELIVERED: 'تم التسليم',
  CANCELLED: 'ملغي',
};
const STATUS_LIST = [STATUS.NEW, STATUS.CONFIRMED, STATUS.SHIPPING, STATUS.DELIVERED, STATUS.CANCELLED];

// أعمدة ورقة الطلبات (بالترتيب)
const ORDER_HEADERS = [
  'رقم الطلب', 'التاريخ', 'الحالة', 'الاسم', 'الجوال', 'المحافظة', 'المنطقة',
  'العنوان بالتفصيل', 'المنتجات', 'عدد القطع', 'المجموع', 'التوصيل', 'الإجمالي',
  'طريقة الدفع', 'رقم العملية', 'إشعار التحويل', 'ملاحظات الزبونة',
  'بيانات (لا تعدّلي)', 'المخزون أُرجع',
];
const OC = {}; ORDER_HEADERS.forEach((h, i) => { OC[h] = i + 1; }); // رقم العمود (يبدأ من 1)
const COL_STATUS = 3, COL_ITEMS_JSON = 18, COL_RESTOCKED = 19;

// أعمدة ورقة المنتجات — كل لون في سطر
const PRODUCT_HEADERS = [
  'كود المنتج', 'الماركة', 'اسم المنتج', 'اللون', 'الكمية المتوفرة', 'السعر',
  'السعر قبل الخصم', 'المدة', 'القوة المتوفرة', 'رابط الصورة', 'ظاهر في المتجر',
  'الوصف', 'كود اللون (اختياري)',
];
const P = { code: 0, brand: 1, name: 2, color: 3, stock: 4, price: 5, old: 6, dur: 7, powers: 8, img: 9, active: 10, desc: 11, hex: 12 };

const DURATIONS = { 'يومي': 'daily', 'شهري': 'monthly', '3 شهور': 'quarterly', 'ثلاث شهور': 'quarterly', 'سنوي': 'yearly' };

// مناطق التوصيل. خانيونس: ثلاث مناطق فقط. رفح غير مشمولة.
const GOVS = [
  { key: 'north', name: 'شمال غزة', fee: 'رسوم توصيل شمال غزة', areas: ['جباليا', 'جباليا البلد', 'بيت لاهيا', 'بيت حانون', 'الشيخ زايد'], other: true },
  { key: 'gaza', name: 'غزة', fee: 'رسوم توصيل غزة', areas: ['الرمال', 'تل الهوى', 'الشيخ رضوان', 'النصر', 'الشجاعية', 'الزيتون', 'التفاح', 'الدرج', 'الصبرة', 'الشاطئ'], other: true },
  { key: 'middle', name: 'الوسطى (دير البلح)', fee: 'رسوم توصيل الوسطى', areas: ['دير البلح', 'النصيرات', 'البريج', 'المغازي', 'الزوايدة'], other: true },
  { key: 'khanyounis', name: 'خانيونس', fee: 'رسوم توصيل خانيونس', areas: ['المواصي', 'البلد', 'الضهرة'], other: false },
];

const DEFAULT_SETTINGS = [
  ['المتجر مفتوح للطلبات', 'نعم', 'اكتبي "لا" لإيقاف استقبال الطلبات مؤقتاً'],
  ['رقم محفظة جوال باي', '0567602284', ''],
  ['اسم صاحب محفظة جوال باي', '', 'اختياري — يظهر للزبونة بجانب الرقم'],
  ['رقم محفظة بال باي', '0567602284', 'اتركيه فارغاً لإخفاء خيار بال باي'],
  ['اسم صاحب محفظة بال باي', '', 'اختياري'],
  ['رقم حساب بنك فلسطين', '0595030092', 'اتركيه فارغاً لإخفاء خيار البنك'],
  ['اسم صاحب حساب بنك فلسطين', 'روان أبو سمره', ''],
  ['رسوم توصيل شمال غزة', 15, '₪'],
  ['رسوم توصيل غزة', 10, '₪'],
  ['رسوم توصيل الوسطى', 15, '₪'],
  ['رسوم توصيل خانيونس', 20, '₪ (المواصي، البلد، الضهرة فقط)'],
  ['حساب إنستغرام', 'yaqot_store9', ''],
  ['رقم واتساب المتجر', '', 'اختياري، مثال: 970599123456'],
  ['إيميل عند كل طلب جديد', 'لا', 'يصل إشعار على إيميل حساب Google'],
  ['كلمة سر لوحة التحكم', 'yaqot2026', 'غيّريها من لوحة التحكم ← الإعدادات'],
];

const METHOD_NAMES = { jawwal: 'جوال باي', palpay: 'بال باي', bank: 'بنك فلسطين' };

const MAX_RECEIPT_BYTES = 8 * 1024 * 1024;

// ===================================================================== أدوات

function props_() { return PropertiesService.getScriptProperties(); }
function ordersBook_() {
  const id = props_().getProperty('ORDERS_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}
function productsBook_() {
  const id = props_().getProperty('PRODUCTS_ID');
  if (!id) throw new Error('شغّلي setup أولاً');
  return SpreadsheetApp.openById(id);
}
function str_(v, max) { return String(v == null ? '' : v).trim().slice(0, max || 300); }
function num_(v) { const n = Number(String(v).replace(/[^\d.\-]/g, '')); return isFinite(n) ? n : 0; }
function yes_(v) { return ['نعم', 'yes', 'y', 'true', '1', 'ظاهر'].indexOf(String(v).trim().toLowerCase()) >= 0 || v === true; }
function normPhone_(raw) {
  let p = String(raw || '').replace(/[\s\-]/g, '').replace(/^(\+|00)97[02]/, '0');
  return /^05[69]\d{7}$/.test(p) ? p : null;
}
function power_(v) {
  const s = String(v).trim();
  if (s === '') return null;
  const n = Number(s);
  return isFinite(n) ? n.toFixed(2) : s;
}
function powers_(v) {
  if (v === '' || v == null) return ['0.00'];
  const list = String(v).split(/[,،\s]+/).map(power_).filter(Boolean);
  return list.length ? list : ['0.00'];
}
/** يحوّل رابط مشاركة Google Drive إلى رابط صورة يعرضه المتصفح. */
function imageUrl_(v) {
  const s = str_(v, 500);
  if (!s) return '';
  const m = s.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([\w-]{20,})/);
  return m ? 'https://drive.google.com/thumbnail?id=' + m[1] + '&sz=w1000' : s;
}
function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
class UserError extends Error {}

// ===================================================================== الإعدادات والمنتجات

function readSettings_() {
  const sh = productsBook_().getSheetByName(SETTINGS_SHEET);
  const map = {};
  DEFAULT_SETTINGS.forEach(r => { map[r[0]] = r[1]; });
  if (sh) sh.getDataRange().getValues().slice(1).forEach(r => { if (r[0] !== '') map[str_(r[0])] = r[1]; });
  const fees = {};
  GOVS.forEach(g => { fees[g.key] = num_(map[g.fee]); });
  return {
    open: yes_(map['المتجر مفتوح للطلبات']),
    jawwal: { number: str_(map['رقم محفظة جوال باي']), name: str_(map['اسم صاحب محفظة جوال باي']) },
    bank: { number: str_(map['رقم حساب بنك فلسطين']), name: str_(map['اسم صاحب حساب بنك فلسطين']) },
    palpay: { number: str_(map['رقم محفظة بال باي']), name: str_(map['اسم صاحب محفظة بال باي']) },
    fees: fees,
    instagram: str_(map['حساب إنستغرام']).replace(/^@/, ''),
    whatsapp: str_(map['رقم واتساب المتجر']).replace(/\D/g, ''),
    notify: yes_(map['إيميل عند كل طلب جديد']),
  };
}

/** يقرأ المنتجات ويجمع ألوان كل منتج تحت كوده. */
function readProducts_() {
  const sh = productsBook_().getSheetByName(PRODUCTS_SHEET);
  const rows = sh.getDataRange().getValues().slice(1);
  const byCode = {};
  const order = [];
  rows.forEach((r, i) => {
    const code = str_(r[P.code], 40);
    const color = str_(r[P.color], 40);
    if (!code || !color) return;
    let p = byCode[code.toLowerCase()];
    if (!p) {
      p = byCode[code.toLowerCase()] = {
        id: code, brand: str_(r[P.brand], 60), name: str_(r[P.name], 80),
        price: num_(r[P.price]), old: num_(r[P.old]) || null,
        dur: DURATIONS[str_(r[P.dur])] || 'monthly', powers: powers_(r[P.powers]),
        desc: str_(r[P.desc], 600), active: yes_(r[P.active]), colors: [],
      };
      order.push(p);
    }
    p.colors.push({
      name: color, stock: Math.max(0, Math.floor(num_(r[P.stock]))),
      img: imageUrl_(r[P.img]), hex: str_(r[P.hex], 9), row: i + 2,
      active: r[P.active] === '' ? true : yes_(r[P.active]),
    });
  });
  // منتج ظاهر إذا كان أول سطر له "نعم"؛ لون مخفي إذا كتبتِ "لا" في سطره
  return order.filter(p => p.active && p.price > 0).map(p => {
    p.colors = p.colors.filter(c => c.active);
    return p;
  }).filter(p => p.colors.length);
}

function publicProducts_(list) {
  return list.map(p => ({
    id: p.id, brand: p.brand, name: p.name, price: p.price, old: p.old, dur: p.dur,
    powers: p.powers, desc: p.desc,
    colors: p.colors.map(c => ({ name: c.name, stock: c.stock, img: c.img, hex: c.hex })),
  }));
}

// ===================================================================== واجهة الموقع

/** GET: المنتجات والإعدادات للموقع. */
function doGet(e) {
  try {
    const cache = CacheService.getScriptCache();
    const hit = cache.get('catalog');
    if (hit) return ContentService.createTextOutput(hit).setMimeType(ContentService.MimeType.JSON);
    const s = readSettings_();
    const body = JSON.stringify({
      ok: true,
      products: publicProducts_(readProducts_()),
      settings: { open: s.open, jawwal: s.jawwal, bank: s.bank, palpay: s.palpay, fees: s.fees, instagram: s.instagram, whatsapp: s.whatsapp },
    });
    cache.put('catalog', body, 30);
    return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return json_({ ok: false, error: 'تعذر تحميل المنتجات' });
  }
}

/** POST: طلب جديد مع صورة إشعار التحويل. */
function doPost(e) {
  let data;
  try { data = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'طلب غير صالح' }); }
  if (data.website) return json_({ ok: true, number: 'YQ-0000' }); // حقل مخفي ضد الرسائل الآلية
  if (data.action) {
    const lockA = LockService.getScriptLock();
    try {
      lockA.waitLock(20000);
      return json_(Object.assign({ ok: true }, admin_(data)));
    } catch (err) {
      return json_({ ok: false, error: err instanceof UserError ? err.message : 'حدث خطأ: ' + err.message, auth: err.auth || false });
    } finally {
      try { lockA.releaseLock(); } catch (e2) {}
    }
  }
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const result = createOrder_(data);
    return json_(Object.assign({ ok: true }, result));
  } catch (err) {
    return json_({ ok: false, error: err instanceof UserError ? err.message : 'حدث خطأ، حاولي مرة أخرى' });
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}

function createOrder_(d) {
  const settings = readSettings_();
  if (!settings.open) throw new UserError('المتجر لا يستقبل طلبات حالياً');

  // --- البيانات الشخصية والعنوان
  const name = str_(d.name, 80);
  if (name.length < 3) throw new UserError('أدخلي الاسم الكامل');
  const phone = normPhone_(d.phone);
  if (!phone) throw new UserError('رقم الجوال غير صحيح');
  const gov = GOVS.filter(g => g.key === d.gov)[0];
  if (!gov) throw new UserError('التوصيل متاح لشمال غزة وغزة والوسطى وخانيونس فقط');
  const area = str_(d.area, 60);
  if (gov.areas.indexOf(area) < 0 && !(gov.other && area === 'أخرى')) {
    throw new UserError(gov.other ? 'اختاري المنطقة' : 'التوصيل في خانيونس متاح فقط لـ: ' + gov.areas.join('، '));
  }
  const details = str_(d.details, 300);
  if (details.length < 5) throw new UserError('اكتبي العنوان بالتفصيل');
  const notes = str_(d.notes, 300);

  // --- الدفع والإشعار
  const method = METHOD_NAMES[d.method] ? d.method : null;
  if (!method) throw new UserError('اختاري طريقة الدفع');
  if (!settings[method].number) throw new UserError('الدفع عبر ' + METHOD_NAMES[method] + ' غير متاح حالياً');
  const reference = str_(d.reference, 40).replace(/\s/g, '');
  const receipt = d.receipt || {};
  if (!receipt.data || !/^image\/(jpeg|png|webp|heic|heif)$/.test(receipt.type || '')) {
    throw new UserError('ارفعي صورة إشعار التحويل لإتمام الحجز');
  }
  const bytes = Utilities.base64Decode(receipt.data);
  if (bytes.length > MAX_RECEIPT_BYTES) throw new UserError('صورة الإشعار كبيرة جداً');

  // --- المنتجات: السعر والمخزون من الملف، لا من المتصفح
  if (!Array.isArray(d.items) || !d.items.length || d.items.length > 20) throw new UserError('السلة فارغة');
  const products = readProducts_();
  const byId = {};
  products.forEach(p => { byId[p.id.toLowerCase()] = p; });
  const wanted = {};
  const lines = d.items.map(it => {
    const p = byId[str_(it.id, 40).toLowerCase()];
    if (!p) throw new UserError('أحد المنتجات لم يعد متوفراً، حدّثي الصفحة');
    const c = p.colors.filter(x => x.name === str_(it.color, 40))[0];
    if (!c) throw new UserError('اللون ' + str_(it.color, 40) + ' غير متوفر');
    const power = power_(it.power || '0.00');
    if (p.powers.indexOf(power) < 0) throw new UserError('القوة المختارة غير متوفرة لـ ' + p.name);
    const qty = Math.floor(Number(it.qty));
    if (!(qty >= 1 && qty <= 20)) throw new UserError('كمية غير صحيحة');
    const key = p.id + '|' + c.name;
    wanted[key] = (wanted[key] || 0) + qty;
    if (wanted[key] > c.stock) {
      throw new UserError('المتوفر من ' + p.name + ' (' + c.name + ') هو ' + c.stock + ' فقط');
    }
    return { id: p.id, brand: p.brand, name: p.name, color: c.name, power: power, qty: qty, price: p.price, row: c.row };
  });

  // --- رقم العملية لا يتكرر
  const orders = ordersBook_().getSheetByName(ORDERS_SHEET);
  if (reference) {
    const lastRow = orders.getLastRow();
    if (lastRow > 1) {
      const refs = orders.getRange(2, OC['رقم العملية'], lastRow - 1, 1).getValues();
      if (refs.some(r => String(r[0]).replace(/\s/g, '') === reference)) {
        throw new UserError('رقم العملية مستخدم في طلب سابق');
      }
    }
  }

  const subtotal = lines.reduce((s, l) => s + l.price * l.qty, 0);
  const fee = settings.fees[gov.key] || 0;
  const total = subtotal + fee;
  const number = nextOrderNumber_();

  // --- حفظ صورة الإشعار
  const ext = receipt.type === 'image/png' ? 'png' : 'jpg';
  const blob = Utilities.newBlob(bytes, receipt.type, number + ' - ' + name + '.' + ext);
  const file = receiptsFolder_().createFile(blob);
  file.setDescription('إشعار تحويل للطلب ' + number + ' — ' + total + ' ₪');

  // --- حجز الكمية من ملف المنتجات
  const psheet = productsBook_().getSheetByName(PRODUCTS_SHEET);
  lines.forEach(l => {
    const cell = psheet.getRange(l.row, P.stock + 1);
    cell.setValue(Math.max(0, num_(cell.getValue()) - l.qty));
  });
  CacheService.getScriptCache().remove('catalog');

  // --- سطر الطلب
  const itemsText = lines.map(l => l.brand + ' ' + l.name + ' — ' + l.color +
    (l.power !== '0.00' ? ' — قوة ' + l.power : '') + ' × ' + l.qty).join('\n');
  const row = [
    number, new Date(), STATUS.NEW, name, phone, gov.name, area, details, itemsText,
    lines.reduce((s, l) => s + l.qty, 0), subtotal, fee, total,
    METHOD_NAMES[method], reference,
    '=HYPERLINK("' + file.getUrl() + '","عرض الإشعار")', notes,
    JSON.stringify(lines.map(l => ({ id: l.id, color: l.color, qty: l.qty }))), '',
  ];
  const r = orders.getLastRow() + 1;
  orders.getRange(r, 1, 1, row.length).setValues([row]);

  if (settings.notify) notifyOwner_(number, name, phone, itemsText, total, method, file.getUrl());
  return { number: number, total: total };
}

function nextOrderNumber_() {
  const p = props_();
  const n = Number(p.getProperty('NEXT_ORDER') || 1001);
  p.setProperty('NEXT_ORDER', String(n + 1));
  return 'YQ-' + n;
}

function receiptsFolder_() {
  const id = props_().getProperty('RECEIPTS_ID');
  return DriveApp.getFolderById(id);
}

function notifyOwner_(number, name, phone, itemsText, total, method, url) {
  try {
    MailApp.sendEmail({
      to: Session.getEffectiveUser().getEmail(),
      subject: 'طلب جديد ' + number + ' — ' + total + ' ₪',
      body: 'طلب جديد في ياقوت ستور\n\nالاسم: ' + name + '\nالجوال: ' + phone +
        '\nالمنتجات:\n' + itemsText + '\nالإجمالي: ' + total + ' ₪\nالدفع: ' +
        METHOD_NAMES[method] + '\nالإشعار: ' + url +
        '\n\nراجعي الإشعار وغيّري الحالة في ملف الطلبات.',
    });
  } catch (err) { /* الإيميل اختياري */ }
}

// ===================================================================== عند تعديل ملف الطلبات

/** يعمل تلقائياً عند تغيير الحالة داخل الملف: الإلغاء يُرجع الكمية للمخزون. */
function onOrdersEdit(e) {
  const range = e.range;
  const sheet = range.getSheet();
  if (sheet.getName() !== ORDERS_SHEET) return;
  if (range.getColumn() > COL_STATUS || range.getColumn() + range.getNumColumns() - 1 < COL_STATUS) return;
  const first = Math.max(2, range.getRow());
  const last = range.getRow() + range.getNumRows() - 1;
  if (last < first) return;
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    for (let r = first; r <= last; r++) applyStatus_(sheet, r);
    CacheService.getScriptCache().remove('catalog');
  } finally {
    lock.releaseLock();
  }
}

/** يطابق المخزون مع حالة السطر: ملغي = الكمية راجعة، غير ذلك = محجوزة. */
function applyStatus_(sheet, r) {
  const status = String(sheet.getRange(r, COL_STATUS).getValue()).trim();
  const restocked = String(sheet.getRange(r, COL_RESTOCKED).getValue()).trim() === 'نعم';
  if (status === STATUS.CANCELLED && !restocked) {
    adjustStock_(sheet.getRange(r, COL_ITEMS_JSON).getValue(), +1);
    sheet.getRange(r, COL_RESTOCKED).setValue('نعم');
  } else if (status !== STATUS.CANCELLED && restocked) {
    adjustStock_(sheet.getRange(r, COL_ITEMS_JSON).getValue(), -1);
    sheet.getRange(r, COL_RESTOCKED).setValue('');
  }
}

function adjustStock_(itemsJson, sign) {
  let items;
  try { items = JSON.parse(itemsJson); } catch (err) { return; }
  const sh = productsBook_().getSheetByName(PRODUCTS_SHEET);
  const values = sh.getDataRange().getValues();
  items.forEach(it => {
    for (let i = 1; i < values.length; i++) {
      if (str_(values[i][P.code]).toLowerCase() === String(it.id).toLowerCase() && str_(values[i][P.color]) === it.color) {
        const now = num_(values[i][P.stock]);
        const next = Math.max(0, now + sign * it.qty);
        values[i][P.stock] = next;
        sh.getRange(i + 1, P.stock + 1).setValue(next);
        break;
      }
    }
  });
}

/** من قائمة "ياقوت": ينقل الطلبات المسلّمة إلى ورقة الأرشيف. */
function archiveDelivered() {
  const book = ordersBook_();
  const sheet = book.getSheetByName(ORDERS_SHEET);
  const archive = book.getSheetByName(ARCHIVE_SHEET) || createOrdersSheet_(book, ARCHIVE_SHEET, false);
  const last = sheet.getLastRow();
  if (last < 2) return 0;
  const width = ORDER_HEADERS.length;
  const values = sheet.getRange(2, 1, last - 1, width).getValues();
  const formulas = sheet.getRange(2, 1, last - 1, width).getFormulas();
  let moved = 0;
  for (let i = values.length - 1; i >= 0; i--) {
    if (String(values[i][COL_STATUS - 1]).trim() === STATUS.DELIVERED) {
      const row = values[i].map((v, c) => formulas[i][c] || v);
      archive.getRange(archive.getLastRow() + 1, 1, 1, width).setValues([row]);
      sheet.deleteRow(i + 2);
      moved++;
    }
  }
  try { SpreadsheetApp.getActive().toast('نُقل ' + moved + ' طلب إلى الأرشيف', 'ياقوت'); } catch (e) {}
  return moved;
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('ياقوت')
    .addItem('نقل الطلبات المسلّمة إلى الأرشيف', 'archiveDelivered')
    .addItem('فتح ملف المنتجات', 'showProductsLink')
    .addToUi();
}

function showProductsLink() {
  const url = productsBook_().getUrl();
  SpreadsheetApp.getUi().alert('ملف المنتجات:\n' + url);
}

// ===================================================================== التجهيز (مرة واحدة)

/** شغّليها مرة واحدة من محرر Apps Script. */
function setup() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  const p = props_();
  p.setProperty('ORDERS_ID', book.getId());

  // ملف الطلبات
  if (!book.getSheetByName(ORDERS_SHEET)) {
    const first = book.getSheets()[0];
    createOrdersSheet_(book, ORDERS_SHEET, true);
    if (first && first.getName() !== ORDERS_SHEET && first.getLastRow() === 0) book.deleteSheet(first);
  }
  book.rename('ياقوت - الطلبات');

  // مجلد واحد يضم الملفين وصور الإشعارات
  let parent;
  if (!p.getProperty('FOLDER_ID')) {
    parent = DriveApp.createFolder('متجر ياقوت');
    p.setProperty('FOLDER_ID', parent.getId());
    DriveApp.getFileById(book.getId()).moveTo(parent);
  } else {
    parent = DriveApp.getFolderById(p.getProperty('FOLDER_ID'));
  }
  if (!p.getProperty('RECEIPTS_ID')) {
    p.setProperty('RECEIPTS_ID', parent.createFolder('ياقوت - إشعارات الدفع').getId());
  }

  // ملف المنتجات
  if (!p.getProperty('PRODUCTS_ID')) {
    const prod = SpreadsheetApp.create('ياقوت - المنتجات');
    p.setProperty('PRODUCTS_ID', prod.getId());
    DriveApp.getFileById(prod.getId()).moveTo(parent);
    buildProductsBook_(prod);
  }

  // تشغيل تلقائي عند تعديل الطلبات
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'onOrdersEdit')
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('onOrdersEdit').forSpreadsheet(book).onEdit().create();

  Logger.log('تم التجهيز.\nملف المنتجات: ' + productsBook_().getUrl() + '\nمجلد المتجر: ' + parent.getUrl());
  return { products: productsBook_().getUrl(), folder: parent.getUrl() };
}

function createOrdersSheet_(book, name, withRules) {
  const sh = book.insertSheet(name);
  sh.setRightToLeft(true);
  sh.getRange(1, 1, 1, ORDER_HEADERS.length).setValues([ORDER_HEADERS])
    .setFontWeight('bold').setBackground('#5B2A6B').setFontColor('#FFFFFF').setWrap(true);
  sh.setFrozenRows(1);
  sh.setFrozenColumns(1);
  // نصوص تحفظ الصفر في بداية الأرقام
  sh.getRange('E2:E').setNumberFormat('@');
  sh.getRange('O2:O').setNumberFormat('@');
  sh.getRange('B2:B').setNumberFormat('yyyy-mm-dd hh:mm');
  sh.getRange('K2:M').setNumberFormat('#,##0.## "₪"');
  sh.getRange('I2:I').setWrap(true);
  [110, 130, 140, 140, 110, 120, 110, 200, 260, 70, 80, 70, 90, 100, 120, 110, 160, 60, 60]
    .forEach((w, i) => sh.setColumnWidth(i + 1, w));
  sh.hideColumns(COL_ITEMS_JSON, 2);

  if (withRules) {
    const statusRange = sh.getRange('C2:C');
    statusRange.setDataValidation(SpreadsheetApp.newDataValidation()
      .requireValueInList(STATUS_LIST, true).setAllowInvalid(false).build());
    const all = sh.getRange('A2:Q');
    const rule = (status, bg, fg, strike) => {
      let b = SpreadsheetApp.newConditionalFormatRule()
        .whenFormulaSatisfied('=$C2="' + status + '"').setBackground(bg).setRanges([all]);
      if (fg) b = b.setFontColor(fg);
      if (strike) b = b.setStrikethrough(true);
      return b.build();
    };
    sh.setConditionalFormatRules([
      rule(STATUS.DELIVERED, '#E3E1E4', '#8A8590', false), // رمادي عند التسليم
      rule(STATUS.CANCELLED, '#F6E3E3', '#A05555', true),
      rule(STATUS.NEW, '#FFF6D6', null, false),
      rule(STATUS.CONFIRMED, '#E6F4EA', null, false),
      rule(STATUS.SHIPPING, '#E8EEFA', null, false),
    ]);
  }
  return sh;
}

function buildProductsBook_(prod) {
  const sh = prod.getSheets()[0];
  sh.setName(PRODUCTS_SHEET);
  sh.setRightToLeft(true);
  sh.getRange(1, 1, 1, PRODUCT_HEADERS.length).setValues([PRODUCT_HEADERS])
    .setFontWeight('bold').setBackground('#5B2A6B').setFontColor('#FFFFFF').setWrap(true);
  sh.setFrozenRows(1);
  sh.getRange('I2:I').setNumberFormat('@'); // القوة: نص، حتى تبقى -1.00 كما هي
  sh.getRange('E2:G').setNumberFormat('0.##');
  // أمثلة مخفية (ظاهر = لا) — عدّليها أو احذفيها
  const examples = [
    ['B1', 'Bella', 'Elite Collection', 'عسلي', 8, 95, 120, '3 شهور', '0.00', '', 'لا', 'عدسات بلمسة طبيعية تدوم 3 شهور', ''],
    ['B1', 'Bella', 'Elite Collection', 'رمادي', 4, '', '', '', '', '', '', '', ''],
    ['L1', 'Lensme', 'Glow Series', 'أزرق', 6, 70, '', 'شهري', '0.00, -0.50, -1.00, -2.00', '', 'لا', '', ''],
  ];
  sh.getRange(2, 1, examples.length, PRODUCT_HEADERS.length).setValues(examples);
  sh.getRange('H2:H').setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInList(['يومي', 'شهري', '3 شهور', 'سنوي'], true).setAllowInvalid(true).build());
  sh.getRange('K2:K').setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInList(['نعم', 'لا'], true).setAllowInvalid(true).build());
  [90, 110, 160, 90, 110, 70, 110, 80, 170, 220, 100, 240, 110].forEach((w, i) => sh.setColumnWidth(i + 1, w));
  sh.getRange(1, 1).setNote('كل لون في سطر. الألوان لنفس المنتج تأخذ نفس الكود.\n' +
    'السعر والمدة والقوة والوصف تُقرأ من أول سطر للمنتج.');
  sh.getRange(1, 10).setNote('ارفعي الصورة على Google Drive، شاركيها "أي شخص لديه الرابط"، والصقي الرابط هنا.');

  const st = prod.insertSheet(SETTINGS_SHEET);
  st.setRightToLeft(true);
  st.getRange(1, 1, 1, 3).setValues([['الإعداد', 'القيمة', 'ملاحظة']])
    .setFontWeight('bold').setBackground('#5B2A6B').setFontColor('#FFFFFF');
  st.getRange('B2:B').setNumberFormat('@');
  st.getRange(2, 1, DEFAULT_SETTINGS.length, 3).setValues(DEFAULT_SETTINGS.map(r => [r[0], String(r[1]), r[2]]));
  st.setColumnWidth(1, 220); st.setColumnWidth(2, 180); st.setColumnWidth(3, 300);
}


// ===================================================================== لوحة التحكم

const TOKEN_DAYS = 30;

function authError_(msg) { const e = new UserError(msg); e.auth = true; return e; }

function settingsSheet_() { return productsBook_().getSheetByName(SETTINGS_SHEET); }
function readSetting_(key) {
  const sh = settingsSheet_();
  const rows = sh ? sh.getDataRange().getValues() : [];
  for (let i = 1; i < rows.length; i++) if (str_(rows[i][0]) === key) return rows[i][1];
  const d = DEFAULT_SETTINGS.filter(r => r[0] === key)[0];
  return d ? d[1] : '';
}
function writeSetting_(key, value) {
  const sh = settingsSheet_();
  const rows = sh.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (str_(rows[i][0]) === key) { sh.getRange(i + 1, 2).setValue(String(value)); return; }
  }
  const d = DEFAULT_SETTINGS.filter(r => r[0] === key)[0];
  sh.getRange(sh.getLastRow() + 1, 1, 1, 3).setValues([[key, String(value), d ? d[2] : '']]);
}

function admin_(d) {
  if (d.action === 'login') return login_(d.password);
  checkToken_(d.token);
  switch (d.action) {
    case 'orders': return { orders: listOrders_() };
    case 'receipt': return receipt_(d.number);
    case 'setStatus': return setOrderStatus_(d.number, d.status);
    case 'archive': return { moved: archiveDelivered() };
    case 'products': return { products: listAllProducts_() };
    case 'saveProduct': return saveProduct_(d.product);
    case 'deleteProduct': return deleteProduct_(d.id);
    case 'uploadImage': return uploadImage_(d.image);
    case 'settings': return { settings: adminSettings_() };
    case 'saveSettings': return saveSettings_(d.settings);
    case 'logout': return logout_(d.token);
    default: throw new UserError('عملية غير معروفة');
  }
}

function login_(password) {
  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get('login_fails') || 0);
  if (fails >= 8) throw authError_('محاولات كثيرة خاطئة. انتظري 15 دقيقة ثم حاولي مرة أخرى');
  if (String(password || '') !== String(readSetting_('كلمة سر لوحة التحكم'))) {
    cache.put('login_fails', String(fails + 1), 900);
    throw authError_('كلمة السر غير صحيحة');
  }
  cache.remove('login_fails');
  const token = Utilities.getUuid();
  const tokens = tokens_();
  tokens[token] = Date.now() + TOKEN_DAYS * 86400000;
  saveTokens_(tokens);
  return { token: token };
}
function tokens_() {
  let t = {};
  try { t = JSON.parse(props_().getProperty('TOKENS') || '{}'); } catch (e) {}
  const now = Date.now();
  Object.keys(t).forEach(k => { if (t[k] < now) delete t[k]; });
  return t;
}
function saveTokens_(t) {
  const keys = Object.keys(t).sort((a, b) => t[b] - t[a]).slice(0, 15);
  const out = {}; keys.forEach(k => { out[k] = t[k]; });
  props_().setProperty('TOKENS', JSON.stringify(out));
}
function checkToken_(token) {
  if (!token || !tokens_()[token]) throw authError_('انتهت الجلسة، سجّلي الدخول من جديد');
}
function logout_(token) { const t = tokens_(); delete t[token]; saveTokens_(t); return {}; }

// ---- الطلبات
function fileIdFrom_(v) {
  const m = String(v || '').match(/\/d\/([\w-]{10,})|[?&]id=([\w-]{10,})/);
  return m ? (m[1] || m[2]) : '';
}
function listOrders_() {
  const book = ordersBook_();
  const out = [];
  [ORDERS_SHEET, ARCHIVE_SHEET].forEach(name => {
    const sh = book.getSheetByName(name);
    if (!sh || sh.getLastRow() < 2) return;
    const n = sh.getLastRow() - 1;
    const vals = sh.getRange(2, 1, n, ORDER_HEADERS.length).getValues();
    const forms = sh.getRange(2, 1, n, ORDER_HEADERS.length).getFormulas();
    vals.forEach((r, i) => {
      if (!r[0]) return;
      out.push({
        number: String(r[0]), date: r[1] instanceof Date ? r[1].toISOString() : String(r[1]),
        status: String(r[2]), name: String(r[3]), phone: String(r[4]), gov: String(r[5]), area: String(r[6]),
        details: String(r[7]), items: String(r[8]), count: Number(r[9]) || 0, subtotal: Number(r[10]) || 0,
        fee: Number(r[11]) || 0, total: Number(r[12]) || 0, method: String(r[13]), reference: String(r[14]),
        receipt: fileIdFrom_(forms[i][15] || r[15]), notes: String(r[16]), archived: name === ARCHIVE_SHEET,
      });
    });
  });
  out.sort((a, b) => (b.date > a.date ? 1 : b.date < a.date ? -1 : 0));
  return out;
}
function findOrder_(number) {
  const book = ordersBook_();
  const names = [ORDERS_SHEET, ARCHIVE_SHEET];
  for (let k = 0; k < names.length; k++) {
    const sh = book.getSheetByName(names[k]);
    if (!sh || sh.getLastRow() < 2) continue;
    const nums = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
    for (let i = 0; i < nums.length; i++) if (String(nums[i][0]) === String(number)) return { sheet: sh, row: i + 2 };
  }
  throw new UserError('الطلب غير موجود');
}
function receipt_(number) {
  const f = findOrder_(number);
  const cell = f.sheet.getRange(f.row, OC['إشعار التحويل']);
  const id = fileIdFrom_(cell.getFormula ? cell.getFormula() || cell.getValue() : cell.getValue());
  if (!id) throw new UserError('لا يوجد إشعار لهذا الطلب');
  const blob = DriveApp.getFileById(id).getBlob();
  return { type: blob.getContentType(), data: Utilities.base64Encode(blob.getBytes()) };
}
function setOrderStatus_(number, status) {
  if (STATUS_LIST.indexOf(status) < 0) throw new UserError('حالة غير معروفة');
  const f = findOrder_(number);
  f.sheet.getRange(f.row, COL_STATUS).setValue(status);
  applyStatus_(f.sheet, f.row);
  CacheService.getScriptCache().remove('catalog');
  return { status: status };
}

// ---- المنتجات
function listAllProducts_() {
  const sh = productsBook_().getSheetByName(PRODUCTS_SHEET);
  const rows = sh.getDataRange().getValues().slice(1);
  const byCode = {}; const order = [];
  rows.forEach(r => {
    const code = str_(r[P.code], 40); const color = str_(r[P.color], 40);
    if (!code || !color) return;
    let p = byCode[code.toLowerCase()];
    if (!p) {
      p = byCode[code.toLowerCase()] = {
        id: code, brand: str_(r[P.brand], 60), name: str_(r[P.name], 80), price: num_(r[P.price]),
        old: num_(r[P.old]) || null, dur: DURATIONS[str_(r[P.dur])] || 'monthly', powers: powers_(r[P.powers]),
        desc: str_(r[P.desc], 600), active: yes_(r[P.active]), colors: [],
      };
      order.push(p);
    }
    p.colors.push({ name: color, stock: Math.max(0, Math.floor(num_(r[P.stock]))), img: imageUrl_(r[P.img]),
      hex: str_(r[P.hex], 9), active: r[P.active] === '' ? true : yes_(r[P.active]) });
  });
  return order;
}
const DUR_AR = { daily: 'يومي', monthly: 'شهري', quarterly: '3 شهور', yearly: 'سنوي' };
function saveProduct_(p) {
  if (!p) throw new UserError('بيانات ناقصة');
  const brand = str_(p.brand, 60), name = str_(p.name, 80), price = num_(p.price);
  if (!brand || !name) throw new UserError('اكتبي الماركة واسم المنتج');
  if (!(price > 0)) throw new UserError('اكتبي سعراً صحيحاً');
  const colors = (p.colors || []).filter(c => str_(c.name, 40));
  if (!colors.length) throw new UserError('أضيفي لوناً واحداً على الأقل');
  const names = colors.map(c => str_(c.name, 40));
  if (new Set(names).size !== names.length) throw new UserError('اسم اللون مكرر');
  const sh = productsBook_().getSheetByName(PRODUCTS_SHEET);
  const all = sh.getDataRange().getValues();
  let code = str_(p.id, 40);
  if (!code) {
    const used = {}; all.slice(1).forEach(r => { used[str_(r[P.code]).toLowerCase()] = 1; });
    const prefix = (brand.replace(/[^A-Za-z]/g, '').charAt(0) || 'P').toUpperCase();
    let n = 1; while (used[(prefix + n).toLowerCase()]) n++;
    code = prefix + n;
  }
  const powers = (p.powers && p.powers.length ? p.powers : ['0.00']).map(power_).join(', ');
  const rows = colors.map((c, i) => [
    code, brand, name, str_(c.name, 40), Math.max(0, Math.floor(num_(c.stock))),
    i ? '' : price, i ? '' : (num_(p.old) || ''), i ? '' : (DUR_AR[p.dur] || 'شهري'), i ? '' : powers,
    str_(c.img, 500), i ? (c.active === false ? 'لا' : '') : (p.active === false ? 'لا' : 'نعم'),
    i ? '' : str_(p.desc, 600), str_(c.hex, 9),
  ]);
  if (rows.length && p.active !== false && colors[0].active === false) rows[0][P.active] = 'نعم';
  // احذفي أسطر المنتج القديمة وضعي الجديدة في نفس المكان
  let at = 0;
  for (let i = all.length - 1; i >= 1; i--) {
    if (str_(all[i][P.code]).toLowerCase() === code.toLowerCase()) { sh.deleteRow(i + 1); at = i + 1; }
  }
  if (at) {
    sh.insertRowsBefore(at, rows.length);
    sh.getRange(at, 1, rows.length, PRODUCT_HEADERS.length).setValues(rows);
  } else {
    sh.getRange(sh.getLastRow() + 1, 1, rows.length, PRODUCT_HEADERS.length).setValues(rows);
  }
  CacheService.getScriptCache().remove('catalog');
  return { id: code };
}
function deleteProduct_(id) {
  const code = str_(id, 40).toLowerCase();
  if (!code) throw new UserError('منتج غير معروف');
  const sh = productsBook_().getSheetByName(PRODUCTS_SHEET);
  const all = sh.getDataRange().getValues();
  let n = 0;
  for (let i = all.length - 1; i >= 1; i--) if (str_(all[i][P.code]).toLowerCase() === code) { sh.deleteRow(i + 1); n++; }
  CacheService.getScriptCache().remove('catalog');
  return { deleted: n };
}
function uploadImage_(img) {
  if (!img || !img.data || !/^image\//.test(img.type || '')) throw new UserError('صورة غير صالحة');
  const bytes = Utilities.base64Decode(img.data);
  if (bytes.length > MAX_RECEIPT_BYTES) throw new UserError('الصورة كبيرة جداً');
  const p = props_();
  let folderId = p.getProperty('IMAGES_ID');
  if (!folderId) {
    folderId = DriveApp.getFolderById(p.getProperty('FOLDER_ID')).createFolder('ياقوت - صور المنتجات').getId();
    p.setProperty('IMAGES_ID', folderId);
  }
  const file = DriveApp.getFolderById(folderId).createFile(
    Utilities.newBlob(bytes, img.type, str_(img.name, 80) || 'صورة.jpg'));
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return { url: 'https://drive.google.com/thumbnail?id=' + file.getId() + '&sz=w1000' };
}

// ---- الإعدادات
const EDITABLE = DEFAULT_SETTINGS.map(r => r[0]).filter(k => k !== 'كلمة سر لوحة التحكم');
function adminSettings_() {
  const out = {};
  EDITABLE.forEach(k => { out[k] = String(readSetting_(k)); });
  return out;
}
function saveSettings_(s) {
  if (!s) throw new UserError('بيانات ناقصة');
  Object.keys(s).forEach(k => {
    if (k === 'كلمة سر لوحة التحكم') {
      const pw = String(s[k]);
      if (pw.length < 6) throw new UserError('كلمة السر يجب أن تكون 6 أحرف أو أكثر');
      writeSetting_(k, pw);
      props_().setProperty('TOKENS', '{}'); // تسجيل خروج كل الأجهزة الأخرى
    } else if (EDITABLE.indexOf(k) >= 0) {
      writeSetting_(k, str_(s[k], 200));
    }
  });
  CacheService.getScriptCache().remove('catalog');
  return { settings: adminSettings_() };
}
