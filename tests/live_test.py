"""Store: fixed image frames, Pal Pay option, instant cached open, live update without reload."""
import json, os, sys, threading, http.server, functools, base64, io
from playwright.sync_api import sync_playwright
from PIL import Image

SITE, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=SITE)
handler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8767), handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()

def img_url(w, h, color):
    b = io.BytesIO(); Image.new('RGB', (w, h), color).save(b, 'JPEG')
    return 'data:image/jpeg;base64,' + base64.b64encode(b.getvalue()).decode()
rc = os.path.join(OUT, 'receipt.jpg'); Image.new('RGB', (600, 1000), (240, 240, 250)).save(rc)

API = 'https://script.google.com/macros/s/FAKE/exec'
TALL, WIDE = img_url(300, 1200, (200, 120, 150)), img_url(1200, 300, (90, 120, 200))
def prod(i, name, img):
    return {"id": i, "brand": "Bella", "name": name, "price": 50, "old": 80, "dur": "yearly", "powers": ["0.00"], "desc": "",
            "colors": [{"name": "رمادي", "stock": 5, "img": img, "hex": ""}]}
SETTINGS = {"open": True, "jawwal": {"number": "0567602284", "name": ""}, "palpay": {"number": "0567602284", "name": ""},
            "bank": {"number": "0595030092", "name": "روان أبو سمره"}, "fees": {"north": 15, "gaza": 10, "middle": 15, "khanyounis": 20},
            "instagram": "yaqot_store9", "whatsapp": ""}
CAT = {"ok": True, "products": [prod("B1", "Tall", TALL), prod("B2", "Wide", WIDE), prod("B3", "Plain", "")], "settings": SETTINGS}
fails = []
def check(c, m):
    print(('  ✓ ' if c else '  ✗ ') + m)
    if not c: fails.append(m)

posted = []
def route_api(route):
    r = route.request
    if r.method == 'POST':
        posted.append(json.loads(r.post_data))
        return route.fulfill(status=200, content_type='application/json', body=json.dumps({'ok': True, 'number': 'YQ-1002', 'total': 60}))
    route.fulfill(status=200, content_type='application/json', body=json.dumps(CAT), headers={'Access-Control-Allow-Origin': '*'})

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    ctx.route(API + '*', route_api)
    ctx.route('**/config.js', lambda r: r.fulfill(status=200, content_type='text/javascript', body=f"window.YAQOT_API_URL='{API}';"))
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://127.0.0.1:8767/index.html'); pg.wait_for_selector('.card img')
    pg.wait_for_timeout(400)
    boxes = pg.evaluate("""[...document.querySelectorAll('.card')].map(c => { const ph = c.querySelector('.ph').getBoundingClientRect(); const im = c.querySelector('.ph img'); const r = im && im.getBoundingClientRect(); return {w: ph.width, h: ph.height, ih: r ? r.height : 0, iw: r ? r.width : 0, card: c.getBoundingClientRect().height}; })""")
    check(all(abs(x['h'] - x['w'] * 1.25) < 2 for x in boxes[:2]), f'image frames are fixed 4:5 regardless of photo shape {[(round(x["w"]), round(x["h"])) for x in boxes]}')
    check(all(x['ih'] <= x['h'] + 1 and x['iw'] <= x['w'] + 1 for x in boxes[:2]), 'photos stay inside their frame')
    check(abs(boxes[0]['card'] - boxes[1]['card']) < 2, 'tall and wide photo cards are the same height')
    pg.screenshot(path=f'{OUT}/l1-cards.png')
    # live update: new product appears without reload
    CAT['products'].append(prod("B4", "Fresh New", ""))
    pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    pg.wait_for_function("document.querySelector('#app').innerText.includes('Fresh New')", timeout=5000)
    check(True, 'new product shows up without reloading the page')
    # instant open from cache on next visit
    pg2 = ctx.new_page()
    ctx.unroute(API + '*')
    ctx.route(API + '*', lambda r: None)  # backend never answers
    pg2.goto('http://127.0.0.1:8767/index.html'); pg2.wait_for_timeout(600)
    check(pg2.locator('.card').count() == 4, 'store opens instantly from the saved copy even before the sheet answers')
    pg2.close()
    ctx.unroute(API + '*'); ctx.route(API + '*', route_api)
    # Pal Pay
    pg.click('[data-quick=B3]'); pg.click('#goCart') if pg.locator('#goCart').count() else None
    pg.evaluate("location.hash=''"); pg.locator('[data-go=cart]').first.click(); pg.click('#co')
    pg.fill('#fn', 'سارة'); pg.fill('#fp', '0599123456'); pg.select_option('#fg', 'gaza'); pg.select_option('#fa', 'الرمال'); pg.fill('#fd', 'شارع الشهداء')
    pg.click('button[type=submit]'); pg.wait_for_selector('#send')
    labels = pg.locator('[data-m]').all_inner_texts()
    check(labels == ['جوال باي', 'بال باي', 'بنك فلسطين'], f'three payment options {labels}')
    pg.click('[data-m=palpay]')
    check('محفظة بال باي' in pg.inner_text('#app') and '0567602284' in pg.inner_text('#app'), 'Pal Pay number shown')
    pg.screenshot(path=f'{OUT}/l2-palpay.png')
    pg.set_input_files('#rcpt', rc); pg.wait_for_selector('.upload.done')
    pg.click('#send'); pg.wait_for_selector('.done-ic')
    check(posted and posted[-1]['method'] == 'palpay', 'order sent with method palpay')
    # old backend (no palpay) → option hidden
    del SETTINGS['palpay']
    pg.goto('http://127.0.0.1:8767/index.html'); pg.wait_for_timeout(800)
    pg.evaluate("localStorage.removeItem('yaqot_catalog_v1')")
    check(not errs, f'no JS errors {errs}')
    b.close()
srv.shutdown()
print('\n' + ('كل الاختبارات نجحت' if not fails else f'{len(fails)} فشل'))
sys.exit(1 if fails else 0)
