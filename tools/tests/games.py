"""Checks for the game core (Manifest 1.24, game core 0.8: phone keyboards, saveFile, a wide top bar, the description, notes for cut fields, and old codes; 1.15: the keeper add-on; 1.14, game core 0.6: a seeded clock for tests; 0.5 added game controllers), on small games made from specs: the starter game, the three layouts
(keys, deck, float) and the play area each leaves, three round buttons on the deck, Turn Your Phone for a one-way game,
the DIS launcher's Back and Refresh buttons (0.4: in the game's own screens, never while playing, and a question before
they end a run), and, from 0.3,
a bar of buttons beside the thumbstick (with a Controls switch), swipes, buttons that change while playing, extra
buttons on the menu and pause screen, and a Music button.
    python3 tests/games.py            (from the kit folder; needs Node and Playwright with Chromium)"""
import functools, http.server, json, os, pathlib, subprocess, sys, tempfile, threading
from playwright.sync_api import sync_playwright

KIT = pathlib.Path(__file__).resolve().parent.parent
TMP = pathlib.Path(tempfile.mkdtemp())
OUT = KIT / 'tests' / 'out'; OUT.mkdir(exist_ok=True)
# served over http, as on the site: Chromium sometimes drops a file:// page's session storage across a reload
class _Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
SRV = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(_Quiet, directory=str(TMP)))
threading.Thread(target=SRV.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{SRV.server_address[1]}/'
fails = []
def check(cond, msg):
    print(('ok ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

def make(name, spec):
    sp, out = TMP / (name + '.json'), TMP / (name + '.html')
    sp.write_text(json.dumps(spec))
    subprocess.run(['node', str(KIT / 'cli.js'), 'new', str(sp), str(out)], check=True, capture_output=True)
    return BASE + out.name


PARTS_CODE = """const g=cv.getContext('2d');window.__log=[];let st='menu';
GAME.start=()=>{st='play';showPanel(null)};GAME.inPlay=()=>st==='play';GAME.toMenu=()=>{st='menu'};GAME.update=()=>{};
GAME.draw=()=>{g.setTransform(DPR,0,0,DPR,0,0);g.fillStyle='#345';g.fillRect(0,0,W,H)};GAME.how=()=>'<p>How</p>';
GAME.button=(id,d)=>window.__log.push('b:'+id+':'+(d?1:0));GAME.swipe=d=>window.__log.push('s:'+d);GAME.onMusic=on=>window.__log.push('m:'+(on?1:0));
GAME.moreButtons=where=>'<button class="b" data-a="extra">Extra '+where+'</button>';GAME.action=(a,b)=>{if(a==='extra')window.__log.push('x')};
GAME.panel=n=>n==='won'?'<h2 id="pt">You Won</h2><div class="row"><button class="b go" data-a="play">Play Again</button></div>':'';
"""
def make_parts(name, spec, code=PARTS_CODE):
    d = TMP / (name + '-parts'); d.mkdir()
    (d / 'spec.json').write_text(json.dumps(spec)); (d / 'app-code.js').write_text(code)
    out = TMP / (name + '.html')
    subprocess.run(['node', str(KIT / 'build-parts.js'), str(d), str(out)], check=True, capture_output=True)
    return BASE + out.name

BTN = [{'id': 'J', 'label': 'JUMP', 'bg': 'rgba(251,191,36,.92)', 'ink': '#2b1d12'},
       {'id': 'D', 'label': 'SHOOT', 'bg': 'rgba(167,139,250,.92)', 'ink': '#1e1240'},
       {'id': 'S', 'label': 'SPEAR', 'bg': 'rgba(134,239,172,.92)', 'ink': '#14532d'}]
BOTH = make('both', {'kind': 'game', 'code': 'BOTH', 'name': 'Both Ways', 'controls': {'stick': True, 'buttons': BTN},
                     'hud': {'progress': {'label': 'Course', 'aria': 'How far along'}}})
UP = make('up', {'kind': 'game', 'code': 'UPRT', 'name': 'Upright Only', 'orientation': 'upright', 'controls': {'stick': True, 'buttons': BTN[:2]}})

PAD_ROWS = {'rows': [[{'id': 'G', 'label': 'GOBBLE', 'w': 2}, {'id': 'E', 'label': 'EGG', 'w': 2}],
                     [{'id': 'L', 'label': '◀', 'aria': 'Left'}, {'id': 'R', 'label': '▶', 'aria': 'Right'}, {'id': 'J', 'label': 'JUMP', 'w': 2}]]}
PADG = make_parts('padg', {'kind': 'game', 'code': 'PADG', 'name': 'Pad Game', 'orientation': 'upright', 'music': True,
                           'controls': {'stick': True, 'buttons': BTN[:1], 'pad': PAD_ROWS, 'swipe': True}})
PADONLY = make_parts('padonly', {'kind': 'game', 'code': 'PADO', 'name': 'Pad Only', 'orientation': 'upright',
                                 'controls': {'stick': False, 'buttons': [], 'pad': PAD_ROWS}})

# game core 0.6: a game whose dots wander at random, with GAME.state for the hash, and one with no GAME.state (the canvas is hashed)
CLOCK_CODE = """const g=cv.getContext('2d');let st='menu',dots=[];
GAME.start=()=>{st='play';dots=[];for(let i=0;i<20;i++)dots.push({x:rnd(0,300),y:rand()*300,vx:Math.random()*40-20,vy:rnd(-20,20)});showPanel(null)};
GAME.inPlay=()=>st==='play';GAME.toMenu=()=>{st='menu'};
GAME.update=dt=>{for(const d of dots){if(rand()<0.05)d.vx=rnd(-30,30);d.x+=d.vx*dt;d.y+=d.vy*dt}};
GAME.draw=()=>{g.setTransform(DPR,0,0,DPR,0,0);g.fillStyle='#123';g.fillRect(0,0,W,H);g.fillStyle='#fc0';for(const d of dots)g.fillRect(d.x+50,d.y+80,6,6)};
GAME.how=()=>'<p>How</p>';
"""
CLOCK = make_parts('clock', {'kind': 'game', 'code': 'CLOCK', 'name': 'Clock Game'}, CLOCK_CODE + "GAME.state=()=>({dots});\n")
CLOCKPX = make_parts('clockpx', {'kind': 'game', 'code': 'CLOCKP', 'name': 'Clock Pixels'}, CLOCK_CODE)

# Manifest 1.15: the keeper add-on (core/keeper.js), in a game whose spec has "keeper"
KEEP_CODE = PARTS_CODE + "window.__K=typeof KEEPER==='undefined'?null:KEEPER;\n"
KEEPG = make_parts('keepg', {'kind': 'game', 'code': 'KEEPG', 'name': 'Keeper Game', 'keeper': {'app': 'keepg', 'tab': 'Rows'}}, KEEP_CODE)
NOKEEP = make_parts('nokeep', {'kind': 'game', 'code': 'NOKP', 'name': 'No Keeper'}, KEEP_CODE)

IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
HUB = ("window.HOME_HUB={name:\"Dave's Interesting Stuff\",short:'DIS',url:'about:blank',how:'about:blank',flag:'dis:in'};"
       "Object.defineProperty(navigator,'standalone',{get:()=>true});try{sessionStorage.setItem('dis:in','1')}catch(e){}")

with sync_playwright() as p:
    b = p.chromium.launch()
    errs = []
    def page(url, w, h, touch=True, hub=False, ua=None):
        kw = {'viewport': {'width': w, 'height': h}}
        if touch: kw.update(has_touch=True, is_mobile=True)
        if ua: kw['user_agent'] = ua
        c = b.new_context(**kw)
        if hub: c.add_init_script(HUB)
        pg = c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        pg.goto(url); pg.wait_for_timeout(300)
        return c, pg
    V = lambda pg: pg.evaluate('JSON.parse(JSON.stringify(__gamecore.view))')

    # --- the three layouts and the play area each leaves ---
    c, pg = page(BOTH, 390, 844)
    v = V(pg)
    check(v['mode'] == 'deck' and abs(v['y'] + v['h'] - (844 - 150)) < 1 and v['upright'], f'upright phone: deck layout, play area ends 150 px up ({v})')
    pg.click('[data-a=play]'); pg.wait_for_timeout(300)
    t3 = pg.evaluate("[...document.querySelectorAll('#touch .tb')].map(e=>{const r=e.getBoundingClientRect();return {id:e.dataset.b,x:r.x,y:r.y,w:r.width,h:r.height}})")
    tb = {t['id']: t for t in t3}
    check(pg.evaluate("document.getElementById('touch').classList.contains('n3')"), 'three buttons use the three-button arrangement')
    check(tb['S']['y'] + tb['S']['h'] <= tb['D']['y'] and tb['J']['w'] >= 96 and tb['D']['w'] >= 66 and tb['S']['w'] >= 60, f'SPEAR sits above SHOOT, JUMP is the big one ({t3})')
    check(all(t['y'] >= v['y'] + v['h'] - 1 for t in t3), 'upright: no round button covers the play area')
    sk = pg.locator('#joyBase').bounding_box()
    check(sk['y'] + sk['height'] / 2 >= v['y'] + v['h'] and sk['x'] < 60, f'upright: the stick sits on the deck, bottom left ({sk})')
    pg.set_viewport_size({'width': 844, 'height': 390}); pg.wait_for_timeout(300)
    v = V(pg)
    check(v['mode'] == 'float' and abs(v['y'] + v['h'] - (390 - 30)) < 1 and not v['upright'], f'sideways phone: controls float, play area runs to 30 px from the bottom ({v})')
    c.close()
    c, pg = page(BOTH, 1280, 900, touch=False)
    v = V(pg)
    check(v['mode'] == 'keys' and abs(v['y'] + v['h'] - (900 - 36)) < 1, f'computer: keyboard layout ({v})')
    c.close()

    # --- Turn Your Phone, for a game that plays upright only ---
    c, pg = page(UP, 390, 844)
    check(pg.locator('#turn').count() == 1 and not pg.is_visible('#turn'), 'upright-only game: no turn screen when upright')
    pg.click('[data-a=play]'); pg.wait_for_timeout(200)
    pg.set_viewport_size({'width': 844, 'height': 390}); pg.wait_for_timeout(300)
    check(pg.is_visible('#turn') and pg.is_visible('text=Turn your phone upright to play.'), 'turned sideways: Turn Your Phone shows')
    check(pg.evaluate('__gamecore.paused'), 'and the game pauses')
    pg.set_viewport_size({'width': 390, 'height': 844}); pg.wait_for_timeout(300)
    check(not pg.is_visible('#turn') and pg.is_visible('text=Keep Playing'), 'turned back: the turn screen goes, and Keep Playing waits')
    c.close()
    c, pg = page(UP, 1280, 720, touch=False)
    check(not pg.is_visible('#turn'), 'a wide computer screen never gets the turn screen')
    c.close()
    c, pg = page(BOTH, 844, 390)
    check(pg.locator('#turn').count() == 0, 'a game that plays both ways has no turn screen')
    c.close()

    # --- game core 0.4, opened from DIS on a Home Screen: its buttons live in the game's own screens (rule G4), and ask before ending a run (G5) ---
    c, pg = page(BOTH, 390, 844)
    plain_v = None
    check(pg.locator('[data-hub]').count() >= 1 and pg.evaluate("[...document.querySelectorAll('[data-hub]')].every(e => e.hidden && !e.children.length)"),
          'without DIS: every slot is empty and hidden')
    pg.click('[data-a=play]'); pg.wait_for_timeout(300); plain_v = V(pg); plain_bp = pg.locator('#bP').bounding_box()
    pg.keyboard.press('p'); pg.wait_for_timeout(150)
    check(pg.locator('#panel [data-hub]').is_hidden(), 'without DIS: the pause screen has no launcher buttons')
    c.close()
    c, pg = page(BOTH, 390, 844, hub=True, ua=IPHONE)
    row = pg.locator('#panel [data-hub="icons"]')
    check(pg.locator('#hh-bar').count() == 0 and not pg.evaluate('__gamecore.view.hub'), 'opened from DIS: no floating bar, so the play area is not squeezed')
    check(row.is_visible() and row.locator('a').inner_text() == '‹ DIS' and row.locator('button').inner_text() == '↻', 'the menu has ‹ DIS and ↻ in its top row')
    rb = row.bounding_box(); h1 = pg.locator('#panel h1').bounding_box()
    check(rb['y'] + rb['height'] <= h1['y'] + 1, 'above the title, nothing overlapping')
    sizes = [x.bounding_box() for x in row.locator('a, button').all()]
    check(all(x['height'] >= 43.5 and x['width'] >= 43.5 for x in sizes), 'both at least 44 px')
    pg.screenshot(path=str(OUT / 'game-dis-menu-390.png'))
    pg.click('[data-a=play]'); pg.wait_for_timeout(300)
    vis = pg.evaluate("[...document.querySelectorAll('[data-hub] a, [data-hub] button, #hh-bar')].filter(e => e.offsetParent !== null && e.getBoundingClientRect().width > 0).length")
    check(vis == 0, 'while playing, nothing of DIS shows on the screen')
    check(V(pg) == plain_v and pg.locator('#bP').bounding_box() == plain_bp, 'and the play area and Pause are where they are without DIS')
    pg.evaluate('window.__mark = 1')
    pg.keyboard.press('p'); pg.wait_for_timeout(200)
    words = pg.locator('#panel [data-hub="words"]')
    check(pg.evaluate("document.activeElement && document.activeElement.dataset.a") == 'resume', 'paused: Keep Playing comes first')
    check(words.is_visible() and [x.inner_text() for x in words.locator('a, button').all()] == ['‹ Back to DIS', '↻ Get the Newest Version'], 'paused: Back to DIS and Get the Newest Version, with words')
    menu_b = pg.locator('#panel [data-a=menu]').bounding_box(); wb = words.bounding_box()
    check(wb['y'] >= menu_b['y'] + menu_b['height'] and all(x.bounding_box()['height'] >= 43.5 for x in words.locator('a, button').all()), 'under Sound and Menu, each at least 44 px')
    pg.screenshot(path=str(OUT / 'game-dis-pause-390.png'))
    words.locator('button').click(); pg.wait_for_timeout(300)
    check(pg.evaluate('window.__mark') == 1 and pg.is_visible('text=Get the Newest Version?') and pg.is_visible('text=This run will end.'), 'Get the Newest Version asks first: this run will end')
    pg.click('[data-a=stay]'); pg.wait_for_timeout(200)
    check(pg.evaluate('__gamecore.panel') == 'paused' and pg.is_visible('text=Keep Playing'), 'Keep Playing goes back to the pause screen')
    pg.locator('#panel [data-hub="words"] a').click(); pg.wait_for_timeout(300)
    check(pg.is_visible('text=Go Back to DIS?') and pg.evaluate('__gamecore.paused'), 'Back to DIS asks first too')
    pg.click('[data-a=stay]'); pg.wait_for_timeout(200)
    pg.locator('#panel [data-hub="words"] button').click(); pg.wait_for_timeout(200)
    with pg.expect_navigation():
        pg.click('[data-a=leave]')
    pg.wait_for_timeout(300)
    check(pg.evaluate('typeof window.__mark') == 'undefined', 'Get It reloads the game')
    try: pg.wait_for_function("()=>/up to date/.test(document.body.innerText)", timeout=4000); told = True
    except Exception: told = False
    check(told, 'and it says it is up to date')
    pg.evaluate('window.__mark = 2')
    with pg.expect_navigation():
        pg.click('#panel [data-hub="icons"] button')
    pg.wait_for_timeout(300)
    check(pg.evaluate('typeof window.__mark') == 'undefined', 'on the menu, ↻ reloads at once (nothing to lose)')
    pg.click('[data-a=play]'); pg.wait_for_timeout(200); pg.keyboard.press('p'); pg.wait_for_timeout(150)
    pg.locator('#panel [data-hub="words"] a').click(); pg.wait_for_timeout(200)
    with pg.expect_navigation():
        pg.click('[data-a=leave]')
    check(pg.url == 'about:blank', 'Go Back goes to the launcher')
    c.close()
    c, pg = page(BOTH, 390, 844, hub=True, ua=IPHONE)
    with pg.expect_navigation():
        pg.click('#panel [data-hub="icons"] a')
    check(pg.url == 'about:blank', 'on the menu, ‹ DIS goes back at once')
    c.close()
    c, pg = page(BOTH, 844, 390, ua=IPHONE)   # Play is pressed from script: without DIS the Home Screen card sits over it
    pg.evaluate("document.querySelector('[data-a=play]').click()"); pg.wait_for_timeout(300); plain_side = (pg.locator('#bP').bounding_box(), V(pg)); c.close()
    c, pg = page(BOTH, 844, 390, hub=True, ua=IPHONE)
    pg.evaluate("document.querySelector('[data-a=play]').click()"); pg.wait_for_timeout(300); bp = pg.locator('#bP').bounding_box()
    check((bp, V(pg)) == plain_side and pg.locator('#hh-bar').count() == 0, f'sideways: the top bar and play area are where they are without DIS ({bp})')
    pg.keyboard.press('p'); pg.wait_for_timeout(200); pg.screenshot(path=str(OUT / 'game-dis-pause-844.png'))
    c.close()
    c, pg = page(UP, 390, 844, hub=True, ua=IPHONE)
    pg.click('[data-a=play]'); pg.wait_for_timeout(200)
    pg.set_viewport_size({'width': 844, 'height': 390}); pg.wait_for_timeout(300)
    tb = pg.locator('#turn [data-hub="back"] a')
    check(pg.is_visible('#turn') and tb.is_visible() and tb.inner_text() == '‹ Back to DIS', 'Turn Your Phone has Back to DIS')
    c.close()
    c, pg = page(PADG, 390, 844, hub=True, ua=IPHONE)
    pg.evaluate("__gamecore.showPanel('won')"); pg.wait_for_timeout(150)
    eb = pg.locator('#panel [data-hub="back"] a')
    check(eb.is_visible() and eb.inner_text() == '‹ Back to DIS', "the game's own end screen has Back to DIS")
    check(pg.evaluate("document.activeElement && document.activeElement.dataset.a") == 'play', 'and its own first button keeps the focus')
    pg.screenshot(path=str(OUT / 'game-dis-won-390.png'))
    c.close()

    # --- game core 0.3: the bar of buttons, swipes, live buttons, extra buttons and Music ---
    LOG = lambda pg: pg.evaluate('window.__log')
    box = lambda pg, sel: pg.locator(sel).bounding_box()
    def hold(pg, sel, ms=120):
        bx = box(pg, sel); pg.mouse.move(bx['x'] + bx['width'] / 2, bx['y'] + bx['height'] / 2); pg.mouse.down(); pg.wait_for_timeout(ms); pg.mouse.up()
    c, pg = page(PADG, 390, 844)
    v = V(pg)
    check(v['mode'] == 'pad' and pg.evaluate('document.body.dataset.ctl') == 'pad', f'a game with a bar of buttons starts on it: mode pad ({v["mode"]})')
    check(pg.locator('[data-a=music]').count() == 1 and pg.inner_text('[data-a=music]') == 'Music: On', 'the menu has a Music button beside Sound, on')
    check(pg.locator('[data-a=ctl]').inner_text() == 'Controls: Buttons' and pg.locator('[data-a=extra]').inner_text() == 'Extra menu',
          'it has the Controls switch (a thumbstick and a bar) and the game\'s own extra button on the menu')
    pg.click('[data-a=play]'); pg.wait_for_timeout(300)
    v = V(pg); pb = box(pg, '#pad')
    check(abs(v['y'] + v['h'] - pb['y']) < 1.5 and pb['y'] + pb['height'] <= 844 + 0.5, f'the play area ends where the bar starts ({v["y"] + v["h"]:.0f} / {pb["y"]:.0f})')
    check(not pg.evaluate("getComputedStyle(document.getElementById('touch')).display !== 'none' && document.body.dataset.ctl==='pad'"), 'the thumbstick and round buttons are off while the bar is on')
    boxes = pg.evaluate("[...document.querySelectorAll('#pad .pb')].map(e=>{const r=e.getBoundingClientRect();return [e.id,r.x,r.y,r.width,r.height]})")
    check(all(w >= 44 and h >= 44 for _, _, _, w, h in boxes) and len(boxes) == 5, f'five buttons, each at least 44 px each way ({[(i, round(w), round(h)) for i, _, _, w, h in boxes]})')
    over = [(a[0], b2[0]) for i, a in enumerate(boxes) for b2 in boxes[i + 1:] if a[1] < b2[1] + b2[3] and b2[1] < a[1] + a[3] and a[2] < b2[2] + b2[4] and b2[2] < a[2] + a[4]]
    check(not over and all(x >= 0 and x + w <= 390 for _, x, _, w, _ in boxes), f'none overlap, all inside the screen ({over})')
    hold(pg, '#pJ')
    check(LOG(pg)[-2:] == ['b:J:1', 'b:J:0'], f'a button pressed and let go reaches the game ({LOG(pg)[-2:]})')
    bx = box(pg, '#pE'); pg.mouse.move(bx['x'] + 20, bx['y'] + 20); pg.mouse.down(); pg.wait_for_timeout(80)
    pg.evaluate("dispatchEvent(new Event('blur'))"); pg.wait_for_timeout(80); pg.mouse.up()
    check(LOG(pg).count('b:E:0') == 1 and LOG(pg).count('b:E:1') == 1, f'losing focus lets a held button go once ({[x for x in LOG(pg) if x.startswith("b:E")]})')
    # swipes on the game itself
    def drag(pg, x0, y0, x1, y1):
        pg.mouse.move(x0, y0); pg.mouse.down(); pg.mouse.move((x0 + x1) / 2, (y0 + y1) / 2); pg.mouse.move(x1, y1); pg.mouse.up(); pg.wait_for_timeout(60)
    n = len(LOG(pg))
    drag(pg, 200, 400, 120, 400); drag(pg, 200, 400, 290, 400); drag(pg, 200, 400, 200, 330); drag(pg, 200, 400, 200, 470)
    pg.mouse.move(200, 400); pg.mouse.down(); pg.mouse.up(); pg.wait_for_timeout(60)
    check(LOG(pg)[n:] == ['s:left', 's:right', 's:up', 's:down', 's:tap'], f'swipes and a tap are told apart ({LOG(pg)[n:]})')
    n = len(LOG(pg)); drag(pg, 200, 400, 205, 403); pg.wait_for_timeout(450)
    check('s:left' not in LOG(pg)[n:] and 's:up' not in LOG(pg)[n:], 'a tiny wobble is not a swipe')
    # buttons that change while playing
    pg.evaluate("__gamecore.setBtn('E','3',{fill:0.4,wait:true})")
    check(pg.inner_text('#pE') == '3' and pg.evaluate("document.getElementById('pE').classList.contains('filling')") and pg.evaluate("getComputedStyle(document.getElementById('pE')).getPropertyValue('--p')") == '0.4'
          and pg.evaluate("document.getElementById('pE').classList.contains('wait')"), 'setBtn changes the words and shows a fill and a wait')
    pg.evaluate("__gamecore.setBtn('E','EGG',{fill:null,wait:false,hot:true})")
    check(pg.inner_text('#pE') == 'EGG' and not pg.evaluate("document.getElementById('pE').classList.contains('filling')") and pg.evaluate("document.getElementById('pE').classList.contains('hot')"), 'and puts them back, or pulses')
    pg.evaluate("__gamecore.setBtn('J','HOP')")
    check(pg.inner_text('#pJ') == 'HOP' and pg.inner_text('#bJ') == 'HOP', 'one setBtn changes the round button and the bar button with that id')
    # pause screen: Sound, Music, Controls, the game's extra
    pg.keyboard.press('p'); pg.wait_for_timeout(200)
    check([pg.inner_text(f'[data-a={a}]') for a in ('sound', 'music', 'ctl', 'extra')] == ['Sound: On', 'Music: On', 'Controls: Buttons', 'Extra paused'], 'the pause screen has Sound, Music, Controls and the game\'s extra button')
    pg.click('[data-a=extra]'); pg.click('[data-a=music]'); pg.wait_for_timeout(100)
    check(LOG(pg)[-2:] == ['x', 'm:0'] and pg.inner_text('[data-a=music]') == 'Music: Off', 'the extra button and Music reach the game')
    pg.click('[data-a=ctl]'); pg.wait_for_timeout(200)
    check(pg.inner_text('[data-a=ctl]') == 'Controls: Thumb Stick' and V(pg)['mode'] == 'deck' and pg.evaluate('document.body.dataset.ctl') == 'stick', 'Controls switches to the thumbstick: deck layout')
    pg.click('[data-a=resume]'); pg.wait_for_timeout(200)
    v = V(pg)
    check(pg.evaluate("getComputedStyle(document.getElementById('touch')).display") == 'block' and pg.evaluate("getComputedStyle(document.getElementById('pad')).display") == 'none'
          and abs(v['y'] + v['h'] - (844 - 150)) < 1, 'the thumbstick and round button show, the bar is off, and the play area is the deck layout again')
    pg.reload(); pg.wait_for_timeout(400)
    check(pg.evaluate('document.body.dataset.ctl') == 'stick' and pg.inner_text('[data-a=music]') == 'Music: Off' and pg.inner_text('[data-a=ctl]') == 'Controls: Thumb Stick', 'Controls and Music are remembered after a reload')
    pg.click('[data-a=ctl]'); pg.wait_for_timeout(200)
    check(V(pg)['mode'] == 'pad', 'and Controls switches back to the buttons')
    c.close()
    # a game with only a bar of buttons, and a game with none: no Controls or Music button
    c, pg = page(PADONLY, 390, 844)
    check(V(pg)['mode'] == 'pad' and pg.locator('[data-a=ctl]').count() == 0 and pg.locator('[data-a=music]').count() == 0, 'a game with only a bar has no Controls or Music button')
    c.close()
    c, pg = page(BOTH, 390, 844)
    check(pg.locator('[data-a=ctl]').count() == 0 and pg.locator('[data-a=music]').count() == 0 and pg.locator('#pad').count() == 0, 'a game made as before gets no bar, no Controls and no Music button')
    c.close()
    c, pg = page(PADG, 1280, 900, touch=False)
    check(V(pg)['mode'] == 'keys' and pg.evaluate("getComputedStyle(document.getElementById('pad')).display") == 'none', 'on a computer the bar is not shown (the keys do the same)')
    c.close()

    # --- 0.4.1 (kit 1.10.3): Kit requests 4, 1 and 2 ---
    # Safari on iOS 14.4 and earlier ignores inset: take every inset out of a copy and the full-screen parts must still fill the screen
    import re as _re
    src = (TMP / 'both.html').read_text(encoding='utf-8')
    (TMP / 'both-noinset.html').write_text(_re.sub(r'inset:-?\d+(px)?;', '', src), encoding='utf-8')
    check('inset:' not in _re.sub(r'(safe-area-inset|clip-path:inset|box-shadow:inset)', '', (TMP / 'both-noinset.html').read_text(encoding='utf-8')), 'the copy without inset has no inset left')
    c, pg = page(BASE + 'both-noinset.html', 390, 844)
    full = lambda sel: pg.evaluate(f"(()=>{{const r=document.querySelector('{sel}').getBoundingClientRect();return [r.x,r.y,r.width,r.height]}})()")
    check(full('#overlay') == [0, 0, 390, 844], f'without inset: the menu fills the screen ({full("#overlay")})')
    pg.click('[data-a=play]'); pg.wait_for_timeout(300)
    check(full('#touch') == [0, 0, 390, 844] and full('#c') == [0, 0, 390, 844], f'without inset: the touch layer and the canvas fill the screen ({full("#touch")}, {full("#c")})')
    jb = pg.locator('#joyBase').bounding_box()
    check(jb and jb['width'] > 40 and jb['y'] > 600, f'without inset: the thumbstick shows on the deck ({jb})')
    # a second canvas is the game's own: the core's full-screen rule is only for #c
    pg.evaluate("(()=>{const k=document.createElement('canvas');k.id='extra';k.width=100;k.height=50;document.getElementById('overlay').appendChild(k)})()")
    check(pg.evaluate("getComputedStyle(document.getElementById('extra')).position") == 'static', 'a second canvas is not pulled full screen')
    # the waiting look is solid
    pg.evaluate("document.querySelector('#touch .tb').classList.add('wait')")
    check(pg.evaluate("getComputedStyle(document.querySelector('#touch .tb.wait')).opacity") == '1', 'a waiting button stays solid (opacity 1)')
    c.close()

    # game core 0.4.2 (Kit request 8): P or Escape typed in a text box doesn't pause; (Kit request 5) a switched-off .b looks switched off
    c, pg = page(BOTH, 1280, 900)
    pg.click('[data-a=play]'); pg.wait_for_timeout(300)
    pg.evaluate("(()=>{const i=document.createElement('input');i.id='typeBox';i.setAttribute('aria-label','Name');i.style.cssText='position:fixed;top:80px;left:20px;z-index:99';document.body.appendChild(i)})()")
    pg.focus('#typeBox'); pg.keyboard.type('Pop up'); pg.keyboard.press('Escape'); pg.wait_for_timeout(150)
    check(not pg.evaluate('__gamecore.paused') and pg.input_value('#typeBox') == 'Pop up', 'P and Escape typed in a text box don\'t pause the game')
    pg.evaluate("document.activeElement.blur()"); pg.keyboard.press('p'); pg.wait_for_timeout(150)
    check(pg.evaluate('__gamecore.paused'), 'P outside a text box still pauses')
    pg.evaluate("(()=>{const b=document.createElement('button');b.className='b';b.id='offB';b.textContent='Off';b.disabled=true;document.getElementById('overlay').appendChild(b)})()")
    check(pg.evaluate("(()=>{const s=getComputedStyle(document.getElementById('offB'));return +s.opacity<1&&s.borderStyle==='dashed'})()"), 'a switched-off button looks switched off')
    c.close()

    # game core 0.5: game controllers (a pretend standard-mapping pad: navigator.getGamepads is replaced)
    PADJS = ("window.__pad={id:'Test pad',index:0,connected:true,mapping:'standard',axes:[0,0,0,0],"
             "buttons:Array.from({length:17},()=>({pressed:false,touched:false,value:0}))};"
             "Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[window.__pad]});"
             "window.__btn=(i,on)=>{window.__pad.buttons[i]={pressed:on,touched:on,value:on?1:0}};")
    def padpage(url):
        c = b.new_context(viewport={'width': 1280, 'height': 900}); c.add_init_script(PADJS)
        pg = c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        pg.goto(url); pg.wait_for_timeout(300); return c, pg
    def tap(pg, i):
        pg.evaluate(f'__btn({i},true)'); pg.wait_for_timeout(120); pg.evaluate(f'__btn({i},false)'); pg.wait_for_timeout(120)
    c, pg = padpage(PADG)
    how = pg.inner_text('#panel')
    check('A game controller works too' in how and 'A is JUMP' in how and 'Start pauses' in how, 'How to Play says how a game controller works')
    check(pg.evaluate('__gamecore.gamepad.on'), 'a connected controller is noticed')
    tap(pg, 0)
    check(pg.evaluate('__gamecore.panel') is None, 'A on the menu presses Play')
    pg.evaluate('__pad.axes[0]=1'); pg.wait_for_timeout(150)
    check(pg.evaluate('__gamecore.stick.x') == 1 and pg.evaluate('__gamecore.gamepad.x') == 1, 'the left stick moves like the thumbstick')
    pg.evaluate('__pad.axes[0]=0.1'); pg.wait_for_timeout(150)
    check(pg.evaluate('__gamecore.stick.x') == 0, 'a stick near the middle counts as still')
    pg.evaluate('__btn(15,true)'); pg.wait_for_timeout(150)
    check(pg.evaluate('__gamecore.stick.x') == 1, 'the D-pad moves too'); pg.evaluate('__btn(15,false)'); pg.wait_for_timeout(150)
    pg.evaluate('__btn(0,true)'); pg.wait_for_timeout(150)
    on = pg.evaluate("document.getElementById('bJ').classList.contains('on')")
    pg.evaluate('__btn(0,false)'); pg.wait_for_timeout(150)
    log = pg.evaluate('__log')
    check('b:J:1' in log and 'b:J:0' in log and on, 'A presses and lets go of the first button (JUMP), and it lights up while held')
    tap(pg, 9)
    check(pg.evaluate('__gamecore.paused'), 'Start pauses')
    tap(pg, 9)
    check(not pg.evaluate('__gamecore.paused'), 'Start again keeps playing')
    tap(pg, 9); tap(pg, 13)
    check(pg.evaluate("document.activeElement && document.activeElement.closest('#panel') !== null"), 'on the pause screen the D-pad moves between buttons')
    tap(pg, 1)
    check(not pg.evaluate('__gamecore.paused'), 'B on the pause screen is Keep Playing')
    pg.evaluate("Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[]})"); pg.wait_for_timeout(150)
    check(not pg.evaluate('__gamecore.gamepad.on') and pg.evaluate('__gamecore.stick.x') == 0, 'unplugged: it lets go of everything')
    c.close()
    c, pg = padpage(PADONLY)
    tap(pg, 0); pg.evaluate('__btn(0,true)'); pg.wait_for_timeout(150); pg.evaluate('__btn(0,false)'); pg.wait_for_timeout(150)
    check('b:G:1' in pg.evaluate('__log'), 'a game with only a bar of buttons: A is its first bar button')
    c.close()

    # game core 0.6 (Kit request 16): seed, step and hash give the same run every time
    def seeded_run(url, n, frames=120):
        c = b.new_context(viewport={'width': 800, 'height': 600}); pg = c.new_page()
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(url); pg.wait_for_timeout(200)
        pg.evaluate(f'__gamecore.seed({n}); __gamecore.manual = true'); pg.click('[data-a=play]')
        f0 = pg.evaluate('[__gamecore.frames, __gamecore.time]')
        r = pg.evaluate(f'__gamecore.step({frames})'); h = pg.evaluate('__gamecore.hash()')
        r = {'frames': r['frames'] - f0[0], 'time': r['time'] - f0[1], 'total': r['frames']}
        return c, pg, r, h
    c1, pg1, r1, h1 = seeded_run(CLOCK, 7)
    c2, pg2, r2, h2 = seeded_run(CLOCK, 7)
    c3, pg3, r3, h3 = seeded_run(CLOCK, 8)
    check(r1['frames'] == 120 and abs(r1['time'] - 2) < 1e-6, f'step(120) runs 120 frames, 2 seconds of game time ({r1})')
    check(len(h1) == 8 and h1 == h2, f'the same seed and steps give the same state hash ({h1}, {h2})')
    check(h1 != h3, f'another seed gives another hash ({h1}, {h3})')
    check(pg1.evaluate('__gamecore.manual'), 'step stops the clock')
    pg1.wait_for_timeout(300)
    check(pg1.evaluate('__gamecore.hash()') == h1 and pg1.evaluate('__gamecore.frames') == r1['total'], 'with the clock stopped, nothing moves between steps')
    pg1.evaluate('__gamecore.pause()'); r = pg1.evaluate('__gamecore.step(30)')
    check(r['frames'] == r1['total'] and pg1.evaluate('__gamecore.hash()') == h1, 'a paused game does not move when stepped')
    pg1.evaluate('__gamecore.resume()')
    m1 = pg1.evaluate('__gamecore.seed(5),[Math.random(),Math.random(),__gamecore.rand()]'); m2 = pg2.evaluate('__gamecore.seed(5),[Math.random(),Math.random(),__gamecore.rand()]')
    check(m1 == m2, 'seed() makes Math.random repeat too')
    pg1.evaluate('__gamecore.seed(null)')
    check(pg1.evaluate('__gamecore.seed(5),Math.random()') == m1[0] and pg1.evaluate('__gamecore.seed(null),Math.random()') != m1[1], 'seed(null) puts the browser\'s own random numbers back')
    check(pg1.evaluate('__gamecore.seed(5,{math:false}),Math.random()') != m1[0] and pg1.evaluate('__gamecore.seed(5,{math:false}),__gamecore.rand()') == m1[0], 'seed(n, {math:false}) seeds only rand and rnd')
    for c in (c1, c2, c3): c.close()
    c1, pg1, r1, h1 = seeded_run(CLOCKPX, 7); c2, pg2, r2, h2 = seeded_run(CLOCKPX, 7); c3, pg3, r3, h3 = seeded_run(CLOCKPX, 9)
    check(h1 == h2 and h1 != h3, f'without GAME.state the canvas is hashed, and it repeats too ({h1}, {h2}, {h3})')
    for c in (c1, c2, c3): c.close()
    c, pg = page(CLOCK, 800, 600, touch=False)
    pg.click('[data-a=play]'); pg.wait_for_timeout(500)
    check(pg.evaluate('__gamecore.frames') > 5 and pg.evaluate('__gamecore.time') > 0.1, 'without a test, the game runs on its own clock as before')
    c.close()

    # Manifest 1.15: the keeper add-on
    c, pg = page(NOKEEP, 800, 600, touch=False)
    check(pg.evaluate('window.__K') is None, 'a game without "keeper" in its spec has no KEEPER')
    c.close()
    sheet = []; hits = []
    def fake_sheet(route):
        r = route.request; hits.append(r.url)
        if r.method == 'POST':
            bd = json.loads(r.post_data); sheet.append([len(sheet) + 1, bd['f'], bd['b'], 1700000000000])
            body = {'ok': True, 'app': 'keepg', 'seq': len(sheet)}
        else:
            from urllib.parse import urlparse, parse_qs
            q = parse_qs(urlparse(r.url).query); f = q.get('f', [''])[0]; since = float(q.get('since', ['0'])[0])
            body = {'ok': True, 'app': 'keepg', 'rows': [[x[0], x[2], x[3]] for x in sheet if x[1] == f and x[0] > since]}
        route.fulfill(status=200, content_type='application/json', body=json.dumps(body))
    c = b.new_context(viewport={'width': 800, 'height': 600}); c.route('https://script.google.com/**', fake_sheet)
    pg = c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto(KEEPG); pg.wait_for_timeout(300)
    r = pg.evaluate(r'''async()=>{const K=__K,id=K.newId(16),key=K.newKey();
      await K.open({id,key,kind:'local'});await K.put({hi:1});await K.put({hi:2});
      const got=await K.get(0),raw=await K.rows(0);
      const link=K.invite('https://example.org/g/',{n:'Fam'}),back=K.readInvite(link);
      const bad=K.readInvite('https://example.org/g/#j=nope');
      return{got:got.map(x=>x.data.hi),seq:got.map(x=>x.seq),raw:[raw[0][1],...raw[0][1].split(/[^\w+\/=-]+/).map(p=>{try{return atob(p.replace(/-/g,'+').replace(/_/g,'/'))}catch(e){return''}})].some(t=>t.includes('"hi"')),back:back&&back.f===id&&back.k===key&&back.o.n==='Fam',bad,
        keys:Object.keys(localStorage).filter(k=>k.startsWith('keepg:ev:')).length,
        script:K.script(),good:K.goodUrl('https://script.google.com/macros/s/AB/exec'),evil:K.goodUrl('https://evil.example/exec')}}''')
    check(r['got'] == [1, 2] and r['seq'] == [1, 2], f'on one phone: put adds rows and get reads them back in order ({r["got"]})')
    check(not r['raw'] and r['keys'] == 1, 'rows are locked before they are kept, under the game\'s own storage prefix')
    check(r['back'] and r['bad'] is None, 'an invite link carries the family id, key and extras, and a broken one is refused')
    check(r['good'] and not r['evil'], 'only a Google Apps Script web app address is accepted as a store')
    check("app: 'keepg'" in r['script'] and "getSheetByName('Rows')" in r['script'] and '@OnlyCurrentDoc' in r['script'], 'the keeper script answers to the game\'s name and tab')
    r = pg.evaluate('''async()=>{const K=__K,u='https://script.google.com/macros/s/TEST/exec';await K.check(u);
      const id=K.newId(16),key=K.newKey();await K.open({id,key,kind:'sheet',url:u});await K.put({q:'Will it snow?'});
      K.close();await K.open({id,key,kind:'sheet',url:u});const got=await K.get(0);
      let wrong='';try{await K.open({id,key:K.newKey(),kind:'sheet',url:u});wrong=(await K.get(0)).length}catch(e){wrong='err'}
      return{got:got.map(x=>x.data.q),wrong}}''')
    check(r['got'] == ['Will it snow?'] and all('snow' not in x[2] for x in sheet), f'in a Sheet: rows go to the keeper\'s script, locked, and come back ({r["got"]})')
    check(r['wrong'] == 0, 'with the wrong family key, nothing unlocks')
    check(all(h.startswith('https://script.google.com/macros/s/TEST/exec') for h in hits), 'the game contacts only the keeper\'s address')
    c.close()

    # --- game core 0.8 (Kit request 22): a phone's keyboard. Playwright has none, so visualViewport is replaced with one a test can shrink ---
    VVJS = ("(()=>{const t=new EventTarget();let kb=0,top=0,z=1;const f={get height(){return (innerHeight-kb)/z},get width(){return innerWidth/z},get scale(){return z},"
            "get offsetTop(){return top},get offsetLeft(){return 0}};for(const k in Object.getOwnPropertyDescriptors(f))Object.defineProperty(t,k,Object.getOwnPropertyDescriptor(f,k));"
            "Object.defineProperty(window,'visualViewport',{configurable:true,value:t});window.__kb=(h,y,s)=>{kb=h;top=y||0;z=s||1;t.dispatchEvent(new Event('resize'));t.dispatchEvent(new Event('scroll'))}})()")
    KB_CODE = PARTS_CODE + """
const box=document.createElement('input');box.id='say';box.setAttribute('aria-label','Say');box.style.cssText='position:fixed;left:10px;width:200px;height:44px;z-index:4;font-size:16px';document.body.appendChild(box);
GAME.layout=v=>{box.style.top=(v.y+v.h-50)+'px'};GAME.clearInput=()=>window.__log.push('clear');
GAME.sections=[{id:'form',title:'Names',open:true,html:()=>Array.from({length:12},(_,i)=>'<p><input id="n'+i+'" aria-label="Name '+i+'" style="height:44px;font-size:16px"></p>').join('')}];
window.__save=saveFile;
"""
    def kbpage(url, w, h):
        c = b.new_context(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=True, accept_downloads=True); c.add_init_script(VVJS)
        pg = c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        pg.goto(url); pg.wait_for_timeout(300); return c, pg
    def kb(pg, h, top=0, z=1): pg.evaluate(f'__kb({h},{top},{z})'); pg.wait_for_timeout(150)
    KBG = make_parts('kbg', {'kind': 'game', 'code': 'KBG', 'name': 'Keyboard Game', 'orientation': 'upright', 'controls': {'stick': True, 'buttons': BTN[:1]}}, KB_CODE)
    c, pg = kbpage(KBG, 390, 844)
    pg.click('[data-a=play]'); pg.wait_for_timeout(200); before = V(pg)
    check(before['keyboard'] == 0, 'no keyboard: view.keyboard is 0')
    kb(pg, 330); check(V(pg) == before, 'a shorter screen with no text box in use is not a keyboard'); kb(pg, 0)
    pg.focus('#say'); kb(pg, 56); check(V(pg) == before, 'an address bar sliding in is not a keyboard')
    kb(pg, 0, 0, 2); check(V(pg) == before, 'zooming in is not a keyboard'); kb(pg, 0)
    n = LOG(pg).count('clear'); kb(pg, 330); v = V(pg); bx = pg.locator('#say').bounding_box()
    check(v['keyboard'] == 330 and abs(v['y'] + v['h'] - 514) < 1 and v['mode'] == before['mode'] and v['upright'], f'keyboard open: the play area ends where the keyboard starts ({v})')
    check(bx['y'] + bx['height'] <= 514, f'the text box is above the keyboard ({bx})')
    check(LOG(pg).count('clear') > n, 'and whatever was held is let go')
    check(pg.evaluate("getComputedStyle(document.getElementById('touch')).visibility") == 'hidden', 'the thumb controls are put away')
    check(not pg.evaluate('__gamecore.paused') and not pg.is_visible('#turn'), 'the game goes on, with no Turn Your Phone')
    kb(pg, 330, 120); v = V(pg); hb = pg.locator('#hud').bounding_box()
    check(abs(hb['y'] - 120) < 1 and v['y'] > 120 and abs(v['y'] + v['h'] - 634) < 1, f'the page slid up: the top bar and the play area stay on the part that shows ({hb}, {v})')
    pg.screenshot(path=str(OUT / 'game-keyboard-390.png'))
    kb(pg, 0); check(V(pg) == before and pg.evaluate("getComputedStyle(document.getElementById('touch')).visibility") == 'visible', 'keyboard closed: everything is back')
    pg.set_viewport_size({'width': 390, 'height': 420}); pg.wait_for_timeout(200); v = V(pg)
    check(v['keyboard'] > 400 and v['upright'] and not pg.is_visible('#turn'), f'a browser that shrinks the page instead: still upright, no Turn Your Phone ({v})')
    pg.set_viewport_size({'width': 390, 'height': 340}); pg.wait_for_timeout(200)
    check(not pg.is_visible('#turn') and not pg.evaluate('__gamecore.paused'), 'even when what is left is wider than it is tall')
    pg.set_viewport_size({'width': 390, 'height': 844}); pg.wait_for_timeout(200); check(V(pg) == before, 'and back')
    pg.evaluate("document.activeElement.blur()"); pg.wait_for_timeout(1100)
    pg.set_viewport_size({'width': 844, 'height': 390}); pg.wait_for_timeout(300); check(pg.is_visible('#turn'), 'really turning the phone still shows Turn Your Phone')
    c.close()
    c, pg = kbpage(KBG, 390, 844)
    pg.locator('#n11').scroll_into_view_if_needed(); pg.focus('#n11'); kb(pg, 330)
    pn = pg.locator('#panel').bounding_box(); bx = pg.locator('#n11').bounding_box()
    check(pn['y'] + pn['height'] <= 514 and bx['y'] >= pn['y'] and bx['y'] + bx['height'] <= 514, f'a menu with text boxes stays above the keyboard, with the box in use showing ({pn}, {bx})')
    pg.focus('#n2'); pg.wait_for_timeout(100); bx = pg.locator('#n2').bounding_box(); check(bx['y'] >= pn['y'] and bx['y'] + bx['height'] <= 514, 'moving to another box brings it into view')
    # --- Kit request 21: saveFile, the same code as the picture apps' ---
    pg.evaluate("(()=>{const m=document.createElement('p');m.id='m';document.body.appendChild(m)})()")
    with pg.expect_download() as d: pg.evaluate("__save('report.txt',new Blob(['hello']),document.getElementById('m'))")
    check(d.value.suggested_filename == 'report.txt' and open(d.value.path()).read() == 'hello' and pg.inner_text('#m') == 'Downloaded report.txt.', 'saveFile downloads a file and says so')
    r = pg.evaluate("""async()=>{const m=document.getElementById('m'),got=[];window.claude={use:async n=>({save:async o=>{got.push(n+':'+o.filename)}})};const a=await __save('a.txt',new Blob(['x']),m),t=m.textContent;
      window.claude={use:async()=>({save:async()=>{throw{code:'declined'}}})};const b=await __save('b.txt',new Blob(['x']),m);return{a,b,got,t,u:m.textContent}}""")
    check(r == {'a': True, 'b': False, 'got': ['downloads:a.txt'], 't': 'Saved a.txt.', 'u': 'Save cancelled.'}, f'inside Claude it uses the download prompt, and a no is said plainly ({r})')
    c.close()
    OWNSAVE = make_parts('ownsave', {'kind': 'game', 'code': 'OWNS', 'name': 'Own Save'}, PARTS_CODE + "async function saveFile(name,blob,msg){return'mine'}\nwindow.__save=saveFile;\n")
    c, pg = page(OWNSAVE, 390, 844); check(pg.evaluate("__save('a')") == 'mine', 'a game with its own saveFile still runs, and keeps its own'); c.close()

    # --- Kit request 39: no zooming while playing ---
    def pinch(pg, x, y, a, z):   # two real touches, a then z px from the middle
        cd = pg.context.new_cdp_session(pg); ev = lambda t, d: cd.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': [] if t == 'touchEnd' else [{'x': x - d, 'y': y, 'id': 0}, {'x': x + d, 'y': y, 'id': 1}]})
        ev('touchStart', a); [ev('touchMove', a + (z - a) * i / 10) for i in range(1, 11)]; ev('touchEnd', z); pg.wait_for_timeout(200)
        return round(pg.evaluate('visualViewport.scale'), 2)
    for w, h in ((390, 844), (844, 390)):
        c, pg = page(make_parts(f'zoom{w}', {'kind': 'game', 'code': 'ZOOM', 'name': 'Zoom', 'controls': {'stick': True, 'buttons': BTN[:1]}}, PARTS_CODE), w, h)
        check(pinch(pg, w / 2, h / 2, 10, 120) > 1.2, f'{w} px: the menu can be zoomed'); was = pg.evaluate('visualViewport.scale')
        check(pinch(pg, w / 2, h / 2, 120, 10) < was, 'and pinched back')
        pinch(pg, w / 2, h / 2, 10, 120); pg.evaluate("document.querySelector('[data-a=play]').click()"); pg.wait_for_timeout(400)
        check(pg.evaluate('visualViewport.scale') == 1, 'starting to play brings a zoomed page back to its own size')
        hb = pg.locator('#hud').bounding_box(); check(pinch(pg, hb['x'] + hb['width'] / 2, hb['y'] + hb['height'] / 2, 10, 120) == 1, 'playing: a pinch on the top bar does not zoom')
        check(pinch(pg, w / 2, h / 2, 10, 120) == 1, 'nor one on the play area')
        pg.evaluate("document.getElementById('bP').click()"); pg.wait_for_timeout(200); check(not pg.evaluate("document.body.classList.contains('holdzoom')") and 'maximum-scale' not in pg.evaluate("document.querySelector('meta[name=viewport]').content"), 'paused: zooming is back')
        c.close()
    WORDS = PARTS_CODE + "const d=document.createElement('div');d.id='words';d.innerHTML='<p>Words to read</p>'.repeat(60);d.style.cssText='position:fixed;left:0;right:0;top:70px;bottom:0;overflow:auto;z-index:4;background:#fff';document.body.appendChild(d);\n"
    c, pg = page(make_parts('words', {'kind': 'game', 'code': 'WORDS', 'name': 'Words'}, WORDS), 390, 844)
    pg.evaluate("document.querySelector('[data-a=play]').click()"); pg.wait_for_timeout(700)
    check(pinch(pg, 195, 450, 10, 120) > 1.2 and pinch(pg, 195, 450, 120, 10) < 1.2, 'a game played in a page of words can be zoomed, and pinched back'); c.close()

    # --- Kit request 24: a wide top bar ---
    for wide in (False, True):
        u = make_parts('wide' + str(wide), {'kind': 'game', 'code': 'WIDE', 'name': 'Wide', 'hud': {'wide': wide}}, PARTS_CODE)
        c, pg = page(u, 1280, 900, touch=False); pg.click('[data-a=play]'); pg.wait_for_timeout(200)
        w = pg.locator('#hud').bounding_box()['width']; check(w == (1280 if wide else 560), f'hud.wide {wide}: the top bar is {w:.0f} px wide on a computer'); c.close()

    # --- Kit requests 23 and 25: the description, and a note for each field cut short ---
    def new(spec):
        (TMP / 'n.json').write_text(json.dumps(spec)); r = subprocess.run(['node', str(KIT / 'cli.js'), 'new', str(TMP / 'n.json'), str(TMP / 'n.html')], check=True, capture_output=True, text=True)
        return (TMP / 'n.html').read_text(encoding='utf-8'), r.stderr
    DESC = 'A small "test" <game> & more.'
    for kind in ({'kind': 'game'}, {}):
        what = 'game' if kind else 'picture app'
        h, note = new({**kind, 'code': 'DESC', 'name': 'Described', 'description': DESC, 'tagline': 'Short.'})
        c, pg = page(BASE + 'n.html', 390, 844)
        got = pg.evaluate("['claude:search','description'].map(n=>document.querySelector('meta[name=\"'+n+'\"]').content)")
        check(got == [DESC, DESC] and h.index('claude:search') - h.index('</title>') < 30, f'{what}: the description is in the head, right after the title'); c.close()
        check(note == '', f'{what}: nothing cut, no note ({note!r})')
        h, note = new({**kind, 'code': 'PLAIN', 'name': 'Plain'}); check('claude:search' not in h and 'name="description"' not in h, f'{what}: no description, no tag')
        h, note = new({**kind, 'code': 'TOOLONG', 'name': 'N' * 61, 'tagline': 'T' * 240, 'story': 'S' * 401, 'changes': ['C' * 900] + ['x'] * 45})
        check(all(x in note for x in ('cut to TOOLON', 'The name is longer than 60', 'A version note is longer than', 'Only the first 40 version notes')) and 'tagline' not in note
              and ('The story is longer than 400' in note) == bool(kind), f'{what}: every field cut short is named, and one that just fits is not')
        r = subprocess.run(['node', str(KIT / 'cli.js'), 'upgrade', str(TMP / 'n.html'), str(TMP / 'n2.html')], check=True, capture_output=True, text=True)
        check(r.stderr == '', f'{what}: upgrading it says nothing more ({r.stderr!r})')

    # --- Kit request 30: an app's earlier codes. A real service worker, on a small site ---
    sd = TMP / 'site'; (sd / 'src').mkdir(parents=True); (sd / 'src' / 'hand.html').write_text('<!DOCTYPE html><html><head><title>NEWC: Hand Made</title></head><body><h1>Hand Made</h1><p>Hi</p></body></html>')
    (sd / 'src' / 'g.html').write_bytes((TMP / 'both.html').read_bytes())
    def build(apps):
        (sd / 'site.json').write_text(json.dumps({'title': 'T', 'base': 'https://example.com/t/', 'apps': apps}))
        return subprocess.run(['node', str(KIT / 'cli.js'), 'site', str(sd / 'site.json'), str(sd)], capture_output=True, text=True)
    hand, other = {'file': 'src/hand.html', 'folder': 'hand', 'code': 'NEWC', 'name': 'Hand Made', 'oldCodes': ['OLDC']}, {'file': 'src/g.html', 'folder': 'g'}
    r = build([hand, other]); check(r.returncode == 0, f'a site with "oldCodes" builds ({r.stderr})')
    check(".startsWith('both-')" in (sd / 'g' / 'sw.js').read_text() and 'some(' not in (sd / 'g' / 'sw.js').read_text(), 'an app with no earlier code has the same helper as before')
    c = b.new_context(); pg = c.new_page(); pg.goto(BASE + 'site/hand/')
    left = pg.evaluate("""async()=>{for(const k of['oldc-1','newc-1','oldcx-1','both-1','oldc:shared'])await caches.open(k);
      const r=await navigator.serviceWorker.register('sw.js');await navigator.serviceWorker.ready;const w=r.active;if(w.state!=='activated')await new Promise(ok=>w.addEventListener('statechange',ok));return(await caches.keys()).sort()}""")
    check([k for k in left if not k.startswith('newc-')] == ['both-1', 'oldc:shared', 'oldcx-1'] and 'newc-1' not in left and len(left) == 4, f'its helper clears the copies under its old code and its own old ones, and no other app\'s ({left})')
    c.close()
    r = build([{**hand, 'oldCodes': ['BOTH']}, other]); check(r.returncode == 1 and 'BOTH is the code of another app' in r.stderr, f'an old code that another app uses now stops the build ({r.stderr.strip()})')

    check(not errs, f'no console errors ({errs[:3]})')
    b.close()

print('\n' + ('All checks passed.' if not fails else f'{len(fails)} failed'))
sys.exit(1 if fails else 0)
