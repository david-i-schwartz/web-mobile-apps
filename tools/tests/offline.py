"""Offline checks: python3 tests/offline.py SITE_FOLDER [another SITE_FOLDER on the same address ...]  or  python3 tests/offline.py --live SITE_FOLDER
For a site with "offline" in site.json (Manifest 1.23). Opens the front page once, cuts the connection, then opens every page and app
from the saved copies. Other folders stand in for the sites named in "also". --live tests the published site instead of the folder.
Uses Playwright with Chromium, so it checks the logic, not Safari itself."""
import functools, http.server, json, os, re, shutil, sys, tempfile, threading, urllib.parse
from playwright.sync_api import sync_playwright
args = sys.argv[1:]; live = '--live' in args; args = [a for a in args if a != '--live']
SITE = os.path.abspath(args[0] if args else '.'); cfg = json.load(open(os.path.join(SITE, 'site.json'), encoding='utf-8'))
if not cfg.get('offline'): print('This site has no "offline" in site.json: nothing to check.'); sys.exit(0)
def folder(a): return a.get('folder') or a.get('code', '').lower()
own = [a for a in cfg['apps'] if not a.get('link')]; apps = [folder(a) for a in own if a.get('offline') is not False]; out = [folder(a) for a in own if a.get('offline') is False]
hubs = [c['folder'] for c in cfg.get('categories', []) if isinstance(c, dict) and c.get('folder') and os.path.isfile(os.path.join(SITE, c['folder'], 'index.html'))]
also = cfg['offline'].get('also', []) if isinstance(cfg['offline'], dict) else []
fails = []
def check(ok, what):
    print(('  ok   ' if ok else '  FAIL ') + what)
    if not ok: fails.append(what)
class Server(http.server.ThreadingHTTPServer):
    daemon_threads = True; request_queue_size = 128
    def handle_error(self, *a): pass
down, broken, hang, asked = False, None, threading.Event(), []
class Site(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        if hang.is_set(): threading.Event().wait(8); self.close_connection = True; return
        if down or (broken and broken in self.path): self.close_connection = True; self.connection.close(); return
        asked.append(self.path); super().do_GET()
path = urllib.parse.urlsplit(cfg['base']).path
if live: base, Q = cfg['base'], ''
else:
    top = tempfile.mkdtemp()
    for s in [SITE] + [os.path.abspath(a) for a in args[1:]]:
        p = urllib.parse.urlsplit(json.load(open(os.path.join(s, 'site.json'), encoding='utf-8'))['base']).path
        shutil.copytree(s, top + p, ignore=shutil.ignore_patterns('.git', 'out', 'src', 'dist'))
    site = top + path
    srv = Server(('127.0.0.1', 0), functools.partial(Site, directory=top)); threading.Thread(target=srv.serve_forever, daemon=True).start()
    base, Q = f'http://127.0.0.1:{srv.server_address[1]}{path}', '?offline'      # ?offline: the page saves itself only on https, or when asked to
READY = f'Ready offline: all {len(apps)} apps are saved'
def says(pg, text, ms=300000): pg.wait_for_function('t=>document.getElementById("offlineMsg").textContent.includes(t)', arg=text, timeout=ms)
def settled(pg): says(pg, READY); pg.wait_for_function('()=>!document.getElementById("offlineMsg").textContent.includes("Now saving")', timeout=300000)
PHONE = dict(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
with sync_playwright() as p:
    b = p.chromium.launch()
    c = b.new_context(**PHONE); pg = c.new_page(); pg.goto(base + Q); settled(pg); line = pg.inner_text('#offline'); print('  ' + line)
    check(pg.evaluate('document.documentElement.scrollWidth<=innerWidth'), 'the front page still fits the screen')
    if live or len(args) > 1:
        for s in also: check(re.search(r'and so (is|are) .*' + re.escape(s['name']), line) is not None, f'the line says {s["name"]} is saved too')
    down = True; c.set_offline(True); pg.close(); pg = c.new_page()
    errors = []; pg.on('pageerror', lambda e: errors.append(str(e)))
    def opens(url, name):
        errors.clear()
        try:
            r = pg.goto(url); pg.wait_for_timeout(150); ok = r.status == 200 and len(pg.inner_text('body')) > 60
            check(ok and not errors, f'offline: {name} opens ({pg.title()})' + (': ' + errors[0] if errors else ''))
        except Exception as e: check(False, f'offline: {name}: {str(e)[:200]}')
    for f in [''] + hubs + ['install'] + apps: opens(base + (f + '/' if f else ''), f or 'the front page')
    pg.goto(base + Q); settled(pg); check(True, 'offline: the front page still says every app is saved')
    check(pg.evaluate('''async()=>{const f=document.getElementById("found");if(f)f.hidden=false;const i=[...document.images];await Promise.all(i.map(x=>x.decode().catch(()=>0)));return i.filter(x=>!x.naturalWidth).length}''') == 0, 'offline: every app picture shows')
    pg.goto(base + apps[0]); check(pg.url.endswith(apps[0] + '/'), 'offline: an address without its last slash still opens the app')
    if hubs: pg.goto(base + hubs[0] + '/'); pg.click('a.app:not(.ext) >> nth=0'); pg.wait_for_selector('#ribbon'); check('/' + hubs[0] + '/' not in pg.url, 'offline: a category page opens an app')
    for f in out: pg.goto(base + f + '/'); check('Needs a Connection' in pg.title(), f'offline: {f}, which is left out, says it needs a connection')
    if live or len(args) > 1:
        for s in also:
            pg.goto(s['url'] if live else base[:-len(path)] + urllib.parse.urlsplit(s['url']).path); check(len(pg.inner_text('h1')) > 3, f'offline: {s["name"]} opens, never visited itself')
            hrefs = pg.evaluate('[...document.querySelectorAll("#found .app:not(.ext)")].map(a=>a.href)')
            for h in hrefs: opens(h, s['name'] + ': ' + h.rstrip('/').rsplit('/', 1)[-1])
    down = False; c.set_offline(False); c.close()
    if not live:
        last = apps[-1]
        # an app opened by itself keeps its own copy, and shows that one, not an older one kept by the site
        c = b.new_context(**PHONE); pg = c.new_page(); pg.goto(base + Q); settled(pg)
        f = os.path.join(site, last, 'index.html'); s = open(f, encoding='utf-8').read(); open(f, 'w', encoding='utf-8').write(s.replace('<title>', '<meta name="newer"><title>', 1))
        pg.goto(base + last + '/'); pg.evaluate('async()=>{await navigator.serviceWorker.register("sw.js");await navigator.serviceWorker.ready}')
        down = True; c.set_offline(True); pg.goto(base + last + '/'); check(pg.locator('meta[name=newer]').count() == 1, 'an app opened since then shows its own newer copy'); down = False; c.set_offline(False); c.close()
        open(f, 'w', encoding='utf-8').write(s)
        # a download that fails part way never says ready; a file that isn't the listed version is refused; the next visit finishes it
        broken = last + '/?v='; c = b.new_context(**PHONE); pg = c.new_page(); pg.goto(base + Q)
        says(pg, f'Not ready offline yet: {len(apps) - 1} of {len(apps)}'); check(True, 'a broken download says it is not ready'); broken = None
        open(f, 'w', encoding='utf-8').write(s + ' '); pg.reload(); pg.wait_for_timeout(300); says(pg, 'Not ready offline yet'); check(True, 'a file that is not the listed version is refused')
        open(f, 'w', encoding='utf-8').write(s); pg.reload(); settled(pg); check(True, 'the next visit finishes it')
        # a very weak signal: connected, but nothing answers
        hang.set(); pg2 = c.new_page(); pg2.goto(base + apps[1] + '/', timeout=7500); check(len(pg2.title()) > 0, 'a signal that never answers: the saved app opens'); hang.clear(); pg2.close()
        # a new version of one app: only that app is fetched again, and the old copy goes
        import hashlib
        t = s.replace('<title>', '<meta name="newer"><title>', 1); open(f, 'w', encoding='utf-8').write(t); w = os.path.join(site, 'sw.js'); k = open(w, encoding='utf-8').read()
        k2 = re.sub(r'("\./' + re.escape(last) + r'/": ")[0-9a-f]+', lambda m: m[1] + hashlib.sha256(t.encode()).hexdigest()[:12], k); open(w, 'w', encoding='utf-8').write(k2); check(k != k2, 'the test made a new version')
        asked.clear(); pg.goto(base + Q); settled(pg); pg.wait_for_timeout(500); got = [a for a in asked if '?v=' in a]
        check(len(got) == 1 and '/' + last + '/' in got[0], 'a new version fetches only what changed: ' + ', '.join(got[:4]))
        n = pg.evaluate('async()=>{for(const k of await caches.keys())if(k.endsWith("-offline")&&(await (await caches.open(k)).match("' + base + '",{ignoreSearch:true})))return (await (await caches.open(k)).keys()).length}'); check(n == len(re.findall(r'^ "\./', k, re.M)), f'the old copy is gone ({n} files kept)')
        down = True; c.set_offline(True); pg.goto(base + last + '/'); check(pg.locator('meta[name=newer]').count() == 1, 'offline, the new version opens'); down = False; c.close()
        # Data Saver: nothing is fetched until the button is pressed
        c = b.new_context(**PHONE); c.add_init_script('Object.defineProperty(navigator,"connection",{value:{saveData:true}})'); pg = c.new_page(); asked.clear(); pg.goto(base + Q); says(pg, 'Data Saver is on'); pg.wait_for_timeout(400)
        check(not [a for a in asked if '?v=' in a], 'with Data Saver on, nothing is saved before asking'); pg.click('#offlineBtn'); settled(pg); check(not pg.is_visible('#offlineBtn'), 'its button saves everything'); c.close()
    b.close()
print('All checks passed.' if not fails else f'{len(fails)} FAILED'); sys.exit(bool(fails))
