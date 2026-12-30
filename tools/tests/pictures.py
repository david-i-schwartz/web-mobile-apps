"""Checks for picture instructions (core/pics.js, Manifest 1.25): every picture has a short caption and a full sentence, nothing
overlaps, touches or runs off at 360, 390 and 412 px, the open ? circle stays clear of its heading, canvas pictures aren't blank,
the text is kept under In Words, and a game's pictures leave the game alone.
    python3 tests/pictures.py                     the kit's own example app, a small game, a small app, and the generator page
    python3 tests/pictures.py SITE [folder ...]   every app on a built site that uses picture instructions (or just those folders)"""
import functools, http.server, json, pathlib, re, subprocess, sys, tempfile, threading
from playwright.sync_api import sync_playwright

KIT = pathlib.Path(__file__).resolve().parent.parent
TMP = pathlib.Path(tempfile.mkdtemp())
SITE = pathlib.Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else None
ONLY = sys.argv[2:]
class _Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
SRV = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(_Quiet, directory=str(SITE or TMP)))
threading.Thread(target=SRV.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{SRV.server_address[1]}/'
fails = []; count = 0
def check(cond, msg):
    global count; count += 1
    if not cond: fails.append(msg)
    if not cond or not SITE: print(('ok ' if cond else 'FAIL ') + msg)

# opens every fold and ? box, so everything is measured; In Words stays shut
OPEN = """() => { document.querySelectorAll('details').forEach(d => { if (!d.classList.contains('pk-words')) d.open = true });
  document.querySelectorAll('.pk').forEach(p => { for (let e = p; e && e !== document.body; e = e.parentElement) if (e.hidden) e.hidden = false });
  document.querySelectorAll('.q').forEach(q => { const t = document.getElementById(q.getAttribute('aria-controls')); if (t && !t.hidden) q.setAttribute('aria-expanded', 'true') }) }"""
MEASURE = r"""() => {
  const out = [], bad = m => out.push(m), seen = r => r.width > 0 && r.height > 0;
  const hit = (a, b, gap) => a.left < b.right + gap && b.left < a.right + gap && a.top < b.bottom + gap && b.top < a.bottom + gap;
  const words = n => { const r = document.createRange(); r.selectNodeContents(n); return [...r.getClientRects()].filter(seen) };
  let pics = 0;
  for (const set of document.querySelectorAll('.pk')) {
    const box = set.getBoundingClientRect(); if (!seen(box)) continue;
    if (box.right > document.documentElement.clientWidth + 0.5 || box.left < -0.5) bad('the pictures run off the side of the page');
    const strip = set.querySelector('.pk-strip');
    for (const f of set.querySelectorAll('.pk-pic')) {
      pics++;
      const cap = f.querySelector('figcaption'), name = cap.textContent, img = f.querySelector('[role=img]'), say = img.getAttribute('aria-label') || '';
      const n = name.trim().split(/\s+/).length; if (n < 1 || n > 5) bad(name + ': the caption has ' + n + ' words (at most 5)');
      if (say.split(/\s+/).length < 4 || !/[.!?]$/.test(say) || say === name) bad(name + ': needs a whole sentence for screen readers');
      const fr = f.getBoundingClientRect();
      if (!strip && (fr.right > box.right + 0.5 || fr.left < box.left - 0.5)) bad(name + ': wider than its place');
      if (hit(cap.getBoundingClientRect(), img.getBoundingClientRect(), 1)) bad(name + ': the caption touches the picture');
      if (img.tagName === 'CANVAS') {
        const c = document.createElement('canvas'); c.width = 40; c.height = 28; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 40, 28);
        const d = x.getImageData(0, 0, 40, 28).data, s = new Set(); for (let i = 0; i < d.length; i += 4) s.add(d[i] >> 4 << 8 | d[i + 1] >> 4 << 4 | d[i + 2] >> 4);
        if (s.size < 3) bad(name + ': the picture is blank'); continue }
      const inside = img.getBoundingClientRect(), look = e => {
        const kids = [...e.children].filter(k => k.namespaceURI !== 'http://www.w3.org/2000/svg' || k.tagName === 'svg').map(k => [k, k.getBoundingClientRect()]).filter(k => seen(k[1]));
        kids.forEach(([k, r], i) => {
          if (r.right > inside.right + 0.5 || r.left < inside.left - 0.5 || r.bottom > fr.bottom + 0.5) bad(name + ': "' + (k.textContent || k.className) + '" runs out of the box');
          for (let j = i + 1; j < kids.length; j++) if (hit(r, kids[j][1], getComputedStyle(k).position === 'absolute' ? -99 : 0.4)) bad(name + ': two pieces touch: "' + (k.textContent || k.className.baseVal || k.className) + '" and "' + (kids[j][0].textContent || kids[j][0].className.baseVal || kids[j][0].className) + '"');
          if (!k.children.length && k.textContent.trim()) for (const w of words(k)) if (w.right > r.right + 1 || w.left < r.left - 1 || w.bottom > r.bottom + 2) { bad(name + ': words spill out of "' + k.textContent + '"'); break }
          if (k.tagName !== 'svg') look(k) }) };
      look(img.querySelector('.pk-vi')) }
    const all = [...set.querySelectorAll('.pk-pic')].map(f => f.getBoundingClientRect());
    all.forEach((a, i) => { for (let j = i + 1; j < all.length; j++) if (hit(a, all[j], strip ? -1 : 2)) bad('two pictures touch') }) }
  /* the ? circle: what shows is the 44 px target less its clear border, if the colour stops at the border */
  for (const q of document.querySelectorAll('.q[aria-expanded="true"]')) {
    const r = q.getBoundingClientRect(), s = getComputedStyle(q); if (!seen(r)) continue;
    const b = s.backgroundClip === 'padding-box' ? parseFloat(s.borderLeftWidth) : 0, c = { left: r.left + b, right: r.right - b, top: r.top + b, bottom: r.bottom - b };
    const home = q.previousElementSibling && q.previousElementSibling.tagName === 'SUMMARY' ? q.previousElementSibling : q.parentElement;
    for (const w of [...home.childNodes].filter(n => n !== q && !(n.classList && n.classList.contains('q'))).flatMap(words)) if (hit(c, w, 1)) { bad('the ? circle covers "' + home.textContent.trim().slice(0, 30) + '"'); break } }
  return { pics, out: [...new Set(out)] } }"""

def look(pg, name, w, want=None):
    pg.evaluate(OPEN); pg.wait_for_timeout(120)
    r = pg.evaluate(MEASURE)
    if want is not None: check(r['pics'] >= want, f'{name}, {w} px: {r["pics"]} pictures show (at least {want})')
    check(not r['out'], f'{name}, {w} px: pictures fit, with nothing touching' + (': ' + '; '.join(r['out'][:6]) if r['out'] else ''))
    return r['pics']

GAME_CODE = """const g=cv.getContext('2d');let st='menu',n=0;window.__draws=0;
const art=(x,y)=>{g.fillStyle='#e03131';g.fillRect(x-9,y-9,18,18)};
GAME.start=()=>{st='play';showPanel(null)};GAME.inPlay=()=>st==='play';GAME.toMenu=()=>{st='menu'};GAME.update=()=>{n+=rand()};GAME.state=()=>({n});
GAME.draw=()=>{g.setTransform(DPR,0,0,DPR,0,0);g.fillStyle='#345678';g.fillRect(0,0,W,H)};
GAME.keyNames={J:'Space'};
GAME.pics=()=>[['Go left or right.',(c,w,h,k)=>k.move('lr',80,90)],['Jump!',(c,w,h,k)=>{k.press('J',80,90);k.finger(120,60,.6)}],['Then this.',(c,w,h,k)=>{k.then(80,50);k.path(20,80,60,30,130,60)}],['All ways.',(c,w,h,k)=>k.move('lrud',80,60)]].slice(0,N0).concat(MORE)
  .map(([cap,f])=>({cap,alt:cap+' This is the whole sentence.',draw:(c,w,h,k)=>{c.fillStyle='#8ecae6';c.fillRect(0,0,w,h);art(30,30+rand()*4);f(c,w,h,k)}}));
GAME.how=()=>'<p>The whole text of the game.</p>';
"""
APP_CODE = """const P=PICS;
P.help('t-one',[{cap:'Add a few',alt:'Type items with commas and tap Add.',show:[[P.field('milk, eggs, bread'),P.btn('Add')],P.list('milk',{done:'eggs'})]},
 {cap:'Every piece at once',alt:'This row has every piece there is.',show:[P.text('milk'),P.soft('Undo'),P.chip('milk','plus'),P.tap(P.icon('pencil')),P.gone('milk'),P.stack(P.key('Space'),P.say('Hi')),P.color('#D7262E','#2457B8'),P.slide(40),P.toggle(true),P.page('List'),P.cells(['#D7262E',''],['','#2457B8'])]},
 {cap:'A long one',alt:'A long button and a long word both fit.',show:[P.btn('Open an app or game to upgrade'),P.text('Donaudampfschifffahrtsgesellschaftskapitaen')]}]);
"""
APP_PANELS = """<details class="group" id="one" data-ui="one" open><summary><h2>My List</h2></summary><button type="button" class="q fq" aria-expanded="false" aria-controls="t-one" aria-label="Help: my list">?</button>
<div class="sub tip" id="t-one" hidden><p>The whole text of the help.</p></div></details>"""
def parts(name, spec, code, panels=''):
    d = TMP / (name + '-parts'); d.mkdir()
    (d / 'spec.json').write_text(json.dumps(spec)); (d / 'app-code.js').write_text(code); (d / 'app-panels.html').write_text(panels)
    subprocess.run(['node', str(KIT / 'build-parts.js'), str(d), str(TMP / (name + '.html'))], check=True, capture_output=True)
    return BASE + name + '.html'

def page(b, w, h=844, touch=True, scheme='light'):
    c = b.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch, color_scheme=scheme, reduced_motion='reduce')
    p = c.new_page(); p.errs = []
    p.on('pageerror', lambda e: p.errs.append(str(e))); p.on('console', lambda m: p.errs.append(m.text) if m.type == 'error' else None)
    return p

def kit(b):
    ctl = {'stick': True, 'buttons': [{'id': 'J', 'label': 'JUMP'}], 'pad': {'rows': [[{'id': 'L', 'label': '<'}, {'id': 'J', 'label': 'Jump'}, {'id': 'R', 'label': '>'}]]}}
    gs = {'kind': 'game', 'code': 'PT', 'name': 'Picture Test', 'controls': ctl}
    one = parts('screen', gs, GAME_CODE.replace('N0', '4').replace('MORE', '[]'))
    many = parts('cards', gs, GAME_CODE.replace('N0', '4').replace('MORE', "[['Five.',()=>{}],['Six.',()=>{}],['Seven.',()=>{}],['Eight.',()=>{}]]"))
    plain = parts('plain', gs, re.sub(r'GAME\.pics=[\s\S]*?\}\)\);\n', '', GAME_CODE))
    app = parts('app', {'code': 'PA', 'name': 'Picture App', 'features': {'board': False, 'picture': False, 'edit': False, 'progress': False, 'project': False, 'export': False}}, APP_CODE, APP_PANELS)
    check('const PICS=' not in (TMP / 'plain.html').read_text() and '.pk-rows' not in (TMP / 'plain.html').read_text(), 'a game without pictures does not carry the picture part')
    subprocess.run(['node', '-e', 'const G=require(process.argv[1]+"/generate.js"),fs=require("fs"),F={};for(const f of G.coreFiles)F[f]=fs.readFileSync(process.argv[1]+"/"+f,"utf8");fs.writeFileSync(process.argv[2],G.generate(JSON.parse(F0=fs.readFileSync(process.argv[1]+"/examples/tig.json","utf8")),F).html)'.replace('F0=', ''), str(KIT), str(TMP / 'tig.html')], check=True)
    for w in (360, 390, 412):
        for name, url, want in (('a game, one screen', one, 4), ('a game, cards', many, 8), ('an app', app, 3), ('TIG', BASE + 'tig.html', 15)):
            p = page(b, w, scheme='dark' if w == 390 else 'light'); p.goto(url); p.wait_for_timeout(250); look(p, name, w, want)
            check(not p.errs, f'{name}, {w} px: no errors' + (': ' + '; '.join(p.errs[:3]) if p.errs else '')); p.context.close()
    dist = sorted((KIT / 'dist').glob('manifest-*.html'))
    if dist:
        (TMP / 'gen.html').write_bytes(dist[-1].read_bytes())
        for w in (360, 412, 1280):
            p = page(b, w, touch=w < 1000); p.goto(BASE + 'gen.html'); p.wait_for_timeout(500); look(p, 'the generator page', w, 12); p.context.close()
    p = page(b, 1280, 900, False); p.goto(app); p.wait_for_timeout(200); look(p, 'an app', 1280, 3)
    p.reload(); p.wait_for_timeout(200)
    t = p.locator('#t-one'); check(not t.is_visible(), 'a ? box starts shut'); p.click('.q'); check(t.locator('.pk').is_visible(), 'the ? opens the pictures')
    check(not t.get_by_text('The whole text of the help.').is_visible(), 'the words are folded'); t.locator('.pk-words summary').click(); check(t.get_by_text('The whole text of the help.').is_visible(), 'In Words opens them'); p.context.close()

    # a game: the controls on this device, the pause screen, the cards, and the game itself left alone
    shot = "() => document.querySelectorAll('canvas[data-pic]')[1].toDataURL()"
    p = page(b, 1280, 900, False); p.goto(one); p.wait_for_timeout(300); keys = p.evaluate(shot)
    p.evaluate('__gamecore.setTouch()'); p.wait_for_timeout(100); pad = p.evaluate(shot)
    p.evaluate("__gamecore.setControls('stick')"); p.wait_for_timeout(100); stick = p.evaluate(shot)
    check(len({keys, pad, stick}) == 3, 'the pictures change with the controls: keys, buttons, thumbstick')
    a = p.evaluate("() => { const c = document.getElementById('c'); __gamecore.seed(5); __gamecore.step(3); const h = c.toDataURL(); __gamecore.showPanel('menu'); return [h, __gamecore.hash()] }")
    p.wait_for_timeout(150)
    c = p.evaluate("() => [document.getElementById('c').toDataURL(), __gamecore.hash(), __gamecore.rand()]")
    check(a == c[:2], 'drawing the pictures leaves the game and its canvas as they were')
    r = p.evaluate("() => { __gamecore.seed(5); __gamecore.step(3); return __gamecore.rand() }"); check(abs(r - c[2]) < 1e-12, 'a seeded run gives the same numbers with the pictures drawn')
    p.evaluate('__gamecore.manual = false'); p.click('[data-a=play]'); p.keyboard.press('p'); p.wait_for_timeout(100)
    check(p.locator('.howp').count() == 1, 'the pause screen has How to Play'); p.click('.howp>summary'); look(p, 'the pause screen', 1280, 4); p.context.close()
    p = page(b, 390); p.goto(many); p.wait_for_timeout(300); on = "() => [...document.querySelectorAll('.pk-dots i')].findIndex(d => d.className === 'on')"
    p.locator('[data-pflip="1"]').click(); p.wait_for_timeout(200); check(p.evaluate(on) == 1, 'the arrow turns to the next card'); check('whole sentence' in p.inner_text('#live') or 'whole sentence' in p.evaluate("document.getElementById('live').textContent"), 'the next card is read out')
    p.locator('[data-pflip="-1"]').click(); p.wait_for_timeout(150); p.locator('[data-pflip="-1"]').click(); p.wait_for_timeout(200); check(p.evaluate(on) == 7, 'going back from the first shows the last'); p.context.close()

def site(b):
    use = 'const PICS=('   # the picture part is in the file
    found = [d for d in sorted(x.parent.name for x in SITE.glob('*/index.html')) if (not ONLY or d in ONLY) and use in (SITE / d / 'index.html').read_text(errors='ignore')]
    if not found: print('No app here has picture instructions.')
    for d in found:
        most = 0
        for w in (360, 390, 412):
            p = page(b, w); p.goto(BASE + d + '/'); p.wait_for_timeout(600); most = max(most, look(p, d, w))
            check(not [e for e in p.errs if 'PICS' in e], f'{d}, {w} px: ' + '; '.join(p.errs[:3])); p.context.close()
        print(f'{d}: {most} pictures checked' + ('' if most else ' (none on the first screen: open them in a test of its own)'))

with sync_playwright() as pw:
    b = pw.chromium.launch()
    site(b) if SITE else kit(b)
    b.close()
print(f'{len(fails)} of {count} checks failed.' if fails else f'All checks passed. ({count})')
sys.exit(1 if fails else 0)
