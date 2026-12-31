"""Checks for the presets (1.27, Kit request 13): python3 tests/presets.py (after node build.js; needs Node, and Playwright with Chromium).
Each preset makes an app that opens clean at phone and computer sizes, in light and dark; the live example plays a whole game in a
room, with a reload and a drop-out; the over-days example plays on one device and through a pretend Google Sheet; and the page
starts from each preset, switches Playing Together, and keeps a game's own code.
    RELAY=ws://127.0.0.1:8787 python3 tests/presets.py     plays the room through a relay running here (see tests/rooms.py)"""
import functools, http.server, json, os, pathlib, re, subprocess, tempfile, threading, time, urllib.parse
from playwright.sync_api import sync_playwright

KIT = pathlib.Path(__file__).resolve().parent.parent
TMP = pathlib.Path(tempfile.mkdtemp())
RELAY, PORT = os.environ.get('RELAY', ''), int(os.environ.get('PORT', '8900'))
SHOTS = os.environ.get('SHOTS')
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', PORT), functools.partial(Quiet, directory=str(TMP)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{PORT}/'
fails = []
def check(ok, what):
    print(('ok ' if ok else 'FAIL ') + what)
    if not ok: fails.append(what)
def node(*a): return subprocess.run(['node', str(KIT / 'cli.js'), *a], capture_output=True, text=True, cwd=KIT)

IDS = ['one', 'live', 'days', 'picture', 'plain']
listed = node('presets').stdout
check([l.split()[0] for l in listed.splitlines()] == IDS, 'cli.js presets lists the five')
r = node('new', '--preset', 'nope', str(TMP / 'x.html')); check(r.returncode and 'There is no preset' in r.stderr and not (TMP / 'x.html').exists(), 'an unknown preset stops with a plain message')
for i in IDS: check(node('new', '--preset', i, str(TMP / f'{i}.html')).returncode == 0, f'cli.js makes {i}')
LIVE = (TMP / 'live.html').read_text(); SHARED = 'wss://manifest-rooms.'
check(LIVE.count(SHARED) > 0, 'a live game carries the shared relay')
if not RELAY:   # the shared relay takes only the real site, so here the room runs between tabs
    (TMP / 'live.html').write_text(re.sub(r'wss://manifest-rooms\.[a-z0-9.-]+', '', LIVE))
if RELAY:
    s = json.loads(node('presets', 'live').stdout); s['rooms'] = {'max': 12, 'relay': RELAY}; (TMP / 'live.json').write_text(json.dumps(s)); node('new', str(TMP / 'live.json'), str(TMP / 'live.html'))
HAS = {i: (TMP / f'{i}.html').read_text() for i in IDS}
check(['const ROOMS=' in HAS[i] for i in IDS] == [False, True, False, False, False] and ['const KEEPER=' in HAS[i] for i in IDS] == [False, False, True, False, False], 'each game carries only the add-on it needs')

errors = []
def page(ctx, **k):
    p = ctx.new_page(); p.set_default_timeout(8000); p.on('pageerror', lambda e: errors.append(str(e))); p.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None); return p
def tap(p, words): p.locator('#panel button', has_text=words).first.click()
def board(p): return p.inner_text('#panel')
def wait(p, words): p.wait_for_function('w=>document.querySelector("#panel").innerText.includes(w)', arg=words, timeout=8000)
def shot(p, n):
    if SHOTS: p.screenshot(path=f'{SHOTS}/{n}.png')
SMALL = "[...document.querySelectorAll('#panel button,#panel input:not([type=radio]),#panel summary,.pick')].filter(e=>e.offsetParent&&e.getBoundingClientRect().height<44).map(e=>e.outerHTML.slice(0,80))"
WIDE = "[...document.querySelectorAll('#panel *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).map(e=>e.outerHTML.slice(0,80))"
NAMED = "[...document.querySelectorAll('#panel input')].filter(e=>!(e.labels&&e.labels.length)).length"
def fits(p, where):
    a, b, c = p.evaluate(SMALL), p.evaluate(WIDE) or p.evaluate("(e=>e.scrollWidth>e.clientWidth?['scrolls sideways']:[])(document.querySelector('#panel'))"), p.evaluate(NAMED); check(not a and not b and not c, f'{where}: fits 380 px, 44 px targets, labelled boxes {a or ""}{b or ""}')

def pics(p, name):
    how = p.locator('#panel details', has_text='How to Play').first; p.wait_for_timeout(200)
    if how.get_attribute('open') is None: how.locator('summary').first.click(); p.wait_for_timeout(200)
    check(how.locator('.pk-pic').count() == 4 and how.locator('.pk-words').count() == 1, f'{name}: How to Play is four pictures, with the words under them'); fits(p, f'{name}, How to Play'); shot(p, f'{name}-how')

with sync_playwright() as pw:
    br = pw.chromium.launch()
    for i in IDS:
        for w, h in ((380, 800), (1280, 900)):
            for dark in ('light', 'dark'):
                c = br.new_context(viewport={'width': w, 'height': h}, color_scheme=dark, has_touch=w < 500); p = page(c); reqs = []
                p.on('request', lambda q: reqs.append(q.url)); errors.clear(); p.goto(BASE + i + '.html'); p.wait_for_timeout(250)
                bad = [e for e in errors if 'favicon' not in e and '404' not in e]; out = [u for u in reqs if not u.startswith((BASE, 'data:', 'blob:'))]
                check(not bad and not out and p.evaluate('document.documentElement.scrollWidth<=innerWidth'), f'{i} opens clean at {w} px, {dark} {bad or ""}{out or ""}'); c.close()
    errors.clear()

    # ---------- live: around one device, then a room ----------
    c = br.new_context(viewport={'width': 380, 'height': 800}, has_touch=True); h = page(c); nets = []
    h.on('websocket', lambda s: nets.append(s.url)); h.on('request', lambda q: nets.append(q.url) if not q.url.startswith(BASE) else None)
    h.goto(BASE + 'live.html'); pics(h, 'live'); tap(h, 'Play'); fits(h, 'live, start'); shot(h, 'live-start'); tap(h, 'Play on This Device')
    for n in range(7): tap(h, '+3')
    check('Player 1 wins!' in board(h), 'one device: a whole game'); tap(h, 'Play Again'); check('0 of 21' in board(h) and 'Player 2, it' in board(h), 'one device: play again, the next player starts')
    check(not nets, 'one device never touches the network')
    tap(h, 'Stop'); tap(h, 'Open a Room'); check('What a room sends' in board(h) and not nets, 'the notice shows before anything is sent'); fits(h, 'live, open a room'); shot(h, 'live-open')
    h.press('#nick', 'Enter'); check('Type a nickname first' in board(h), 'a room needs a nickname')
    h.fill('#nick', '<b>Ann</b>'); h.press('#nick', 'Enter'); wait(h, 'Waiting for a second'); code = h.evaluate("document.querySelector('#panel h2').textContent.split(' ')[1]"); check(len(code) == 5, 'the host sees a 5-letter code')
    check(h.locator('#panel .who b').count() == 0, 'a nickname with tags in it shows as words')
    g = page(c); g.goto(BASE + 'live.html#room=' + code); tap(g, 'Join Room'); check(g.input_value('#code') == code, 'an invite link fills in the code'); fits(g, 'live, join')
    g.fill('#nick', 'Bob'); tap(g, 'Join'); wait(g, 'Waiting for'); wait(h, 'Bob joined'); check('it’s your turn' in board(h), 'a player joins, and the host starts')
    tap(h, '+3'); wait(g, 'Bob, it’s your turn'); check('3 of 21' in board(g) and h.locator('#panel .adds').count() == 0, 'a move reaches the other device, and turns pass')
    fits(g, 'live, board'); shot(g, 'live-board')
    before = h.evaluate('__gamecore.hash()'); g.evaluate("()=>{}")
    tap(g, '+2'); wait(h, '5 of 21'); check(h.evaluate('__gamecore.hash()') != before, 'the host takes the player’s move')
    g.reload(); wait(g, 'Go Back to Room') ; tap(g, 'Go Back'); wait(g, '5 of 21'); check(board(h).count('Bob') >= 1 and 'Bob 2' not in board(h), 'a player reloads and gets the same seat')
    h.reload(); wait(h, 'Go Back to Room'); tap(h, 'Go Back'); wait(h, '5 of 21'); tap(h, '+3'); wait(g, '8 of 21'); check(True, 'the host reloads and the game goes on')
    g.close(); wait(h, '(away)'); tap(h, 'Skip Bob'); check('Bob was skipped' in board(h), 'a player who drops out can be skipped')
    if RELAY: check(nets and all(u.startswith(RELAY) for u in nets), 'only the relay is contacted')
    g = page(c); g.goto(BASE + 'live.html'); tap(g, 'Play'); tap(g, 'Join a Room'); g.fill('#code', 'BCDFG' if code != 'BCDFG' else 'CDFGH'); g.fill('#nick', 'Cy'); tap(g, 'Join'); wait(g, 'No room has that code'); check('Play on This Device' in board(g), 'a wrong code says so, and offers one device')
    tap(g, 'Join a Room'); g.fill('#code', code.lower()); tap(g, 'Join'); wait(g, 'Cy'); wait(h, 'Cy joined'); tap(h, 'Close the Room'); wait(g, 'closed the room'); check(True, 'closing the room tells everyone')
    c.close()

    # ---------- over days: one device ----------
    c = br.new_context(viewport={'width': 380, 'height': 800}, has_touch=True); p = page(c); nets = []; p.on('request', lambda q: nets.append(q.url) if not q.url.startswith(BASE) else None)
    p.goto(BASE + 'days.html'); pics(p, 'days'); tap(p, 'Play'); fits(p, 'days, start'); tap(p, 'Start a Family'); fits(p, 'days, new family'); shot(p, 'days-new')
    p.fill('#fam', 'The Oaks'); p.fill('#nick', 'Ann'); tap(p, 'Next'); check('on this device only' in board(p), 'the keeper sees where the moves go'); tap(p, 'I Promise'); wait(p, 'Waiting for a second')
    tap(p, 'Add a Player Here'); p.fill('#nick', 'Bob'); tap(p, 'Add'); wait(p, 'Ann, it’s your turn')
    for n in range(3): tap(p, '+3'); wait(p, f'{3*n+3} of 21')
    shot(p, 'days-board'); fits(p, 'days, board'); p.reload(); tap(p, 'Play'); wait(p, '9 of 21'); check('Bob, it’s your turn' in board(p), 'days: the game is there after a reload'); check(not nets, 'days on one device never touches the network')
    raw = p.evaluate("JSON.stringify(Object.keys(localStorage).filter(k=>k.includes('ev:')).map(k=>localStorage[k]))"); check('Ann' not in raw, 'the moves are kept locked')
    tap(p, 'Leave'); p.locator('#panel button', has_text='Leave').last.click(); wait(p, 'Start a Family'); check(p.evaluate("!Object.keys(localStorage).some(k=>/ev:|fam$/.test(k))"), 'leaving forgets the family'); c.close()

    # ---------- over days: two devices and a pretend Google Sheet ----------
    rows, down = [], [False]; URL = 'https://script.google.com/macros/s/PRETEND/exec'
    def sheet(route):
        q = route.request
        if down[0]: return route.abort()
        if q.method == 'POST': b = json.loads(q.post_data); rows.append([len(rows) + 1, b['f'], b['b'], int(time.time() * 1000)]); o = {'ok': True, 'app': 'days', 'seq': len(rows)}
        else:
            a = urllib.parse.parse_qs(urllib.parse.urlparse(q.url).query); o = {'ok': True, 'app': 'days', 'rows': [[r[0], r[2], r[3]] for r in rows if r[1] == a['f'][0] and r[0] > int(a['since'][0])]}
        route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps(o))
    def device():
        c = br.new_context(viewport={'width': 380, 'height': 800}, has_touch=True); c.route('https://script.google.com/**', sheet); return page(c)
    a, b = device(), device()
    a.goto(BASE + 'days.html'); tap(a, 'Play'); tap(a, 'Start a Family'); a.fill('#fam', 'The Oaks'); a.fill('#nick', 'Ann'); a.check('input[value=sheet]'); tap(a, 'Next'); fits(a, 'days, Sheet steps'); shot(a, 'days-sheet')
    a.fill('#url', 'https://example.com/exec'); tap(a, 'Check It'); check('doesn’t look like' in board(a), 'another address is refused')
    a.fill('#url', URL); tap(a, 'Check It'); wait(a, 'Promise'); tap(a, 'I Promise'); wait(a, 'Waiting for a second')
    a.evaluate("navigator.clipboard.writeText=t=>{window.LINK=t;return Promise.resolve()}"); tap(a, 'Copy the Invite Link'); a.wait_for_function('window.LINK'); link = a.evaluate('LINK')
    b.goto(link); tap(b, 'Play'); wait(b, 'Join The Oaks'); n = len(rows); check('What this sends' in board(b) and 'script.google.com' in board(b) and n == 1, 'a player sees what goes where before anything is sent'); fits(b, 'days, join'); shot(b, 'days-join')
    b.fill('#nick', 'Bob'); tap(b, 'Join, but'); wait(b, 'Waiting for Ann'); tap(a, 'Check for New Moves'); wait(a, 'Ann, it’s your turn'); check('Bob would rather' in board(a), 'the family sees who would rather it were kept elsewhere')
    tap(a, '+2'); wait(a, '2 of 21'); tap(b, 'Check for New Moves'); wait(b, 'Bob, it’s your turn'); down[0] = True; tap(b, '+3'); wait(b, 'can’t be reached'); check('2 of 21' in board(b), 'with the Sheet out of reach, nothing is lost and it says so')
    down[0] = False; tap(b, '+3'); wait(b, '5 of 21'); tap(a, 'Check for New Moves'); wait(a, '5 of 21'); check(all('Bob' not in r[2] for r in rows), 'the Sheet holds only locked rows')
    a.reload(); tap(a, 'Play'); wait(a, '5 of 21'); check(True, 'a family on a Sheet opens again after a reload')
    allowed = [e for e in errors if 'ERR_FAILED' not in e and 'favicon' not in e and '404' not in e]; check(not allowed, f'no errors while playing {allowed or ""}'); errors.clear()

    # ---------- the blank starter, and a finger on the page's preview (1.27.1) ----------
    c = br.new_context(viewport={'width': 412, 'height': 839}, has_touch=True, is_mobile=True, permissions=['clipboard-read', 'clipboard-write']); p = page(c); p.goto(BASE + 'one.html'); check('A blank starter, not a game yet' in board(p), 'the blank starter says so on its menu'); fits(p, 'one, menu'); shot(p, 'one-menu')
    tap(p, 'Play'); p.wait_for_timeout(300); shot(p, 'one-play'); p.locator('#bP').tap(); tap(p, 'Menu'); wait(p, 'New Game'); check(True, 'Pause, then Menu, goes back')
    ver = json.loads(subprocess.run(['node', '-p', 'JSON.stringify(require("./generate.js").GEN_VERSION)'], cwd=KIT, capture_output=True, text=True).stdout)
    (TMP / 'page.html').write_text((KIT / 'dist' / f'manifest-{ver}.html').read_text()); p.goto(BASE + 'page.html'); p.wait_for_timeout(700); cdp = c.new_cdp_session(p); fr = p.frame_locator('#pv')
    def swipe():
        p.evaluate("document.querySelector('#pv').scrollIntoView({block:'center'})"); p.wait_for_timeout(200); y0 = p.evaluate('scrollY'); send = lambda t, y=None: cdp.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': [] if y is None else [{'x': 206, 'y': y}]})
        send('touchStart', 600)
        for k in range(1, 16): send('touchMove', 600 - k * 25); p.wait_for_timeout(16)
        send('touchEnd'); p.wait_for_timeout(500); return p.evaluate('scrollY') - y0
    for i in ('one', 'live', 'days', 'picture'):
        p.locator(f'[data-preset={i}]').tap(); p.wait_for_timeout(700); d = swipe(); check(d > 200, f'page, {i}: a swipe on the preview scrolls the page ({d:.0f} px)')
        check(p.is_visible('#nextBox') == (i != 'picture'), f'page, {i}: what comes next shows for a new game only')
    p.locator('[data-preset=one]').tap(); p.wait_for_timeout(700); check('blank starter' in p.inner_text('#nextMsg'), 'page: One Device says it is blank')
    p.locator('#nextBox').scroll_into_view_if_needed(); shot(p, 'page-next'); p.locator('#copyBrief2').tap(); p.wait_for_timeout(200); check(p.inner_text('#briefMsg2') == 'Copied.' and p.evaluate('navigator.clipboard.readText()') == p.input_value('#briefText'), 'page: the build brief copies from the steps')
    p.locator('#pvTry').tap(); p.wait_for_timeout(200); fr.locator('#panel button', has_text='Play').first.tap(); fr.locator('#bP').wait_for(timeout=4000); check(p.is_visible('#pvStop'), 'page: a tap turns the preview on, and Play works'); shot(p, 'page-try')
    p.locator('#pvStop').tap(); d = swipe(); check(d > 200 and p.is_visible('#pvTry'), 'page: Done Trying lets the page scroll again'); c.close()
    c = br.new_context(viewport={'width': 1280, 'height': 900}); p = page(c); p.goto(BASE + 'page.html'); p.wait_for_timeout(500); check(not p.is_visible('#pvTry') and not p.is_visible('#pvStop'), 'page: with a mouse there is no cover'); c.close()

    # ---------- the page ----------
    ver = json.loads(subprocess.run(['node', '-p', 'JSON.stringify(require("./generate.js").GEN_VERSION)'], cwd=KIT, capture_output=True, text=True).stdout)
    c = br.new_context(viewport={'width': 380, 'height': 800}, has_touch=True, accept_downloads=True); p = page(c); p.goto((KIT / 'dist' / f'manifest-{ver}.html').as_uri()); p.wait_for_timeout(800); shot(p, 'page')
    check(p.locator('[data-preset]').count() == 5 and p.evaluate("[...document.querySelectorAll('[data-preset]')].every(e=>e.getBoundingClientRect().height>=44)") and p.evaluate('document.documentElement.scrollWidth<=innerWidth'), 'the page lists the five presets, and fits a phone')
    fr = p.frame_locator('#pv')
    for i, words in (('one', 'New Game'), ('live', 'New Live Game'), ('days', 'New Family Game'), ('picture', 'New Image Generator'), ('plain', 'New App')):
        p.click(f'[data-preset={i}]'); fr.locator('h1', has_text=words).first.wait_for(timeout=8000); check(p.is_visible('#gameBox') == (i in IDS[:3]) and p.is_visible('[data-ui=gColours]') == (i == 'picture'), f'page: {i} starts, with its own sections')
    pressed = lambda: p.evaluate("[...document.querySelectorAll('[data-tog]')].filter(b=>b.getAttribute('aria-pressed')==='true').map(b=>b.dataset.tog).join()")
    p.click('[data-preset=one]'); p.wait_for_timeout(600); check(pressed() == 'one', 'Playing Together shows One device')
    def spec(): 
        with p.expect_download() as d: p.click('#getSpec')
        return json.load(open(d.value.path()))
    p.click('[data-tog=live]'); p.wait_for_timeout(600); s = spec(); check(s.get('rooms') and not s.get('keeper') and pressed() == 'live', 'switching to Live turns rooms on')
    p.click('[data-tog=days]'); p.wait_for_timeout(600); s = spec(); check(s.get('keeper') and not s.get('rooms'), 'switching to Over days turns the store on, and rooms off')
    p.reload(); p.wait_for_timeout(900); check(pressed() == 'days', 'the choice is there after a reload')
    own = TMP / 'own.html'; own.write_text(HAS['live'].replace('const GOAL=21', 'const GOAL=22')); p.set_input_files('#appIn', str(own)); p.wait_for_timeout(900); check(pressed() == 'live' and 'stays as it is' in p.inner_text('#togetherMsg'), 'a live game opens as live')
    p.click('[data-tog=one]'); p.wait_for_timeout(600); check('uses live rooms' in p.inner_text('#pvMsg'), 'turning off an add-on the game’s code uses says so')
    errors[:] = [e for e in errors if e != 'ROOMS is not defined']   # expected: that is what the note warns about
    p.click('[data-tog=live]'); p.wait_for_timeout(600)
    with p.expect_download() as d: p.click('#getApp')
    t = open(d.value.path()).read(); check('const GOAL=22' in t and 'const ROOMS=' in t and 'uses live rooms' not in p.inner_text('#pvMsg'), 'a game’s own code is kept')
    bad = [e for e in errors if 'serviceWorker' not in e]; check(not bad, f'page: no errors {bad or ""}')
    br.close()
print('All checks passed.' if not fails else f'{len(fails)} failed: ' + '; '.join(fails)); raise SystemExit(bool(fails))
