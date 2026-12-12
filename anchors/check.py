"""Anchor check: python3 anchors/check.py SITE_FOLDER [--candidates]

Compares each anchored app in a built site with its frozen, owner-approved references in anchors/<app>/:
  inventory.json   every heading, control and title the owner approved. Each must still be there; new ones are fine.
  <state>-<size>.png   approved screenshots. Each must still match within the tolerance in anchors.json.
                   A state with "screenshot": false checks the inventory only, for scenes that keep moving.
The loop that builds the apps may read these files but never change them: changes to anchors/ go in a pull request
of their own, which the owner reviews (the "Anchor guard" job in audit.yml enforces that).

Runs are repeatable: Math.random uses a fixed seed, time only moves when the check moves it (Playwright's fake clock,
which also drives timers and animation frames), and CSS animations are switched off.
With --candidates it writes what the site shows now to anchors/out/candidates/<app>/, in the same layout, so the owner
can look and, if they approve, copy them into anchors/<app>/ in an anchors-only pull request.
Writes anchors/out/report.json and, for each mismatch, the actual and a diff picture. Needs Python with Playwright and
Chromium, like tools/tests/phones.py. Ends with "All checks passed." or exits 1."""
import base64, functools, http.server, json, os, shutil, socketserver, sys, threading
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out')
args = [a for a in sys.argv[1:] if not a.startswith('--')]
SITE = os.path.abspath(args[0] if args else '.')
CANDIDATES = '--candidates' in sys.argv
CFG = json.load(open(os.path.join(HERE, 'anchors.json'), encoding='utf-8'))
SIZES = CFG['sizes']
TOL = CFG['tolerance']

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=SITE)); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{port}/'

# Same random numbers every run (the same generator as tools/tests/house_rules.py). Time is Playwright's fake clock:
# it starts at 2026-01-01 12:00 UTC and moves only when the check moves it, so timers and animation frames run the
# same way every time.
START = '2026-01-01T12:00:00Z'
INIT = """(() => {
  let s = 42; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
})();"""
NO_MOTION = "*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}"

# What the owner approves as "the app still has this": title, language, headings and named controls, in page order.
INVENTORY = """() => {
  const name = el => (el.getAttribute('aria-label') || (el.labels && el.labels[0] && el.labels[0].innerText) ||
    el.innerText || el.value || el.getAttribute('title') || el.getAttribute('placeholder') || el.getAttribute('alt') || '')
    .trim().replace(/\\s+/g, ' ').slice(0, 80);
  const seen = new Set(), items = [];
  const add = s => { if (!seen.has(s)) { seen.add(s); items.push(s); } };
  add('title: ' + document.title.trim());
  add('lang: ' + (document.documentElement.lang || ''));
  for (const el of document.querySelectorAll('h1,h2,h3,h4,h5,h6,[role=heading]')) { const n = name(el); if (n) add('heading: ' + n); }
  for (const el of document.querySelectorAll('button,a[href],input,select,textarea,summary,[role=button],[role=tab],[role=link],[role=checkbox],[role=switch]')) {
    if (el.type === 'hidden') continue; const n = name(el); if (!n) continue;
    const role = el.getAttribute('role') || ({A: 'link', INPUT: 'input:' + (el.type || 'text')}[el.tagName] || el.tagName.toLowerCase());
    add(role + ': ' + n);
  }
  return items;
}"""

# Pixel difference, worked out in the browser so nothing extra needs installing.
DIFF = """async ([a, b, thr]) => {
  const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  const [A, B] = await Promise.all([load(a), load(b)]);
  if (A.width !== B.width || A.height !== B.height) return {sizeA: [A.width, A.height], sizeB: [B.width, B.height]};
  const c = document.createElement('canvas'); c.width = A.width; c.height = A.height; const x = c.getContext('2d');
  x.drawImage(A, 0, 0); const da = x.getImageData(0, 0, c.width, c.height);
  x.clearRect(0, 0, c.width, c.height); x.drawImage(B, 0, 0); const db = x.getImageData(0, 0, c.width, c.height);
  const out = x.createImageData(c.width, c.height); let n = 0;
  for (let i = 0; i < da.data.length; i += 4) {
    const d = Math.max(Math.abs(da.data[i] - db.data[i]), Math.abs(da.data[i+1] - db.data[i+1]), Math.abs(da.data[i+2] - db.data[i+2]));
    const g = (da.data[i] + da.data[i+1] + da.data[i+2]) / 12 + 160;
    if (d > thr) { n++; out.data[i] = 230; out.data[i+1] = 0; out.data[i+2] = 60; } else { out.data[i] = out.data[i+1] = out.data[i+2] = g; }
    out.data[i+3] = 255;
  }
  x.putImageData(out, 0, 0);
  return {changed: n, total: c.width * c.height, diff: c.toDataURL('image/png')};
}"""

def settle(page):
    # Real time passes but the fake clock stands still: pictures decode and events land before the game moves on.
    page.wait_for_timeout(120)

def run_steps(page, steps):
    for st in steps:
        settle(page)
        if 'click' in st:
            page.get_by_role(st.get('role', 'button'), name=st['click'], exact=st.get('exact', False)).first.click()
        elif 'press' in st:
            page.keyboard.press(st['press'])
        settle(page)
        page.clock.run_for(st.get('wait', 150))

def b64(path): return 'data:image/png;base64,' + base64.b64encode(open(path, 'rb').read()).decode()

def capture(browser, folder, state, size, dest):
    w, h = SIZES[size]
    ctx = browser.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, color_scheme='light',
                              reduced_motion='reduce', locale='en-US', timezone_id='UTC', service_workers='block')
    ctx.add_init_script(INIT)
    page = ctx.new_page()
    page.clock.install(time=START)
    page.clock.pause_at(START)
    page.goto(BASE + folder + '/', wait_until='load')
    page.add_style_tag(content=NO_MOTION)
    page.evaluate('document.fonts.ready')
    settle(page)
    page.clock.run_for(300)
    run_steps(page, state.get('steps', []))
    page.mouse.move(0, 0)
    settle(page)
    inv = page.evaluate(INVENTORY)
    if dest:
        page.screenshot(path=dest, full_page=False)
    ctx.close()
    return inv

def compare(page, ref, actual):
    r = page.evaluate(DIFF, [b64(ref), b64(actual), TOL['channel']])
    if 'sizeA' in r: return None, r
    return r['changed'] / r['total'], r

failures, report = [], []
if os.path.isdir(OUT): shutil.rmtree(OUT)
os.makedirs(OUT)
with sync_playwright() as p:
    browser = p.chromium.launch()
    scratch = browser.new_page()   # a blank page that does the pixel sums
    for folder, spec in CFG['apps'].items():
        print(f'{folder}:')
        ref_dir = os.path.join(HERE, folder)
        cand_dir = os.path.join(OUT, 'candidates', folder)
        inv_path = os.path.join(ref_dir, 'inventory.json')
        approved = json.load(open(inv_path, encoding='utf-8')) if os.path.exists(inv_path) else {}
        found_inv = {}
        for state in spec['states']:
            shoot = state.get('screenshot', True)
            for size in SIZES:
                shot = f"{state['name']}-{size}.png"
                actual = os.path.join(OUT, folder, shot); os.makedirs(os.path.dirname(actual), exist_ok=True)
                inv = capture(browser, folder, state, size, actual if shoot else None)
                bucket = found_inv.setdefault(state['name'], [])
                bucket.extend(i for i in inv if i not in bucket)
                if not shoot: continue
                if CANDIDATES:
                    os.makedirs(cand_dir, exist_ok=True); shutil.copy(actual, os.path.join(cand_dir, shot))
                ref = os.path.join(ref_dir, shot)
                if not os.path.exists(ref):
                    print(f'  FAIL   {shot}: no approved screenshot yet'); failures.append(f'{folder} {shot}: missing')
                    report.append({'app': folder, 'check': shot, 'status': 'FAIL', 'why': 'missing'}); continue
                frac, r = compare(scratch, ref, actual)
                retried = False
                if frac is None or frac > TOL['pixels']:
                    # One fresh retry. A real change fails both times; a passing retry is reported, so flakiness shows.
                    retried = True
                    capture(browser, folder, state, size, actual)
                    frac, r = compare(scratch, ref, actual)
                if frac is None:
                    print(f"  FAIL   {shot}: size {r['sizeB']} differs from approved {r['sizeA']}"); failures.append(f'{folder} {shot}: size')
                    report.append({'app': folder, 'check': shot, 'status': 'FAIL', 'why': 'size'}); continue
                ok = frac <= TOL['pixels']
                status = ('ok' if not retried else 'ok*') if ok else 'FAIL'
                print(f"  {status:<6} {shot}: {frac:.3%} of pixels differ (limit {TOL['pixels']:.3%})" + (' on the retry' if retried else ''))
                report.append({'app': folder, 'check': shot, 'status': status, 'changed': frac, 'retried': retried})
                if not ok:
                    failures.append(f'{folder} {shot}: {frac:.3%} changed')
                    open(actual[:-4] + '-diff.png', 'wb').write(base64.b64decode(r['diff'].split(',', 1)[1]))
        if CANDIDATES:
            os.makedirs(cand_dir, exist_ok=True)
            json.dump(found_inv, open(os.path.join(cand_dir, 'inventory.json'), 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
        if not approved:
            print('  FAIL   inventory: no approved inventory yet'); failures.append(f'{folder} inventory: missing'); continue
        for state, items in approved.items():
            missing = [i for i in items if i not in found_inv.get(state, [])]
            added = [i for i in found_inv.get(state, []) if i not in items]
            print(f"  {'ok' if not missing else 'FAIL':<6} inventory {state}: {len(items) - len(missing)} of {len(items)} approved items present"
                  + (f', {len(added)} new' if added else ''))
            for m in missing[:10]: print('           - missing ' + m)
            if len(missing) > 10: print(f'           ... and {len(missing) - 10} more')
            report.append({'app': folder, 'check': f'inventory {state}', 'status': 'FAIL' if missing else 'ok', 'missing': missing, 'new': added})
            if missing: failures.append(f'{folder} inventory {state}: {len(missing)} missing')
    browser.close()
srv.shutdown()
json.dump({'failures': failures, 'results': report}, open(os.path.join(OUT, 'report.json'), 'w', encoding='utf-8'), indent=1)
if any(r['status'] == 'ok*' for r in report):
    print('\n* passed only on a fresh retry: the scene is not fully repeatable yet (see anchors/README.md).')
if failures:
    print(f'\n{len(failures)} anchor check(s) failed. Approved references are in anchors/<app>/; what the site shows now is in anchors/out/.')
    print('If the change is intended, the owner approves new references in a pull request that changes only anchors/ (see anchors/README.md).')
    sys.exit(1)
print('\nAll checks passed.')
