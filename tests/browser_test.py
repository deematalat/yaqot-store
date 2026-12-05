"""Browser test of the store: demo mode + simulated Apps Script backend."""
import json, os, sys, threading, http.server, functools, base64
from playwright.sync_api import sync_playwright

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
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8765), handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()

# tiny valid JPEG for the receipt upload
from PIL import Image
rc = os.path.join(OUT, 'receipt.jpg'); Image.new('RGB', (600, 1000), (240, 240, 250)).save(rc)

API = 'https://script.google.com/macros/s/FAKE/exec'
CATALOG = {"ok": True, "products": [
  {"id": "B1", "brand": "Bella", "name": "Elite Collection", "price": 95, "old": 120, "dur": "quarterly", "powers": ["0.00"], "desc": "وصف تجريبي", "colors": [{"name": "عسلي", "stock": 2, "img": "", "hex": ""}, {"name": "رمادي", "stock": 0, "img": "", "hex": ""}]},
  {"id": "L1", "brand": "Lensme", "name": "Glow", "price": 70, "old": None, "dur": "monthly", "powers": ["0.00", "-1.00"], "desc": "", "colors": [{"name": "أزرق", "stock": 5, "img": "", "hex": "#4A7FB5"}]}],
  "settings": {"open": True, "jawwal": {"number": "0567602284", "name": ""}, "bank": {"number": "0595030092", "name": "روان أبو سمره"}, "fees": {"north": 15, "gaza": 10, "middle": 15, "khanyounis": 20}, "instagram": "yaqot_store9", "whatsapp": ""}}

fails = []
def check(cond, msg):
    print(('  ✓ ' if cond else '  ✗ ') + msg)
    if not cond: fails.append(msg)

with sync_playwright() as p:
    b = p.chromium.launch()
    # ---------------- demo mode
    pg = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
    pg.goto('http://127.0.0.1:8765/index.html'); pg.wait_for_selector('.card')
    check(pg.is_visible('#demoBar'), 'demo: banner shown')
    check(pg.locator('.card').count() == 6, 'demo: 6 products')
    pg.screenshot(path=f'{OUT}/1-home.png')
    pg.click('.card .name >> nth=0'); pg.wait_for_selector('#add')
    pg.click('#add'); check('1' in pg.inner_text('#cartCount'), 'demo: added to cart')
    pg.screenshot(path=f'{OUT}/2-product.png')
    pg.click('#goCart'); pg.click('#co')
    pg.click('button[type=submit]'); check(pg.inner_text('#e-fn') != '', 'checkout: validation shows')
    pg.fill('#fn', 'سارة أحمد'); pg.fill('#fp', '0591234567')
    pg.select_option('#fg', 'khanyounis')
    opts = pg.eval_on_selector_all('#fa option', 'o=>o.map(x=>x.textContent)')
    check(opts[1:] == ['المواصي', 'البلد', 'الضهرة'], f'checkout: Khan Younis areas only {opts[1:]}')
    gov_opts = pg.eval_on_selector_all('#fg option', 'o=>o.map(x=>x.textContent)')
    check('رفح' not in gov_opts, 'checkout: no Rafah')
    pg.select_option('#fa', 'الضهرة'); pg.fill('#fd', 'قرب مدرسة الضهرة')
    pg.click('button[type=submit]'); pg.wait_for_selector('#send')
    check('115' in pg.inner_text('.amount'), 'pay: total 95+20')
    pg.screenshot(path=f'{OUT}/3-pay.png', full_page=True)
    pg.click('#send'); check('ارفعي' in pg.inner_text('#e-rcpt'), 'pay: receipt required')
    pg.click('[data-m=bank]'); check('0595030092' in pg.inner_text('#app') and '0567602284' not in pg.inner_text('#app'), 'pay: bank shows only bank account')
    pg.click('[data-m=jawwal]'); check('0567602284' in pg.inner_text('#app'), 'pay: jawwal shows wallet')
    pg.set_input_files('#rcpt', rc); pg.wait_for_selector('.upload.done')
    pg.screenshot(path=f'{OUT}/4-receipt.png', full_page=True)
    check(pg.evaluate('document.documentElement.scrollWidth<=window.innerWidth'), 'pay page: no sideways scroll')
    pg.click('#send'); pg.wait_for_selector('.done-ic', timeout=5000)
    check('تم حجز طلبك' in pg.inner_text('#app'), 'demo: success screen')
    check(pg.locator('#cartCount').is_hidden(), 'demo: cart emptied')
    pg.screenshot(path=f'{OUT}/5-done.png')
    check(not errs, f'demo: no JS errors {errs}')
    pg.close()

    # ---------------- simulated Google backend
    ctx = b.new_context(viewport={'width': 390, 'height': 844})
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    posted = []
    reply = {'ok': True, 'number': 'YQ-1001', 'total': 80}
    def route_api(route):
        r = route.request
        if r.method == 'POST':
            posted.append(json.loads(r.post_data)); route.fulfill(status=200, content_type='application/json', body=json.dumps(reply))
        else:
            route.fulfill(status=200, content_type='application/json', body=json.dumps(CATALOG), headers={'Access-Control-Allow-Origin': '*'})
    pg.route(API + '*', route_api)
    pg.route('**/config.js', lambda r: r.fulfill(status=200, content_type='text/javascript', body=f"window.YAQOT_API_URL='{API}';"))
    pg.goto('http://127.0.0.1:8765/index.html'); pg.wait_for_selector('.card')
    check(pg.is_hidden('#demoBar'), 'api: no demo banner')
    check(pg.locator('.card').count() == 2, 'api: products from sheet')
    # Glow has 2 powers -> quick add opens product page
    pg.click('[data-quick=L1]'); pg.wait_for_selector('#pw')
    pg.select_option('#pw', '-1.00'); pg.click('#add')
    pg.click('#goCart'); pg.click('#co')
    pg.fill('#fn', 'منى خالد'); pg.fill('#fp', '+970 56 765 4321'); pg.select_option('#fg', 'gaza'); pg.select_option('#fa', 'الرمال'); pg.fill('#fd', 'شارع عمر المختار')
    pg.click('button[type=submit]'); pg.wait_for_selector('#send')
    pg.click('[data-m=bank]'); pg.set_input_files('#rcpt', rc); pg.wait_for_selector('.upload.done'); pg.fill('#ref', 'BOP 123456')
    # first: server rejects
    reply = {'ok': False, 'error': 'رقم العملية مستخدم في طلب سابق'}
    pg.click('#send'); pg.wait_for_selector('text=رقم العملية مستخدم')
    check(len(posted) == 1, 'api: one POST sent')
    body = posted[0]
    check(body['gov'] == 'gaza' and body['area'] == 'الرمال' and body['method'] == 'bank', 'api: address+method sent')
    check(body['items'] == [{'id': 'L1', 'color': 'أزرق', 'power': '-1.00', 'qty': 1}], f"api: items {body['items']}")
    check(body['receipt']['type'] == 'image/jpeg' and len(base64.b64decode(body['receipt']['data'])) > 500, 'api: receipt image attached')
    check(body['reference'] == 'BOP 123456', 'api: reference sent')
    check(pg.locator('#cartCount').is_visible(), 'api: cart kept after error')
    # then: success
    reply = {'ok': True, 'number': 'YQ-1001', 'total': 80}
    pg.wait_for_selector('#send:not([disabled])')
    pg.click('#send'); pg.wait_for_selector('.done-ic')
    check('YQ-1001' in pg.inner_text('#app'), 'api: order number shown')
    check(not errs, f'api: no JS errors {errs}')
    # store closed
    CATALOG['settings']['open'] = False
    pg.goto('http://127.0.0.1:8765/index.html'); pg.wait_for_selector('.card')
    check(pg.is_visible('.banner'), 'closed: banner shown')
    check(pg.locator('.quick[disabled]').count() == 2, 'closed: add buttons disabled')
    # desktop look
    pg.set_viewport_size({'width': 1280, 'height': 900}); CATALOG['settings']['open'] = True
    pg.goto('http://127.0.0.1:8765/index.html'); pg.wait_for_selector('.card'); pg.screenshot(path=f'{OUT}/6-desktop.png')
    # overflow check on phone
    pg.set_viewport_size({'width': 360, 'height': 800}); pg.goto('http://127.0.0.1:8765/index.html'); pg.wait_for_selector('.card')
    check(pg.evaluate('document.documentElement.scrollWidth<=window.innerWidth'), 'phone: no sideways scroll')
    b.close()
srv.shutdown()
print('\nFAILED: ' + str(len(fails)) if fails else '\nALL PASSED')
sys.exit(1 if fails else 0)
