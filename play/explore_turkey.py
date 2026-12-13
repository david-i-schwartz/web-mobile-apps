"""One-off exploration (not run by CI): Claude plays Turkey Gets Away, Forest 1, in a real browser, by reading the
game's state each step and choosing keys. Every key and the game time it was pressed are recorded. If Turkey is
caught, the run is thrown away and tried again with a different seed for the player's own choices. The first win is
saved as play/turkey-forest1.json, which play/replay.py replays in CI with no AI and no decisions at all.
Usage: python3 play/explore_turkey.py SITE_FOLDER"""
import functools, http.server, json, os, random, socketserver, sys, threading
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else '.')
sys.path.insert(0, HERE)
from replay import Session, STEP_MS   # the same page set-up the replay uses, so what is recorded is what CI sees

STATE = """() => { const T = window.__turkey, G = T.G;
  return { state: G.state, lane: G.lane, dist: G.dist, speed: G.speed, total: G.total, jumpT: G.jumpT, inv: G.inv,
    eggCd: G.eggCd, hState: G.hState, readyT: G.readyT, gap: G.gap, aim: G.aim && G.aim.lane,
    obs: G.obs.filter(o => !o.hit).map(o => ({ d: o.wy - G.dist, type: o.type, lane: o.lane, wide: o.wide })),
    seeds: G.seedList.filter(s => !s.got).map(s => ({ d: s.wy - G.dist, lane: s.lane })) }; }"""

def choose(s, rng):
    v = s['speed']; keys = []
    lane = s['lane']
    def danger(l, lo, hi):
        for o in s['obs']:
            if o['type'] == 'tree' and o['lane'] == l and lo < o['d'] < hi: return True
        return False
    # 1. eggs whenever one is ready: they are what stops the hunters
    if s['eggCd'] <= 0 and s['hState'] == 'chase' and s['readyT'] <= 0: keys.append('e')
    # 2. a tree ahead in this lane, or a hunter aiming at it: move to the safest lane next door
    threat = danger(lane, -30, 0.75 * v) or (s['aim'] == lane)
    if threat:
        options = [l for l in (lane - 1, lane + 1) if 0 <= l <= 2 and not danger(l, -40, 0.9 * v) and s['aim'] != l]
        if not options:
            options = [l for l in (0, 1, 2) if l != lane and not danger(l, -40, 0.6 * v)]
        if options:
            target = rng.choice(options)
            keys.append('ArrowLeft' if target < lane else 'ArrowRight')
            return keys
    # 3. a log, mud or creek coming up in this lane (or across all lanes): jump at the right moment
    for o in s['obs']:
        if o['type'] == 'log' and (o['wide'] or o['lane'] == lane) and 0.18 * v < o['d'] < 0.36 * v and s['jumpT'] < 0:
            keys.append(' '); return keys
    # 4. nothing to dodge: drift toward seeds in a safe lane next door
    near = sorted((sd for sd in s['seeds'] if 0 < sd['d'] < 0.8 * v), key=lambda sd: sd['d'])
    if near and near[0]['lane'] != lane:
        t = lane + (1 if near[0]['lane'] > lane else -1)
        if not danger(t, -40, 0.9 * v) and s['aim'] != t: keys.append('ArrowRight' if t > lane else 'ArrowLeft')
    return keys

with sync_playwright() as p:
    browser = p.chromium.launch()
    for attempt in range(1, 41):
        rng = random.Random(attempt)
        sess = Session(browser, SITE, 'turkey', 'phone')
        sess.start_play()
        while True:
            s = sess.page.evaluate(STATE)
            if s['state'] not in ('run', 'menu'): break
            for k in choose(s, rng): sess.press(k)
            sess.step()
            if sess.t > 90000: break
        end_t = sess.t
        result = sess.page.evaluate("() => window.__turkey.G.state")
        print(f'attempt {attempt}: {result} after {sess.t / 1000:.1f} s, {len(sess.inputs)} keys')
        if result == 'won':
            sess.finish()
            run = {'_about': "A winning run of Turkey Gets Away, Forest 1, recorded once by Claude playing in a browser (play/explore_turkey.py, attempt %d). CI replays these keys at these game times with no AI (play/replay.py), and checks the outcome below." % attempt,
                   'app': 'turkey', 'size': 'phone', 'step_ms': STEP_MS, 'end_t': end_t, 'inputs': sess.inputs, 'expect': sess.summary()}
            json.dump(run, open(os.path.join(HERE, 'turkey-forest1.json'), 'w'), indent=1)
            print(json.dumps(run['expect'], indent=1))
            break
        sess.close()
    browser.close()
