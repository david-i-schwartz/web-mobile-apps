"""Phone and tablet checks: python3 tests/phones.py SITE_FOLDER
Serves a built site (node cli.js site ...) over http and opens it as an iPhone, an iPad, iPhone Chrome, an app's built-in
browser on iPhone and Android, Android Chrome (with and without an install prompt), a computer, an app already on the
Home Screen, a file, a page inside another page, and a phone's file preview (no scripts). It also checks that every link on the front page (and install/) to this site
goes to a page that exists. Chromium stands in for each:
it checks the app's logic and wording, not Safari itself, so a real iPhone and iPad check is still needed."""
import http.server, json, os, re, socketserver, sys, threading, functools, zipfile, io
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE); OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)
SITE = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, '..', 'web-mobile-apps'))
fails = []
def check(ok, what):
    print(('  ok   ' if ok else '  FAIL ') + what)
    if not ok: fails.append(what)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=SITE)); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{port}/'

# ---- every link on the front page to this site goes to a page that exists (added in kit 1.10) ----
import html.parser, posixpath, urllib.parse
def site_links(page):
    """href and src values in a built page, with the ids it has (for links to a place on the same page)"""
    class P(html.parser.HTMLParser):
        def __init__(s): super().__init__(); s.refs = []; s.ids = set()
        def handle_starttag(s, tag, attrs):
            a = dict(attrs)
            if a.get('id'): s.ids.add(a['id'])
            if tag == 'a' and a.get('name'): s.ids.add(a['name'])
            for k in ('href', 'src'):
                if a.get(k) is not None and tag in ('a', 'link', 'img', 'script', 'iframe', 'source', 'area'): s.refs.append((tag, a[k]))
    p = P(); p.feed(open(os.path.join(SITE, page), encoding='utf-8').read()); return p.refs, p.ids
def check_front_links(page):
    try: base = json.load(open(os.path.join(SITE, 'site.json'), encoding='utf-8')).get('base', '')
    except Exception: base = ''
    refs, ids = site_links(page); here = posixpath.dirname(page); bad = []; n = 0
    for tag, ref in refs:
        ref = ref.strip()
        if not ref or ref.startswith(('mailto:', 'tel:', 'javascript:', 'data:', 'blob:')): continue
        if base and ref.startswith(base): ref = '/' + ref[len(base):]
        u = urllib.parse.urlsplit(ref)
        if u.scheme or u.netloc: continue                     # another site
        n += 1
        if not u.path:                                         # #place on this page
            if u.fragment and u.fragment not in ids: bad.append(ref)
            continue
        path = u.path.lstrip('/') if u.path.startswith('/') else posixpath.normpath(posixpath.join(here, u.path))
        if path.startswith('..'): bad.append(ref); continue
        full = os.path.join(SITE, path)
        if u.path.endswith('/') or os.path.isdir(full): full = os.path.join(full, 'index.html')
        if not os.path.isfile(full): bad.append(ref)
    check(not bad, f'{page}: all {n} links to this site go to pages that exist' + (': missing ' + ', '.join(bad[:8]) if bad else ''))
CFG = os.path.join(SITE, 'site.json')
HERE_URL = (json.load(open(CFG)).get('base') if os.path.exists(CFG) else '') or 'https://david-i-schwartz.github.io/web-mobile-apps/'
# 1.12: categories (tiles on the front page, a hub page per category)
CATS = [c for c in (json.load(open(CFG)).get('categories', []) if os.path.exists(CFG) else []) if isinstance(c, dict) and c.get('name')]
HUBS = [c['folder'] for c in CATS if not c.get('link') and os.path.isfile(os.path.join(SITE, c.get('folder', ''), 'index.html'))]
def BACK(folder):   # where an app's ‹ button goes: its first category's page (1.12, core 1.7.3), else the front page
    for a in (json.load(open(CFG))['apps'] if os.path.exists(CFG) else []):
        if (a.get('folder') or '') == folder:
            for n in ([a['category']] if isinstance(a.get('category'), str) else a.get('category') or []):
                for c in CATS:
                    if c['name'] == n.strip() and not c.get('link'): return '../' + c['folder'] + '/'
    return '../'
print('== links on the front page' + (' and the category pages' if HUBS else ''))
for page in ['index.html', 'install/index.html'] + [h + '/index.html' for h in HUBS]:
    if os.path.isfile(os.path.join(SITE, page)): check_front_links(page)
AWAY = [a for a in json.load(open(CFG))['apps'] if a.get('link')] if os.path.exists(CFG) else []   # 1.16: apps listed here that live on another site
FOLDERS = [a.get('folder') or a.get('code', '').lower() for a in json.load(open(CFG))['apps'] if not a.get('link')] if os.path.exists(CFG) else ['fig', 'big', 'tig', 'generator']
# 1.15.1: every app page names a tab icon, so browsers don't ask the site for a missing /favicon.ico
print('== a tab icon on every app page')
for f in FOLDERS:
    pg = os.path.join(SITE, f, 'index.html')
    if os.path.isfile(pg): check(re.search(r'<link\b[^>]*\brel\s*=\s*["\']?(?:shortcut\s+)?icon\b', open(pg, encoding='utf-8').read(), re.I) is not None, f + ': the page names a tab icon')
OTHERS = [f for f in FOLDERS if f != 'tig' and 'id="hh-helper"' in open(os.path.join(SITE, f, 'index.html'), encoding='utf-8').read()]
UA = {
  'iphone': 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1',
  'ipad': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15',
  'iphone-27': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Mobile/15E148 Safari/604.1',
  'iphone-18': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1',
  'iphone-chrome': 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  'iphone-gmail': 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
  'android': 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  'android-app': 'Mozilla/5.0 (Linux; Android 15; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36',
}
def open_as(br, who, path, w=390, h=844, touch=True, init='', js=True):
    ctx = br.new_context(viewport={'width': w, 'height': h}, user_agent=UA.get(who), has_touch=touch, is_mobile=touch and who != 'ipad', java_script_enabled=js, accept_downloads=True)
    if init: ctx.add_init_script(init)
    pg = ctx.new_page(); errs = []
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'service' not in m.text.lower() else None)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(path if path.startswith(('http', 'file')) else BASE + path); pg.wait_for_timeout(500)
    return ctx, pg, errs
card = lambda pg: pg.locator('#hh')

# the way back says ‹ DIS, or shows the bead logo with a spoken name
says_back = lambda a: a.inner_text() == '‹ ' + S or a.inner_text().strip() == '‹' and a.locator('.rb-logo').count() == 1 and a.get_attribute('aria-label').startswith('Back to ' + S)

with sync_playwright() as p:
    br = p.chromium.launch()
    print('== the front page')
    ctx, pg, errs = open_as(br, 'iphone', '')
    hrefs = pg.eval_on_selector_all('.app:not(.ext)', 'els => els.map(e => e.getAttribute("href").replace(/\\/$/, ""))')
    TITLE = (json.load(open(CFG)).get('app') or {}).get('name') or 'Web & Mobile Apps' if os.path.exists(CFG) else 'Web & Mobile Apps'
    check(pg.title() == TITLE and sorted(set(hrefs)) == sorted(FOLDERS), f'front page lists the {len(FOLDERS)} apps')
    ext = pg.eval_on_selector_all('.app.ext', 'els => els.map(e => [e.getAttribute("href"), e.textContent.includes("Opens another site"), e.querySelector("img").src.startsWith("data:image/png")])')
    check(sorted(set(e[0] for e in ext)) == sorted(a['link'] for a in AWAY) and all(e[1] and e[2] for e in ext), f'it lists the {len(AWAY)} on another site, each saying so')
    P = (json.load(open(CFG)).get('parent') or None) if os.path.exists(CFG) else None
    check(pg.locator('.sitebar .rb-back').count() == (1 if P else 0) and (not P or pg.locator('.sitebar .rb-back').get_attribute('href') == P['url']), 'a way back to the site it belongs to' if P else 'no ‹ link on the front page')
    icons = pg.eval_on_selector_all('link[rel~="icon"], link[rel="apple-touch-icon"]', 'els => els.map(e => e.getAttribute("href"))')
    marked = [u for u in icons + [i['src'] for i in json.load(open(os.path.join(SITE, 'manifest.webmanifest')))['icons']] if '?i=' in u]
    check(len(marked) == (6 if (json.load(open(CFG)).get('app') or {}).get('logo') is True else 0) and len({u.split('?')[1] for u in marked}) <= 1, 'a logo icon\'s address changes with the logo, so an installed icon can update')   # 1.21
    icons = [u.split('?')[0] for u in icons]
    check(sorted(icons) == ['apple-touch-icon.png', 'icon-192.png', 'icon-512.png'] and all(open(os.path.join(SITE, f), 'rb').read(4) == b'\x89PNG' for f in icons),
          'the front page has its own Home Screen icon, not an app\'s')
    SECTIONS = [(s if isinstance(s, str) else s.get('name', '')).strip() for s in json.load(open(CFG)).get('sections', [])] if os.path.exists(CFG) else []
    if CATS:
        APPS = json.load(open(CFG))['apps']
        catof = lambda a: [x.strip() for x in ([a['category']] if isinstance(a.get('category'), str) else a.get('category') or [])]
        want = [c for c in CATS if c.get('link') or any(c['name'] in catof(a) for a in APPS)]
        tiles = pg.eval_on_selector_all('.tile', 'els => els.map(e => [e.querySelector("b").textContent, e.getAttribute("href")])')
        check([t[0] for t in tiles] == [c['name'] for c in want], 'a tile per category, in order: ' + ', '.join(t[0] for t in tiles))
        check(all(t[1] == (c.get('link') or c['folder'] + '/') for t, c in zip(tiles, want)), 'each tile opens its category page, or its other site')
        check(pg.locator('.sec').count() == 0 and not pg.locator('#found').is_visible() and pg.locator('#tiles').is_visible(), 'the front page shows tiles, not the long list')
        check(pg.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'nothing sticks out sideways at phone width')
        pg.screenshot(path=os.path.join(OUT, 'site-iphone-front.png'), full_page=True)
        LOCALS = [a for a in APPS if not a.get('link')]; a0 = next((a for a in LOCALS if a.get('code')), LOCALS[-1]); code0 = (a0.get('code') or a0.get('folder')).lower()
        pg.fill('#find', code0); pg.wait_for_timeout(200)
        vis = pg.eval_on_selector_all('#found .app', 'els => els.filter(e => !e.hidden).map(e => e.getAttribute("href"))')
        check(pg.locator('#found').is_visible() and not pg.locator('#tiles').is_visible() and (a0['folder'] + '/') in vis, f'Find an App: typing "{code0}" lists {a0["folder"]} and hides the tiles')
        pg.fill('#find', 'zzqqxx'); pg.wait_for_timeout(200)
        check('No app matches' in pg.inner_text('#foundMsg'), 'Find an App says when nothing matches')
        pg.fill('#find', ''); pg.wait_for_timeout(200)
        check(pg.locator('#tiles').is_visible() and not pg.locator('#found').is_visible(), 'clearing the box brings the tiles back')
        for c in CATS:
            if c.get('link'): continue
            mine = sorted(a.get('link') or a['folder'] for a in APPS if c['name'] in catof(a))
            f = os.path.join(SITE, c['folder'], 'index.html')
            if not mine: check(not os.path.exists(f), f'{c["folder"]}/: no page for an empty category'); continue
            pg.goto(BASE + c['folder'] + '/'); pg.wait_for_timeout(300)
            got = sorted(h if h.startswith('https://') else h.strip('/').split('/')[-1] for h in pg.eval_on_selector_all('.app', 'els => els.map(e => e.getAttribute("href"))'))
            check(got == mine and pg.locator('h1').inner_text().strip() == c['name'] and pg.locator('.sitebar .rb-back').get_attribute('href') == '../'
                  and pg.evaluate('document.documentElement.scrollWidth <= innerWidth'), f'{c["folder"]}/: lists its {len(mine)} app{"s" if len(mine) != 1 else ""}, with a way back')
            for a in LOCALS:
                if catof(a) and catof(a)[0] == c['name']:
                    t = open(os.path.join(SITE, a['folder'], 'index.html'), encoding='utf-8').read()
                    if 'window.HOME_HUB=' in t: check('"back":"../' + c['folder'] + '/"' in t, f'{a["folder"]}: its ‹ button goes to {c["folder"]}/')
        pg.goto(BASE + HUBS[0] + '/'); pg.wait_for_timeout(300); pg.screenshot(path=os.path.join(OUT, 'site-iphone-hub.png'), full_page=True)
        pg.goto(BASE); pg.wait_for_timeout(300)
    elif SECTIONS:
        heads = [h.strip() for h in pg.locator('.sec > h2').all_inner_texts()]
        check(heads == [s for s in SECTIONS if s in heads] and 'More Apps' not in heads, 'sections in order, every app in one: ' + ', '.join(heads))
        jumps = pg.eval_on_selector_all('.jump a', 'els => els.map(e => [e.getAttribute("href"), !!document.querySelector(e.getAttribute("href"))])')
        check(len(jumps) == len(heads) and all(ok for _, ok in jumps), 'each section link at the top goes to its section')
        check(pg.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'nothing sticks out sideways at phone width')
        pg.locator('.jump a').last.click(); pg.wait_for_timeout(300)
        check(pg.url.endswith(jumps[-1][0]), 'tapping a section link jumps to it')
        pg.screenshot(path=os.path.join(OUT, 'site-iphone-front.png'), full_page=True)
        pg.goto(BASE); pg.wait_for_timeout(300)
    ins = pg.locator('#instructions')
    crd = pg.locator('#credits'); bi = pg.locator('.sitebar button[aria-controls="instructions"]'); bc = pg.locator('.sitebar button[aria-controls="credits"]')
    check(bi.count() == 1 and bc.count() == 1 and not ins.is_visible() and not crd.is_visible(), 'the bar has Instructions and Credits, both closed to start')
    bi.click(); pg.wait_for_timeout(150); t = ins.inner_text()
    check(ins.is_visible() and bi.get_attribute('aria-expanded') == 'true' and pg.evaluate('document.querySelector(\'.dev[data-dev="ios"]\').open') and all(w in t for w in ['Open in Safari', 'Share', 'Add to Home Screen', 'Tap Add']),
          'Instructions opens with the iPhone and iPad steps showing (Open in Safari, Share, Add to Home Screen, Add)')
    pg.screenshot(path=os.path.join(OUT, 'site-iphone-instructions.png'))
    bs = pg.locator('.sitebar button[aria-controls="saves"]'); app = json.load(open(CFG)).get('app') or {} if os.path.exists(CFG) else {}
    if app:
        bs.click(); pg.wait_for_timeout(150)
        check(pg.locator('#disBackup').is_visible() and pg.locator('#disStart').is_visible() and not ins.is_visible(), 'Saves opens Start Straight In and Back Up My Saves, and closes Instructions')
    bc.click(); pg.wait_for_timeout(150)
    check(crd.is_visible() and not ins.is_visible() and all(x in crd.inner_text() for x in ['Dave Schwartz'] + json.load(open(CFG)).get('credits', []) + ([app['version']] if app else [])), 'Credits opens with every line, and closes Instructions')
    check(pg.evaluate("[...document.querySelectorAll('.sitebar .rb-row>*')].every(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth})"), 'every button in the bar fits the phone')
    check(pg.locator('.sitebar').bounding_box()['height'] >= 44, 'the bar is tall enough to show its buttons')
    con = json.load(open(CFG)).get('contact') if os.path.exists(CFG) else None
    if con: check(crd.locator('a').get_attribute('href') == con['url'], 'Credits has the contact link')
    bc.click(); pg.evaluate('scrollTo(0, document.body.scrollHeight)'); pg.wait_for_timeout(150)
    check(not crd.is_visible() and abs(pg.locator('.sitebar').bounding_box()['y']) < 1, 'the bar stays at the top at the end of the page')
    bi.click(); pg.wait_for_timeout(300)
    check(ins.is_visible() and 0 <= ins.bounding_box()['y'] < 100, 'opening Instructions from the end of the page shows it under the bar')
    pg.goto('about:blank'); pg.goto(BASE + '#credits'); pg.wait_for_timeout(300)
    check(crd.is_visible(), 'an address ending in #credits opens Credits')
    pg.goto(BASE); pg.wait_for_timeout(300)
    first = hrefs[0]
    check(all(pg.evaluate(f"fetch('{f}/icon-192.png').then(r=>r.ok)") for f in FOLDERS), 'every app has its icon')
    for f in FOLDERS:
        m = json.loads(pg.evaluate(f"fetch('{f}/manifest.webmanifest').then(r=>r.text())"))
        check(m['display'] == 'standalone' and m['start_url'] == './' and len(m['icons']) == 3, f'{f}: manifest ' + m['name'])
    if CATS:   # a tile, then an app on its page
        pg.goto(BASE + HUBS[0] + '/'); pg.wait_for_timeout(300)
        first = pg.locator('.app:not(.ext)').first.get_attribute('href').strip('/').split('/')[-1]
    pg.locator('.app:not(.ext)').first.click(); pg.wait_for_timeout(600)
    check(pg.url.endswith('/' + first + '/'), 'tapping an app opens it')
    pg.screenshot(path=os.path.join(OUT, 'site-iphone-fig.png')); ctx.close()

    HUB = (json.load(open(CFG)).get('app') or None) if os.path.exists(CFG) else None
    TIGV = json.loads(re.search(r'<script type="application/json" id="app-spec">(.*?)</script>', open(os.path.join(SITE, 'tig', 'index.html'), encoding='utf-8').read(), re.S).group(1))['version']
    how = lambda pg: ' '.join(pg.locator('#homeHow').text_content().split())
    if not HUB:
        print('== iPhone Safari (TIG, made by the generator)')
        ctx, pg, errs = open_as(br, 'iphone', 'tig/')
        check(card(pg).is_visible(), 'the Home Screen card shows')
        t = card(pg).inner_text()
        check('Put TIG on your Home Screen' in t and 'Share' in t and 'Add to Home Screen' in t and 'Add' in t, 'it says Share, Add to Home Screen, Add')
        check('Best done before you start' in t, 'it says to do it before starting (the Home Screen app keeps its own copy)')
        pg.screenshot(path=os.path.join(OUT, 'phone-iphone-tig.png'))
        card(pg).locator('[data-hh="later"]').click(); pg.wait_for_timeout(100)
        check(card(pg).count() == 0, 'Not now hides it')
        pg.reload(); pg.wait_for_timeout(500)
        check(card(pg).count() == 0, 'and it stays hidden after a reload')
        check('Share' in pg.locator('#homeHow').text_content(), 'the steps are still under On your phone')
        check(not errs, 'no console errors: ' + '; '.join(errs[:3])); ctx.close()
        print('== iPad (reports itself as a Mac with a touch screen)')
        ctx, pg, errs = open_as(br, 'ipad', 'tig/', 1024, 1366, init="Object.defineProperty(navigator,'maxTouchPoints',{get:()=>5})")
        t = card(pg).inner_text() if card(pg).count() else ''
        check('top right' in t and 'Add to Home Screen' in t, 'iPad steps point to the Share button at the top right')
        pg.screenshot(path=os.path.join(OUT, 'phone-ipad-tig.png')); ctx.close()
        print('== iPhone Chrome')
        ctx, pg, errs = open_as(br, 'iphone-chrome', 'tig/')
        t = card(pg).inner_text(); check('address bar' in t and 'Add to Home Screen' in t, 'Chrome on iPhone: Share is in the address bar or the menu'); ctx.close()
        print('== inside another app on iPhone (for example Gmail)')
        ctx, pg, errs = open_as(br, 'iphone-gmail', 'tig/')
        t = card(pg).inner_text()
        check('inside another app' in t and 'Open in Safari' in t and card(pg).locator('[data-hh="copy"]').count() == 1, 'says to open it in Safari, with Copy link')
        pg.screenshot(path=os.path.join(OUT, 'phone-iphone-inapp-tig.png')); ctx.close()
    else:
        S, N = HUB['short'], HUB['name']
        print(f'== iPhone Safari (TIG), on a site with a launcher ({S})')
        ctx, pg, errs = open_as(br, 'iphone', 'tig/')
        check(card(pg).is_visible(), 'the card shows')
        t = card(pg).inner_text(); go = card(pg).locator('a.hh-go')
        check(f'Get All of {N}' in t and f'Put {S} on your Home Screen' in t and 'Safari can hide its Share button.' in t, f'it offers {S}: every app behind one icon, and says Show Me How finds Safari\'s Share')
        check(go.inner_text() == 'Show Me How' and go.get_attribute('href') == '../install/', 'Show Me How goes to the pictures, by a relative link')
        check(all(card(pg).locator(f'[data-hh="{b}"]').count() == 1 for b in ('done', 'later')), 'it has Already Did It and Not Now')
        r = [b.bounding_box() for b in card(pg).locator('a, button').all()]; check(all(b['height'] >= 43.5 and b['width'] >= 43.5 for b in r), 'its buttons are at least 44 px')
        pg.screenshot(path=os.path.join(OUT, 'phone-iphone-tig.png'))
        t = how(pg)
        check('to the right of the address bar' in t and 'Add to Home Screen' in t and 'Edit Actions' in t and 'Open as Web App' in t and 'Best done before you start' in t,
              'On Your Phone has the steps for this Safari (26: the three dots), Edit Actions and Open as Web App')
        check(pg.locator('#homeHow a[href="../install/"]').count() == 1 and pg.locator('#homeHow a[href="../"]').count() == 1, f'and offers {S} instead, with Show me how')
        check(pg.locator('#homeHow [data-hh="fresh"]').count() == 1, 'On Your Phone has Get the Newest Version')
        card(pg).locator('[data-hh="later"]').click(); pg.wait_for_timeout(100); pg.reload(); pg.wait_for_timeout(500)
        check(card(pg).count() == 0, 'Not Now hides it, also after a reload')
        check(not errs, 'no console errors: ' + '; '.join(errs[:3])); ctx.close()
        ctx, pg, errs = open_as(br, 'iphone', 'tig/')
        card(pg).locator('[data-hh="done"]').click(); pg.wait_for_timeout(100)
        check(pg.evaluate("localStorage.getItem('tig:homeHint')") == 'done', 'Already Did It is remembered for good, under the app\'s own key')
        pg.evaluate("localStorage.setItem('tig:homeHint','done')"); pg.reload(); pg.wait_for_timeout(400); check(card(pg).count() == 0, 'and the card stays away'); ctx.close()
        for ua, want, what in [('iphone-27', 'three lines at the left end of the address bar', 'Safari 27: the three lines at the left end of the address bar'),
                               ('iphone-18', 'Tap Share.', 'Safari 18: Share in the bar')]:
            ctx, pg, errs = open_as(br, ua, 'tig/'); t = how(pg); check(want in t, what); check(('View More' in t) == (ua == 'iphone-27'), what.split(':')[0] + (': then View More' if ua == 'iphone-27' else ': no View More step')); ctx.close()
        print('== iPad (reports itself as a Mac with a touch screen)')
        ctx, pg, errs = open_as(br, 'ipad', 'tig/', 1024, 1366, init="Object.defineProperty(navigator,'maxTouchPoints',{get:()=>5})")
        t = how(pg); check('top right' in t and 'View More' in t and t.count('View More') == 1 and card(pg).count() == 1 and f'Get All of {N}' in card(pg).inner_text(), f'iPad: Share at the top right, then View More; the card offers {S}')
        pg.screenshot(path=os.path.join(OUT, 'phone-ipad-tig.png')); ctx.close()
        print('== iPhone Chrome')
        ctx, pg, errs = open_as(br, 'iphone-chrome', 'tig/')
        check('address bar' in how(pg) and 'Add to Home Screen' in how(pg), 'Chrome on iPhone: Share is in the address bar or the menu'); ctx.close()
        print('== inside another app on iPhone (for example Gmail)')
        ctx, pg, errs = open_as(br, 'iphone-gmail', 'tig/')
        t = card(pg).inner_text()
        check('open inside another app' in t and 'Open in Safari' in t and card(pg).locator('a.hh-go').count() == 1, 'says to open it in Safari first, with Show Me How')
        check(pg.locator('#homeHow [data-hh="copy"]').count() == 1, 'On Your Phone has Copy link')
        pg.screenshot(path=os.path.join(OUT, 'phone-iphone-inapp-tig.png')); ctx.close()
        print(f'== opened from inside the installed {S}')
        flag = "Object.defineProperty(navigator,'standalone',{get:()=>true});sessionStorage.setItem('%s:in','1');" % (re.sub('[^a-z0-9]', '', S.lower()) or 'dis')
        # kit 1.10 (core 1.7): an app the generator made has the DIS slot: ‹ DIS starts its header, ↻ is in This Version, nothing floats
        ctx, pg, errs = open_as(br, 'iphone', 'tig/', init=flag)
        back = pg.locator('#ribbon .rb-back')
        check(pg.locator('#hh-bar').count() == 0 and back.is_visible() and says_back(back) and back.get_attribute('href') == BACK('tig') and card(pg).count() == 0,
              f'tig: ‹ {S} is in the ribbon, no floating bar, no card')
        check(pg.locator('header [data-hub] a').count() == 0 and pg.locator('#ribbon .rb-row > button', has_text='↻').count() == 1, f'tig: one ‹ {S} and one ↻, both in the ribbon')
        bb = back.bounding_box(); h1 = pg.locator('header h1').bounding_box()
        check(bb['height'] >= 43.5 and bb['width'] >= 43.5 and bb['y'] + bb['height'] <= h1['y'] + 1, f'tig: ‹ {S} is at least 44 px and sits above the title')
        pg.keyboard.press('Tab'); check(pg.evaluate("document.activeElement && document.activeElement.closest('#ribbon') !== null"), f'tig: ‹ {S} comes first in tab order')
        pg.screenshot(path=os.path.join(OUT, 'phone-in-dis-tig.png'))
        pg.evaluate("for (const id of ['aboutAll','aboutBox']) document.getElementById(id).open = true")
        fr = pg.locator('#aboutBox [data-hub="fresh"] button')
        check(fr.is_visible() and 'Get the Newest Version' in fr.inner_text(), 'tig: Get the Newest Version is in This Version')
        fr.click(); pg.wait_for_timeout(900)
        check(pg.locator('#hh-toast').count() == 1 and f'TIG is up to date: version {TIGV}.' in pg.locator('#hh-toast').inner_text(), f'↻ reloads, then says TIG is up to date: version {TIGV}')
        check(not errs, 'tig: no console errors: ' + '; '.join(errs[:3])); ctx.close()
        # a game on the game core (Miko 0.6): ‹ {S} and ↻ in the menu's top row, Back to {S} on the pause screen, nothing floating
        ctx, pg, errs = open_as(br, 'iphone', 'miko/' if 'miko' in FOLDERS else 'tig/', init=flag)
        icons = pg.locator('#ribbon .rb-back')
        check(pg.locator('#hh-bar').count() == 0 and icons.count() >= 1 and says_back(icons.first) and card(pg).count() == 0,
              f'miko: ‹ {S} in the ribbon over the menu, no floating bar, no card')
        ib = icons.first.bounding_box(); check(ib['height'] >= 43.5 and ib['width'] >= 43.5, f'miko: ‹ {S} is at least 44 px')
        check(not errs, 'miko: no console errors: ' + '; '.join(errs[:3])); ctx.close()
        # an app held back from the ribbon ("ribbon": false in site.json) keeps the floating bar
        for f in [a['folder'] for a in json.load(open(CFG))['apps'] if a.get('ribbon') is False and a.get('folder') in ('fig', 'seventh')]:
            ctx, pg, errs = open_as(br, 'iphone', f + '/', init=flag)
            bar = pg.locator('#hh-bar'); back = bar.locator('a')
            check(bar.is_visible() and back.inner_text() == '‹ ' + S and back.get_attribute('href') == BACK(f) and card(pg).count() == 0, f'{f}: ‹ {S} at the top left, no card')
            r = [b.bounding_box() for b in bar.locator('a, button').all()]; check(all(b['height'] >= 43.5 and b['width'] >= 43.5 for b in r), f'{f}: ‹ {S} and ↻ are at least 44 px')
            if f == 'seventh':
                back.click(); pg.wait_for_timeout(500); check(pg.url == BASE + BACK(f)[3:], f'‹ {S} goes back to the list' + (' of its category' if BACK(f) != '../' else ''))
            check(not errs, f'{f}: no console errors: ' + '; '.join(errs[:3])); ctx.close()
        ctx, pg, errs = open_as(br, 'iphone', 'tig/', init="Object.defineProperty(navigator,'standalone',{get:()=>true});")
        check(pg.locator('#hh-bar').count() == 0 and pg.locator('[data-hub] a').count() == 0 and pg.locator('#ribbon .rb-back').count() == 1 and pg.locator('#ribbon .rb-row > button', has_text='↻').count() == 0,
              f'installed on its own (not from {S}): the ribbon has ‹ {S} and no ↻'); ctx.close()

        # 1.20: the site's own pages have ↻ too, only when opened from the Home Screen
        ver = json.load(open(CFG))['app'].get('version', '')
        fits = "[...document.querySelectorAll('#ribbon .rb-row>*')].every(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth})"
        for u in [''] + [h + '/' for h in HUBS[:1]]:
            who = 'front page' if not u else u
            ctx, pg, errs = open_as(br, 'iphone', u); check(not pg.locator('.rb-new').is_visible(), f'{who}: no ↻ in a browser'); ctx.close()
            ctx, pg, errs = open_as(br, 'iphone', u, init=flag); b = pg.locator('.rb-new'); bb = b.bounding_box()
            check(b.is_visible() and bb['width'] >= 43.5 and bb['height'] >= 43.5 and b.get_attribute('aria-label') == f'Get the newest version of {S}', f'{who}: ↻ from the Home Screen, 44 px, with a name')
            ok = pg.evaluate(fits); pg.screenshot(path=os.path.join(OUT, 'site-fresh-' + (u.strip('/') or 'front') + '.png'))
            pg.set_viewport_size({'width': 360, 'height': 740}); pg.wait_for_timeout(60); ok2 = pg.evaluate(fits)
            pg.set_viewport_size({'width': 320, 'height': 640}); pg.wait_for_timeout(60); check(ok and ok2 and pg.evaluate(fits), f'{who}: the bar still fits, 390, 360 and 320 px')
            pg.add_style_tag(content='#ribbon .rb-row>*{letter-spacing:.09em!important}'); wide = []
            for w in (412, 390, 375, 360, 320):
                pg.set_viewport_size({'width': w, 'height': 700}); pg.wait_for_timeout(60)
                if not pg.evaluate(fits): wide.append(w)
            check(not wide, f'{who}: it fits with a wider font too' + (f': not at {wide}' if wide else ''))
            b.click(); pg.wait_for_selector('#fresh-toast:not(:empty)')
            check(pg.locator('#fresh-toast').inner_text() == f'{S} is up to date' + (f': version {ver}.' if ver else '.'), f'{who}: ↻ reloads, then says {S} is up to date')
            ctx.set_offline(True); pg.locator('.rb-new').click(); pg.wait_for_timeout(200)
            check('offline' in pg.locator('#fresh-toast').inner_text(), f'{who}: ↻ offline says so and stays put')
            check(not errs, f'{who}: no console errors: ' + '; '.join(errs[:3])); ctx.close()

    # 1.22: on the site's own pages, each button in the bar is an icon over its word
    print("== the bar's icons")
    BAR = """[...document.querySelectorAll('#ribbon .rb-row>button:not(.rb-new)')].map(b=>{const s=b.querySelector('svg'),w=b.querySelector('.rb-w'),r=b.getBoundingClientRect(),i=s&&s.getBoundingClientRect(),t=w&&w.getBoundingClientRect();
      return{word:w?w.textContent:'',ok:!!(i&&t)&&i.width===20&&s.getAttribute('aria-hidden')==='true'&&i.bottom<=t.top&&t.height>=10&&t.bottom<=r.bottom&&t.right-t.left<=r.width&&r.width>=43.5&&r.height>=43.5&&r.left>=0&&r.right<=innerWidth}})"""
    for u in [''] + [h + '/' for h in HUBS[:1]]:
        ctx, pg, errs = open_as(br, 'iphone', u); bad = []
        words = ['Instructions'] + ([] if u else ['Saves']) + ['Credits'] + (['Share'] if json.load(open(CFG)).get('share') else [])
        for w in (320, 360, 390, 768, 1280):
            pg.set_viewport_size({'width': w, 'height': 800}); pg.wait_for_timeout(60); got = pg.evaluate(BAR)
            if [g['word'] for g in got] != words or not all(g['ok'] for g in got): bad.append((w, got))
        check(not bad, f"{'front page' if not u else u}: {', '.join(words)}: an icon over each word, 44 px, 320 to 1280 px" + (f': {bad}' if bad else '')); ctx.close()

    # 1.18: the ribbon and Share, on every page of the site
    print('== the ribbon and Share')
    C = json.load(open(CFG)) if os.path.exists(CFG) else {}
    ctx, pg, errs = open_as(br, 'android', '', init="window.__sent=[];navigator.share=async d=>{window.__sent.push(d)};")
    PAGES = [''] + [h + '/' for h in HUBS] + [a['folder'] + '/' for a in C.get('apps', []) if a.get('folder') and a.get('ribbon') is not False]
    LOGO = (C.get('app') or {}).get('logo') is True
    wrong = []; plain = []
    for u in PAGES:
        pg.goto(BASE + u + '?shared=x#k=SECRET', wait_until='domcontentloaded')
        # 1.19: the bead logo: at the left end of the front page's bar, and in the way back everywhere else
        want = [0, 0] if not LOGO else [1, 1 if (C.get('parent') or {}).get('logo') else 0] if u == '' else [0, 1]
        if [pg.locator('#ribbon .rb-row > .rb-home:first-child .rb-logo, #ribbon .rb-row > .rb-back + .rb-home .rb-logo').count(), pg.locator('#ribbon .rb-back .rb-logo').count()] != want or not pg.evaluate("[...document.querySelectorAll('#ribbon .rb-row>*')].every(e=>{const r=e.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1})"): plain.append(u or 'front page')
        btn = pg.locator('#ribbon [data-share]')
        app = next((a for a in C.get('apps', []) if a.get('folder') and a['folder'] + '/' == u), {})
        if C.get('share') is not True or app.get('share') is False:
            if btn.count(): wrong.append(u + ' has Share')
            continue
        if btn.count() != 1: wrong.append(u + ' has no Share'); continue
        sent = pg.evaluate("async()=>{document.querySelector('#ribbon [data-share]').click();await 0;return window.__sent}")
        if len(sent) != 1 or sent[0]['url'] != C['base'] + u or 'SECRET' in json.dumps(sent) or not sent[0]['title']: wrong.append(u + ' ' + json.dumps(sent))
    check(not wrong, f'{len(PAGES)} pages: Share sends the page\'s public address, never what comes after ? or #' + (': ' + '; '.join(wrong[:3]) if wrong else ''))
    check(not plain, f'{len(PAGES)} pages: ' + ('the bead logo is in its place, and' if LOGO else 'no logo, and') + ' the bar fits the phone' + (': ' + '; '.join(plain[:5]) if plain else ''))
    for a in C.get('apps', []):
        if a.get('ribbon') is False: check('id="ribbon"' not in open(os.path.join(SITE, a['folder'], 'index.html'), encoding='utf-8').read(), a['folder'] + ': held back, no ribbon')
    ctx.close()
    # 1.28.2: on an iPhone or iPad, Share opens the panel first, with Send This Link and the way to the Home Screen steps
    if C.get('share') is True and C.get('app'):
        FAKE = "window.__sent=[];navigator.share=async d=>{window.__sent.push(d)};"
        bad = []
        for u in [p for p in PAGES if not next((a for a in C.get('apps', []) if a.get('folder') and a['folder'] + '/' == p and a.get('share') is False), None)]:
            pg = None
            ctx, pg, errs = open_as(br, 'iphone-27', u, init=FAKE) if u in ('', PAGES[1], 'tig/') else (None, None, None)
            if pg is None:
                t = open(os.path.join(SITE, u, 'index.html'), encoding='utf-8').read()
                if 'class="rb-hs" hidden>' not in t or 'href="../install/">Show Me How' not in t: bad.append(u)
                continue
            pg.evaluate("document.getElementById('hh')&&document.getElementById('hh').remove()")
            pg.locator('#ribbon [data-share]').click(); pg.wait_for_timeout(100)
            b = pg.locator('#ribbon-share'); a = b.locator('.rb-hs a')
            if not (b.is_visible() and a.is_visible() and pg.evaluate('window.__sent.length') == 0): bad.append(u + ' panel')
            box = b.bounding_box()
            if box['x'] < 0 or box['x'] + box['width'] > 390.5 or any(not x['width'] or x['height'] < 43.5 for x in [e.bounding_box() for e in b.locator('.rb-b:visible, a:visible').all()]): bad.append(u + ' size')
            if u == 'tig/': pg.screenshot(path=os.path.join(OUT, 'phone-iphone-share.png'))
            b.locator('[data-by=send]').click(); pg.wait_for_timeout(100)
            s = pg.evaluate('window.__sent')
            if len(s) != 1 or s[0]['url'] != C['base'] + u or b.is_visible(): bad.append(u + ' send')
            pg.locator('#ribbon [data-share]').click(); a.click(); pg.wait_for_load_state()
            if not pg.url.split('#')[0].endswith('/install/'): bad.append(u + ' steps ' + pg.url)
            if errs: bad.append(u + ' ' + errs[0])
            ctx.close()
        check(not bad, 'iPhone: Share opens the panel, Send This Link sends the page, and Show Me How leads to the steps' + (': ' + '; '.join(bad[:4]) if bad else ''))
        ctx, pg, errs = open_as(br, 'iphone-27', 'tig/', init=FAKE + "Object.defineProperty(navigator,'standalone',{get:()=>true});")
        pg.evaluate("document.querySelector('#ribbon [data-share]').click()"); pg.wait_for_timeout(100)
        check(pg.evaluate('window.__sent.length') == 1 and not pg.locator('#ribbon-share').is_visible(), 'from the Home Screen, Share goes straight to the share sheet'); ctx.close()
    print('== Android Chrome')
    ctx, pg, errs = open_as(br, 'android', 'tig/')
    t = card(pg).inner_text(); check('Add to Home screen' in t and 'Install app' in t, 'Android steps without an install prompt')
    pg.evaluate("""()=>{const e=new Event('beforeinstallprompt');window.__asked=0;e.prompt=()=>{window.__asked++};e.userChoice=Promise.resolve({outcome:'accepted'});window.dispatchEvent(e)}""")
    pg.wait_for_timeout(100)
    btn = card(pg).locator('[data-hh="install"]'); check(btn.count() == 1 and 'Install TIG' in btn.inner_text(), 'an Install TIG button when Chrome offers to install')
    btn.click(); pg.wait_for_timeout(200)
    check(pg.evaluate('window.__asked') == 1 and card(pg).count() == 0, 'Install asks Chrome, then the card goes away')
    check(not errs, 'no console errors: ' + '; '.join(errs[:3])); ctx.close()

    print('== inside another app on Android')
    ctx, pg, errs = open_as(br, 'android-app', 'tig/')
    check('Open in Chrome' in card(pg).inner_text(), 'says to open it in Chrome'); ctx.close()

    print('== a computer')
    ctx, pg, errs = open_as(br, None, 'tig/', 1280, 900, touch=False)
    check(card(pg).count() == 0, 'no card on a computer')
    how = pg.locator('#homeHow').text_content()
    check('On a phone or tablet, open' in how and 'tig/' in how, 'On your phone gives the address to open on a phone: ' + how[:80]); ctx.close()

    print('== already on the Home Screen')
    ctx, pg, errs = open_as(br, 'iphone', 'tig/', init="Object.defineProperty(navigator,'standalone',{get:()=>true})")
    check(card(pg).count() == 0 and 'is on your Home Screen' in pg.locator('#homeHow').text_content(), 'no card, and it says it is on the Home Screen'); ctx.close()

    print('== opened as a file')
    ctx, pg, errs = open_as(br, 'iphone', 'file://' + os.path.join(SITE, 'tig', 'index.html'))
    how = pg.locator('#homeHow').text_content()
    check(card(pg).count() == 0 and 'as a file' in how and HERE_URL + 'tig/' in how, 'no card; it points to the web address'); ctx.close()

    print('== a phone\'s file preview (scripts off)')
    ctx, pg, errs = open_as(br, 'iphone', 'file://' + os.path.join(SITE, 'tig', 'index.html'), js=False)
    check(pg.is_visible('#nojsNote') and not pg.is_visible('main'), 'only the note shows, not a dead app')
    href = pg.locator('#nojsNote a').get_attribute('href'); check(href == HERE_URL + 'tig/', 'the note links to the web address: ' + str(href))
    pg.screenshot(path=os.path.join(OUT, 'phone-preview-no-scripts.png')); ctx.close()
    ctx, pg, errs = open_as(br, 'iphone', 'tig/', js=True)
    check(not pg.is_visible('#nojsNote') and pg.is_visible('main'), 'with scripts on, the note is hidden'); ctx.close()

    if 'generator' in FOLDERS:
        print('== inside another page (as in Claude or the generator preview)')
        ctx, pg, errs = open_as(br, 'iphone', 'generator/')
        fr = pg.frame_locator('#pv'); pg.wait_for_timeout(800)
        check(fr.locator('#appTitle').count() == 1 and fr.locator('#hh').count() == 0, 'no card inside the preview')
        check(card(pg).count() == 1, 'the generator page itself shows its card')
        # the generator's web folder download
        pg.locator('#hh [data-hh="later"]').click()
        with pg.expect_download() as d: pg.click('#getWeb')
        z = zipfile.ZipFile(io.BytesIO(open(d.value.path(), 'rb').read())); names = sorted(z.namelist())
        check(names == ['tig/apple-touch-icon.png', 'tig/icon-192.png', 'tig/icon-512.png', 'tig/index.html', 'tig/manifest.webmanifest', 'tig/sw.js'], 'web folder zip: ' + ', '.join(names))
        check(z.read('tig/icon-192.png')[:4] == b'\x89PNG' and b'rel="manifest"' in z.read('tig/index.html'), 'icons are PNGs and the page links its manifest')
        check(not errs, 'no console errors: ' + '; '.join(errs[:3])); ctx.close()

    print('== apps the generator didn\'t make still work with the helper added (iPhone)')
    for f in OTHERS:
        ctx, pg, errs = open_as(br, 'iphone', f + '/')
        check(card(pg).is_visible() and 'Put ' in card(pg).inner_text(), f'{f}: the Home Screen card shows')
        check(not errs, f'{f}: no console errors: ' + '; '.join(errs[:3])); ctx.close()
    br.close()
srv.shutdown()
print('\n' + ('All checks passed.' if not fails else f'{len(fails)} checks failed.')); sys.exit(1 if fails else 0)
