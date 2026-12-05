"""Browser test of the owner control panel: demo mode + simulated Apps Script admin API."""
import json, os, sys, threading, http.server, functools, base64
from playwright.sync_api import sync_playwright
from PIL import Image

SITE = sys.argv[1]
OUT = sys.argv[2]
os.makedirs(OUT, exist_ok=True)
class H(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path.split('?')[0] == '/config.js':  # الاختبار يتحكم بالرابط بنفسه
            body = b"window.YAQOT_API_URL = '';"
            self.send_response(200); self.send_header('Content-Type', 'text/javascript'); self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body); return
        return super().do_GET()
handler = functools.partial(H, directory=SITE)
handler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8766), handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()
photo = os.path.join(OUT, 'lens.jpg'); Image.new('RGB', (800, 800), (160, 112, 60)).save(photo)

fails = []
def check(cond, msg):
    print(('  ✓ ' if cond else '  ✗ ') + msg)
    if not cond: fails.append(msg)

API = 'https://script.google.com/macros/s/FAKE/exec'
DB = {
  'orders': [
    {"number": "YQ-1002", "date": "2026-12-01T09:00:00Z", "status": "بانتظار المراجعة", "name": "سارة", "phone": "0599123456", "gov": "غزة", "area": "الرمال", "details": "شارع", "items": "Bella — عسلي — 0.00 × 1", "count": 1, "subtotal": 95, "fee": 10, "total": 105, "method": "جوال باي", "reference": "123", "receipt": "FILE1", "notes": "", "archived": False},
    {"number": "YQ-1001", "date": "2026-11-28T09:00:00Z", "status": "تم التسليم", "name": "مريم", "phone": "0567000111", "gov": "الوسطى", "area": "دير البلح", "details": "x", "items": "L — أزرق × 1", "count": 1, "subtotal": 70, "fee": 15, "total": 85, "method": "بنك فلسطين", "reference": "", "receipt": "FILE2", "notes": "", "archived": False},
  ],
  'products': [{"id": "B1", "brand": "Bella", "name": "Elite", "price": 95, "old": None, "dur": "monthly", "powers": ["0.00"], "desc": "", "active": True, "colors": [{"name": "عسلي", "stock": 3, "img": "", "hex": "", "active": True}]}],
  'settings': {"المتجر مفتوح للطلبات": "نعم", "رقم محفظة جوال باي": "0567602284", "رسوم توصيل غزة": "10"},
}
calls = []
TINY = base64.b64encode(open(photo, 'rb').read()).decode()

def api(route):
    req = route.request
    d = json.loads(req.post_data or '{}')
    calls.append(d)
    a = d.get('action')
    if a != 'login' and d.get('token') != 'T1':
        return route.fulfill(status=200, content_type='application/json', body=json.dumps({"ok": False, "error": "انتهت الجلسة", "auth": True}))
    r = {"ok": True}
    if a == 'login':
        r = {"ok": True, "token": "T1"} if d.get('password') == 'yaqot2026' else {"ok": False, "error": "كلمة السر غير صحيحة", "auth": True}
    elif a == 'orders': r['orders'] = DB['orders']
    elif a == 'receipt': r.update(type='image/jpeg', data=TINY)
    elif a == 'setStatus':
        for o in DB['orders']:
            if o['number'] == d['number']: o['status'] = d['status']
    elif a == 'archive':
        n = 0
        for o in DB['orders']:
            if o['status'] == 'تم التسليم' and not o['archived']: o['archived'] = True; n += 1
        r['moved'] = n
    elif a == 'products': r['products'] = DB['products']
    elif a == 'saveProduct':
        p = d['product']
        if not p.get('id'): p['id'] = 'H1'; DB['products'].append(p)
        else: DB['products'] = [p if x['id'] == p['id'] else x for x in DB['products']]
        r['id'] = p['id']
    elif a == 'deleteProduct': DB['products'] = [x for x in DB['products'] if x['id'] != d['id']]; r['deleted'] = 1
    elif a == 'uploadImage': r['url'] = 'https://drive.google.com/thumbnail?id=IMG1'
    elif a == 'settings': r['settings'] = DB['settings']
    elif a == 'saveSettings':
        s = dict(d['settings'])
        if 'كلمة سر لوحة التحكم' in s and len(s['كلمة سر لوحة التحكم']) < 6:
            r = {"ok": False, "error": "قصيرة"}
        else:
            s.pop('كلمة سر لوحة التحكم', None); DB['settings'].update(s); r['settings'] = DB['settings']
    route.fulfill(status=200, content_type='application/json', body=json.dumps(r, ensure_ascii=False))

with sync_playwright() as p:
    b = p.chromium.launch()
    # ---------------- demo
    pg = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
    pg.goto('http://127.0.0.1:8766/admin.html'); pg.wait_for_selector('#pw')
    pg.screenshot(path=f'{OUT}/a1-login.png')
    pg.fill('#pw', '1234'); pg.click('#loginBtn'); pg.wait_for_selector('.ocard')
    check(pg.locator('.ocard').count() == 2, 'demo: 2 new orders shown by default')
    check(pg.inner_text('#newCnt') == '2', 'demo: badge shows 2 new')
    pg.screenshot(path=f'{OUT}/a2-orders.png', full_page=True)
    pg.click('.ocard >> nth=0 >> [data-act=receipt]'); pg.wait_for_selector('#rImg img')
    check(pg.is_visible('#rImg img'), 'demo: receipt modal shows image')
    pg.screenshot(path=f'{OUT}/a3-receipt.png')
    pg.click('#mClose')
    pg.click('.ocard >> nth=0 >> [data-act=next]'); pg.wait_for_timeout(400)
    check(pg.inner_text('#newCnt') == '1', 'demo: confirm payment lowers badge')
    pg.click('[data-f="الكل"] >> nth=0'); pg.wait_for_timeout(100)
    check(pg.locator('.ocard').count() == 7, 'demo: all filter shows 7')
    pg.fill('#q', 'مريم'); pg.wait_for_timeout(100)
    check(pg.locator('.ocard').count() == 1, 'demo: search by name')
    pg.fill('#q', '')
    # cancel goes through in-page confirm
    pg.click('[data-f="بانتظار المراجعة"] >> nth=1'); pg.wait_for_selector('.ocard')
    pg.select_option('.ocard >> nth=0 >> select', 'ملغي'); pg.wait_for_selector('#yes')
    check(pg.is_visible('#modal'), 'demo: cancel asks for confirmation')
    pg.click('#yes'); pg.wait_for_timeout(400)
    check(pg.locator('#newCnt').is_hidden(), 'demo: no new orders left')
    pg.click('[data-f="تم التسليم"] >> nth=0'); pg.wait_for_selector('#archBtn')
    pg.click('#archBtn'); pg.wait_for_timeout(500)
    pg.click('[data-f="الأرشيف"]'); pg.wait_for_timeout(100)
    check(pg.locator('.ocard').count() == 2, 'demo: archive now has 2')
    # products
    pg.click('[data-tab=products]'); pg.wait_for_selector('.prow')
    check(pg.locator('.prow').count() == 5, 'demo: 5 products')
    pg.screenshot(path=f'{OUT}/a4-products.png', full_page=True)
    pg.click('#addBtn'); pg.click('#saveP')
    check('الماركة' in pg.inner_text('#perr'), 'demo: product validation')
    pg.fill('#f_brand', 'Hera'); pg.fill('#f_name', 'Pure'); pg.fill('#f_price', '80')
    pg.click('[data-d=quarterly]'); pg.click('[data-p="-1.00"]')
    pg.fill('.cname', 'عسلي'); pg.fill('.cstock', '5')
    pg.set_input_files('[data-img="0"]', photo); pg.wait_for_selector('.crd .photo img')
    pg.click('#addColor'); pg.fill('.cname >> nth=1', 'رمادي'); pg.fill('.cstock >> nth=1', '2')
    pg.screenshot(path=f'{OUT}/a5-editor.png', full_page=True)
    pg.click('#saveP'); pg.wait_for_selector('#addBtn')
    check(pg.locator('.prow').count() == 6 and 'Hera Pure' in pg.inner_text('#plist'), 'demo: product added')
    pg.click('.prow >> nth=5 >> [data-edit]'); pg.click('#delP'); pg.click('#delYes'); pg.wait_for_selector('#addBtn')
    check(pg.locator('.prow').count() == 5, 'demo: product deleted after in-page confirm')
    pg.click('[data-tab=settings]'); pg.wait_for_selector('#sform')
    check(pg.input_value('[data-key="رقم حساب بنك فلسطين"]') == '0595030092', 'demo: settings loaded')
    pg.screenshot(path=f'{OUT}/a6-settings.png', full_page=True)
    pg.click('[data-tab=help]'); pg.wait_for_selector('.help')
    check(pg.evaluate('document.documentElement.scrollWidth<=window.innerWidth'), 'demo: no sideways scroll')
    check(not errs, f'demo: no JS errors {errs}')
    pg.close()

    # ---------------- simulated API
    ctx = b.new_context(viewport={'width': 1280, 'height': 860})
    ctx.add_init_script(f"Object.defineProperty(window,'YAQOT_API_URL',{{get(){{return '{API}'}},set(){{}}}})")
    ctx.route(API + '*', api)
    pg = ctx.new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://127.0.0.1:8766/admin.html'); pg.wait_for_selector('#pw')
    check(pg.is_hidden('#demoBar'), 'api: no demo banner')
    pg.fill('#pw', 'wrong'); pg.click('#loginBtn'); pg.wait_for_function("document.querySelector('#pwErr').textContent.length>0")
    check('غير صحيحة' in pg.inner_text('#pwErr'), 'api: wrong password rejected')
    pg.fill('#pw', 'yaqot2026'); pg.click('#loginBtn'); pg.wait_for_selector('.ocard')
    check(all(c.get('token') == 'T1' for c in calls if c['action'] != 'login'), 'api: token sent with every call')
    pg.screenshot(path=f'{OUT}/a7-desktop.png', full_page=True)
    pg.click('[data-act=receipt]'); pg.wait_for_selector('#rImg img')
    check(calls[-1] == {"action": "receipt", "token": "T1", "number": "YQ-1002"}, 'api: receipt requested by number')
    pg.click('#mClose')
    pg.click('[data-act=next]'); pg.wait_for_timeout(300)
    check(DB['orders'][0]['status'] == 'تم تأكيد الدفع', 'api: status saved')
    pg.click('[data-f="تم التسليم"] >> nth=0'); pg.click('#archBtn'); pg.wait_for_timeout(400)
    check(DB['orders'][1]['archived'], 'api: archive called')
    pg.click('[data-tab=products]'); pg.wait_for_selector('.prow')
    pg.click('.prow [data-toggle]'); pg.wait_for_timeout(300)
    check(DB['products'][0]['active'] is False, 'api: hide product toggle saved')
    pg.click('#addBtn'); pg.fill('#f_brand', 'Hera'); pg.fill('#f_name', 'Pure'); pg.fill('#f_price', '80')
    pg.fill('.cname', 'عسلي'); pg.fill('.cstock', '4')
    pg.set_input_files('[data-img="0"]', photo); pg.wait_for_selector('.crd .photo img')
    up = [c for c in calls if c['action'] == 'uploadImage'][-1]
    check(up['image']['type'] == 'image/jpeg' and len(up['image']['data']) > 100, 'api: photo uploaded as base64 jpeg')
    pg.click('#saveP'); pg.wait_for_selector('#addBtn')
    saved = [c for c in calls if c['action'] == 'saveProduct'][-1]['product']
    check(saved['brand'] == 'Hera' and saved['price'] == 80 and saved['colors'][0]['img'].startswith('https://drive') and saved['colors'][0]['stock'] == 4, 'api: new product payload correct')
    pg.click('[data-tab=settings]'); pg.wait_for_selector('#sform')
    pg.fill('[data-key="رسوم توصيل غزة"]', '12'); pg.click('#sform .switch'); pg.click('#saveS'); pg.wait_for_timeout(300)
    check(DB['settings']['رسوم توصيل غزة'] == '12' and DB['settings']['المتجر مفتوح للطلبات'] == 'لا', 'api: settings saved')
    pg.fill('#np1', 'abc'); pg.fill('#np2', 'abc'); pg.click('#pwform button[type=submit]')
    check('قصيرة' in pg.inner_text('#pwe'), 'api: short password blocked')
    # expired session → back to login
    pg.evaluate("localStorage.setItem('yaqot_admin_token', JSON.stringify('OLD'))")
    pg.reload(); pg.wait_for_selector('#pw')
    check('انتهت' in pg.inner_text('#pwErr'), 'api: expired token returns to login')
    check(not errs, f'api: no JS errors {errs}')
    b.close()

srv.shutdown()
print(f"\n{'كل الاختبارات نجحت' if not fails else str(len(fails)) + ' فشل'}")
sys.exit(1 if fails else 0)
