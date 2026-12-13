"""Replay check: python3 play/replay.py SITE_FOLDER [RUN.json ...]

Plays back recorded game runs (play/*.json) in a real browser and checks they still end the same way. A run is just a
list of keys and the game times they were pressed, recorded once by an AI player (play/explore_turkey.py).
Replaying needs no AI and makes no decisions, so it is a plain deterministic test:
  - the game ends the way it did when recorded (for example: Forest 1 crossed, the win screen shown);
  - the game state matches the recording at every checkpoint (every 5 s of game time), so any change in how the game
    plays shows up, with the first moment it differed;
  - no errors appear in the console.
Runs are repeatable without changing the game: Math.random uses a fixed seed (as in tools/tests/house_rules.py and
anchors/check.py), and the game's animation frames run only when the replay asks, 60 to a second of game time, each
with an exact time stamp, so every run sees exactly the same frames. Saved data starts empty, so the game starts at Forest 1.
Ends with "All checks passed." or exits 1. Needs Python with Playwright and Chromium, like tools/tests/phones.py."""
import functools, glob, http.server, json, os, socketserver, sys, threading

HERE = os.path.dirname(os.path.abspath(__file__))
STEP_MS = 50                       # the replay moves game time in steps this long; keys land between steps
FRAMES_PER_STEP = 3                # 60 frames a second
CHECK_EVERY_MS = 5000
SIZES = {'phone': (390, 844), 'desktop': (1280, 800)}
INIT = """(() => {
  let s = 42; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  // Game time: animation frames run only when the replay asks, each at an exact time stamp, so every run sees the
  // same frames with the same gaps. The wall clock starts at 2026-01-01 12:00 UTC and moves with game time.
  let vt = 0, id = 0, q = new Map();
  window.requestAnimationFrame = cb => { q.set(++id, cb); return id; };
  window.cancelAnimationFrame = i => { q.delete(i); };
  performance.now = () => vt;
  const T = 1767268800000, D = Date;
  window.Date = class extends D { constructor(...a) { super(...(a.length ? a : [T + vt])); } static now() { return T + vt; } };
  window.__frames = (n, ms) => { for (let i = 0; i < n; i++) { vt += ms; const due = [...q.values()]; q.clear(); for (const cb of due) cb(vt); } return vt; };
})();"""
# A small fingerprint of the game, read through the game's own test hook (window.__turkey). Rounded, so it compares
# what the player would notice, not floating-point noise.
FINGERPRINT = """() => { const G = window.__turkey.G;
  return { state: G.state, level: G.level, lane: G.lane, dist: Math.round(G.dist), gap: Math.round(G.gap),
    slips: G.slips, seeds: G.seedsRun, eggs: G.eggs.length, obstacles: G.obs.length, hit: G.obs.filter(o => o.hit).length }; }"""

_server = {}
def serve(site):
    if site not in _server:
        class Quiet(http.server.SimpleHTTPRequestHandler):
            def log_message(self, *a): pass
        srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=site))
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        _server[site] = f'http://127.0.0.1:{srv.server_address[1]}/'
    return _server[site]

class Session:
    """One fresh browser page on an app, with the fixed seed and game time under control, ready to record or replay keys."""
    def __init__(self, browser, site, app, size):
        w, h = SIZES[size]
        self.ctx = browser.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, color_scheme='light',
                                       reduced_motion='no-preference', locale='en-US', timezone_id='UTC', service_workers='block')
        self.ctx.add_init_script(INIT)
        self.page = self.ctx.new_page()
        self.errors = []
        self.page.on('console', lambda m: m.type == 'error' and self.errors.append(m.text))
        self.page.on('pageerror', lambda e: self.errors.append(str(e)))
        self.page.goto(serve(site) + app + '/', wait_until='load')
        self.page.evaluate('document.fonts.ready')
        self.settle(); self.frames(18); self.settle()
        self.t = 0; self.inputs = []; self.checkpoints = []
    def settle(self):
        self.page.wait_for_timeout(100)    # real time passes, game time doesn't: events and pictures land first
    def start_play(self):
        self.page.get_by_role('button', name='Play', exact=True).first.click()
        self.settle()
    def frames(self, n):
        self.page.evaluate('n => window.__frames(n, %r)' % (STEP_MS / FRAMES_PER_STEP), n)
    def press(self, key):
        self.page.keyboard.press(key); self.inputs.append([self.t, key])
    def step(self):
        self.frames(FRAMES_PER_STEP); self.t += STEP_MS
        if self.t % CHECK_EVERY_MS == 0: self.checkpoints.append([self.t, self.page.evaluate(FINGERPRINT)])
    def finish(self):
        """Let the end screen arrive, then note what it says."""
        for _ in range(60): self.step()
        self.settle()
    def summary(self):
        fp = self.page.evaluate(FINGERPRINT)
        heading = self.page.evaluate("() => { const h = document.querySelector('#pt'); return h && h.checkVisibility() ? h.textContent.trim() : ''; }")
        return {'end': fp, 'screen': heading, 'checkpoints': self.checkpoints}
    def close(self): self.ctx.close()

def replay(browser, site, run):
    sess = Session(browser, site, run['app'], run['size'])
    assert run['step_ms'] == STEP_MS, 'recorded with a different step'
    sess.start_play()
    keys = list(run['inputs'])
    # press each key at its recorded moment, up to the moment the recorded run ended (won or caught)
    while sess.t < run['end_t']:
        while keys and keys[0][0] == sess.t: sess.press(keys.pop(0)[1])
        sess.step()
    sess.finish()
    got = sess.summary(); errors = sess.errors[:]; sess.close()
    return got, errors

def main():
    from playwright.sync_api import sync_playwright
    args = sys.argv[1:]
    site = os.path.abspath(args[0] if args else '.')
    runs = args[1:] or sorted(glob.glob(os.path.join(HERE, '*.json')))
    failures = 0
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for path in runs:
            run = json.load(open(path, encoding='utf-8')); want = run['expect']
            name = os.path.basename(path)
            print(f"{name}: {run['app']}, {len(run['inputs'])} keys over {run['end_t'] / 1000:.1f} s of game time")
            got, errors = replay(browser, site, run)
            ok_end = got['end'] == want['end']
            print(f"  {'ok' if ok_end else 'FAIL':<6} ends the same: {got['end']['state']}, Forest {got['end']['level']}, "
                  f"{got['end']['slips']} slips, {got['end']['seeds']} seeds" + ('' if ok_end else f" (recorded: {want['end']})"))
            ok_screen = got['screen'] == want['screen']
            print(f"  {'ok' if ok_screen else 'FAIL':<6} end screen says \"{got['screen']}\"" + ('' if ok_screen else f" (recorded: \"{want['screen']}\")"))
            first = next(((a, b) for a, b in zip(want['checkpoints'], got['checkpoints']) if a != b), None)
            if first is None and len(want['checkpoints']) != len(got['checkpoints']): first = (want['checkpoints'][-1], None)
            ok_cp = first is None
            if ok_cp: print(f"  ok     state matches the recording at all {len(want['checkpoints'])} checkpoints")
            else:
                print(f"  FAIL   state first differs at {first[0][0] / 1000:.0f} s of game time")
                print(f"           recorded: {first[0][1]}")
                print(f"           now:      {first[1][1] if first[1] else 'no checkpoint'}")
            ok_err = not errors
            print(f"  {'ok' if ok_err else 'FAIL':<6} no console errors" + ('' if ok_err else f' [{len(errors)}]: ' + '; '.join(errors[:3])))
            failures += sum(not x for x in (ok_end, ok_screen, ok_cp, ok_err))
        browser.close()
    if failures:
        print(f'\n{failures} replay check(s) failed. If the game changed on purpose, record a new run (play/README.md).')
        sys.exit(1)
    print('\nAll checks passed.')

if __name__ == '__main__':
    main()
