"""Real-browser checks of the generator page: python3 tests/page.py (after node build.js).
1.10.4 (ARL round 1, F1, F2, F5, F7): damaged app files (a spec that isn't an app's, a section marker missing, doubled or
out of order) are refused by cli.js and by the page, nothing is written and the form stays; an older app (tests/old/) and
empty sections still upgrade exactly; a failed build leaves nothing to download."""
import json, os, re, subprocess, sys
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE); OUT = os.path.join(HERE, 'out')
PAGE = os.path.join(ROOT, 'dist', 'manifest-%s.html' % json.loads(subprocess.run(['node', '-e', 'console.log(JSON.stringify(require("./generate.js").GEN_VERSION))'], cwd=ROOT, capture_output=True, text=True).stdout)); os.makedirs(OUT, exist_ok=True)
fails = []
def check(ok, what):
    print(('  ok   ' if ok else '  FAIL ') + what)
    if not ok: fails.append(what)

# ---------- 1.10.4: damaged app files, from the command line (ARL round 1, F1 and F2) ----------
CLI = os.path.join(ROOT, 'cli.js'); NOFILE = os.path.join(OUT, 'should-not-be-written.html')
def node(*args): return subprocess.run(['node', *args], capture_output=True, text=True, cwd=ROOT)
def plain(r): return r.returncode != 0 and '    at ' not in r.stderr and 'Error:' not in r.stderr   # a plain message, not a stack trace
def refused(path, want):
    if os.path.exists(NOFILE): os.remove(NOFILE)
    r = node(CLI, 'upgrade', path, NOFILE)
    return plain(r) and want in r.stderr and not os.path.exists(NOFILE), r.stderr.strip()[:110]
def with_spec(html, s): return re.sub(r'(<script type="application/json" id="app-spec">)[\s\S]*?(</script>)', lambda m: m.group(1) + s + m.group(2), html, count=1)
def regions_of(path): return json.loads(node('-e', 'const r=require("./generate.js").readApp(require("fs").readFileSync(process.argv[1],"utf8"));console.log(JSON.stringify(r.error?{error:r.error}:r.regions))', path).stdout)
# apps with something in every section: a picture app and a game, both made here
OWN = {'css': '.mine{color:#123456}', 'stage': '<p id="myStage">Stage of my own</p>', 'panels': '<section class="group" id="myOwn"><h2>Mine</h2></section>', 'code': "APP.mine=1; /* my own code */"}
GOWN = {**OWN, 'code': "GAME.mine=1; /* my own game code */"}
full_app = os.path.join(OUT, 'own-app.html'); full_game = os.path.join(OUT, 'own-game.html')
node('-e', 'const G=require("./generate.js"),fs=require("fs"),F={};for(const f of G.coreFiles)F[f]=fs.readFileSync(f,"utf8");const [o,a,g,ga]=process.argv.slice(1);'
     'fs.writeFileSync(a,G.generate(JSON.parse(fs.readFileSync("examples/tig.json","utf8")),F,JSON.parse(o)).html);'
     'fs.writeFileSync(g,G.generate({kind:"game",code:"GMY",name:"Game of My Own"},F,JSON.parse(ga)).html)', json.dumps(OWN), full_app, full_game, json.dumps(GOWN))
print('== damaged files, command line')
tig_html = open(full_app, encoding='utf-8').read()
for name, s in {'null': 'null', 'a list': '[]', 'a string': '"x"', 'a number': '5', 'empty': '{}', 'broken JSON': '{bad'}.items():
    f = os.path.join(OUT, 'bad-spec-%s.html' % name.replace(' ', '-')); open(f, 'w', encoding='utf-8').write(with_spec(tig_html, s))
    ok, msg = refused(f, 'damaged'); check(ok, f'a spec that is {name} is refused, nothing written: {msg}')
plainhtml = os.path.join(OUT, 'plain.html'); open(plainhtml, 'w').write('<!DOCTYPE html><html><body><p>Just a page.</p></body></html>')
ok, msg = refused(plainhtml, 'made by Manifest'); check(ok, 'an ordinary HTML file is refused: ' + msg)
for label, path, own in [('picture app', full_app, OWN), ('game', full_game, GOWN)]:
    html = open(path, encoding='utf-8').read(); back = regions_of(path)
    check(back == {k: own[k] for k in back} and set(back) == set(own), f'{label}: every section reads back exactly')
    import importlib; marks = json.loads(node('-e', 'console.log(JSON.stringify(require("./generate.js").MARK))').stdout)
    for k, (a, b) in marks.items():
        cases = {'end marker deleted': html.replace(b, '', 1), 'start marker deleted': html.replace(a, '', 1),
                 'a marker doubled': html.replace(a, a + '\n' + a, 1), 'start and end swapped': html.replace(a, '\0').replace(b, a).replace('\0', b)}
        for what, bad in cases.items():
            f = os.path.join(OUT, f'bad-{label[0]}-{k}.html'); open(f, 'w', encoding='utf-8').write(bad)
            ok, msg = refused(f, 'APP ' + k.upper()); check(ok, f'{label}, APP {k.upper()}: {what}: refused, nothing written')
    up = os.path.join(OUT, f'upgraded-{label[0]}.html'); r = node(CLI, 'upgrade', path, up)
    check(r.returncode == 0 and regions_of(up) == back, f'{label}: an undamaged file still upgrades with every section kept exactly')
for label, spec in [('TIG with empty sections', None), ('an app without the grid (no APP STAGE)', {'code': 'NOG', 'features': {'board': False, 'project': True}})]:
    src = os.path.join(OUT, 'empty-sections.html') if spec is None else os.path.join(OUT, 'no-grid.html')
    if spec is None: node(CLI, 'new', os.path.join(ROOT, 'examples', 'tig.json'), src)
    else: open(os.path.join(OUT, 'no-grid.json'), 'w').write(json.dumps(spec)); node(CLI, 'new', os.path.join(OUT, 'no-grid.json'), src)
    up = os.path.join(OUT, 'up-' + os.path.basename(src)); r = node(CLI, 'upgrade', src, up)
    check(r.returncode == 0 and regions_of(up) == regions_of(src), f'{label} upgrades, sections kept')
OLD = os.path.join(HERE, 'old', 'tig-1.0.html'); up = os.path.join(OUT, 'tig-1.0-upgraded.html'); r = node(CLI, 'upgrade', OLD, up)
check(r.returncode == 0 and regions_of(up) == regions_of(OLD) and 'error' not in regions_of(OLD), 'an app made by generator 1.0 (tests/old/) still upgrades, its sections kept exactly')
for name, body in {'a list': '[]', 'not JSON': '{bad'}.items():
    f = os.path.join(OUT, 'bad-spec-file.json'); open(f, 'w').write(body)
    r = node(CLI, 'new', f, NOFILE) if not os.path.exists(NOFILE) else node(CLI, 'new', f, NOFILE)
    check(plain(r) and 'isn\'t a spec file' in r.stderr, f'cli.js new refuses a spec file that is {name}: ' + r.stderr.strip()[:90])
r = node(CLI, 'spec', os.path.join(OUT, 'no-such-file.html')); check(plain(r) and 'no such file' in r.stderr, 'a missing file gets a plain message: ' + r.stderr.strip())
# 1.10.4 (ARL round 1, F6): the small example site builds from the kit alone (the site repository's copy of the tests has no examples/site-small.json)
SMALL = os.path.join(ROOT, 'examples', 'site-small.json'); SITE_OUT = os.path.join(OUT, 'small-site')
if os.path.exists(SMALL):
    r = node(CLI, 'site', SMALL, SITE_OUT)
    check(r.returncode == 0 and all(os.path.exists(os.path.join(SITE_OUT, *x)) for x in [('index.html',), ('tig', 'index.html'), ('install', 'index.html'), ('manifest.webmanifest',)]), 'examples/site-small.json builds a site from the kit alone: ' + (r.stderr.strip()[:80] or 'ok'))
else: print('  --   examples/site-small.json is not in this copy of the kit, so the small site isn\'t built')
# 1.10.4 (ChatGPT D3): a name that tries to end the script comment it is written into stays text
EVIL = 'Evil */ window.__pwned=1; /* </script><script>window.__pwned=2</script>'
evil = {}
for kind, spec in [('picture app', {'code': 'EVL', 'name': EVIL}), ('game', {'kind': 'game', 'code': 'EVG', 'name': EVIL})]:
    sp = os.path.join(OUT, 'evil-%s.json' % kind[0]); evil[kind] = os.path.join(OUT, 'evil-%s.html' % kind[0])
    json.dump(spec, open(sp, 'w')); node(CLI, 'new', sp, evil[kind])
# 1.10.4 (ChatGPT D2): an app whose colour names have commas and whose boards keep their own ids
ID_SPEC = {'code': 'CMA', 'name': 'Comma Check', 'palette': [{'name': 'Warm, red', 'hex': '#ED4C3C'}, {'name': 'Paper', 'hex': '#FEFEEE', 'code': 'P,1'}],
           'boards': [{'id': 'small-stable', 'name': 'Small board', 'w': 12, 'h': 12}, {'id': 'large-stable', 'name': 'Large board', 'w': 24, 'h': 24}],
           'sets': [{'name': 'Warm', 'colours': ['Warm, red', 'Paper']}]}
id_app = os.path.join(OUT, 'comma-check.html'); json.dump(ID_SPEC, open(os.path.join(OUT, 'comma-check.json'), 'w')); node(CLI, 'new', os.path.join(OUT, 'comma-check.json'), id_app)
id_spec = json.loads(node(CLI, 'spec', id_app).stdout)

with sync_playwright() as p:
    br = p.chromium.launch()
    for size, (w, h) in {'desktop': (1280, 900), 'phone': (390, 844)}.items():
        print('== generator page,', size)
        ctx = br.new_context(viewport={'width': w, 'height': h}, accept_downloads=True); pg = ctx.new_page(); errs = []
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('file://' + PAGE); pg.wait_for_timeout(800)
        fr = pg.frame_locator('#pv')
        check(fr.locator('#appTitle').inner_text() == 'TIG: Tile Image Generator', 'preview shows the example app')
        check('TIG' in pg.input_value('#briefText') and 'APP CODE' in pg.input_value('#briefText'), 'build brief written')
        tb = pg.input_value('#testText'); check('independent tester' in tb and 'Mark placed' in tb and 'Verdict' in tb, 'test brief written, with checks for this app\'s parts')
        with pg.expect_download() as d: pg.click('#saveTest')
        check(d.value.suggested_filename == 'tig-test-brief.md', 'test brief saves: ' + d.value.suggested_filename)
        pg.fill('#f-code', 'pig'); pg.fill('#f-name', 'Pixel Image Generator'); pg.fill('#f-one', 'pixel'); pg.fill('#f-many', 'pixels'); pg.wait_for_timeout(900)
        check(fr.locator('#appTitle').inner_text() == 'PIG: Pixel Image Generator', 'preview follows the form')
        check(pg.inner_text('#extNote') == '.pig.json', 'file extension note')
        pg.click('[data-shape="square"]'); pg.wait_for_timeout(500)
        pg.uncheck('[data-f="board"]'); pg.wait_for_timeout(600)
        check(fr.locator('#board').count() == 0 and pg.is_disabled('[data-f="picture"]'), 'no grid: preview has no stage and grid parts are off')
        check('Mark placed' not in pg.input_value('#testText'), 'test brief drops checks for parts that are off')
        check(not pg.is_visible('#sizeBox'), 'size panel hides without the grid')
        pg.check('[data-f="board"]'); pg.wait_for_timeout(600)
        check(fr.locator('#board').count() == 1, 'grid back')
        pg.fill('#f-palette', 'Ink, #111111\nPaper, #F4F1E8\nRust, #B7472A, R1\nnot a colour'); pg.wait_for_timeout(800)
        check('3 colours' in pg.inner_text('#palMsg') and 'left out' in pg.inner_text('#palMsg'), 'palette check: ' + pg.inner_text('#palMsg'))
        check(fr.locator('#palSw').count() == 1, 'preview has the colours step')
        with pg.expect_download() as d: pg.click('#getApp')
        app1 = os.path.join(OUT, f'pig-{size}.html'); d.value.save_as(app1)
        check(d.value.suggested_filename == 'pig-%s.html' % json.load(open(os.path.join(ROOT, 'examples', 'tig.json')))['version'], 'app file name (the example\'s version): ' + d.value.suggested_filename)
        spec = json.loads(subprocess.run(['node', os.path.join(ROOT, 'cli.js'), 'spec', app1], capture_output=True, text=True, check=True).stdout)
        check(spec['code'] == 'PIG' and len(spec['palette']) == 3 and spec['shape'] == 'square', 'downloaded app carries the spec')
        with pg.expect_download() as d: pg.click('#getSpec')
        check(d.value.suggested_filename == 'pig-spec.json', 'spec file')
        # upgrade: add the app's own code, open it, change the version, download again
        html = open(app1, encoding='utf-8').read()
        html = html.replace('/* ==== APP CODE END ==== */', "APP.describe=(x,y,c)=>({name:'Custom readout '+(x+1)+','+(y+1),where:'from APP CODE'});\n/* ==== APP CODE END ==== */")
        html = html.replace('<!-- ==== APP PANELS END ==== -->', '<section class="group" id="myPanel"><h2>My panel</h2></section>\n<!-- ==== APP PANELS END ==== -->')
        mod = os.path.join(OUT, f'pig-mod-{size}.html'); open(mod, 'w', encoding='utf-8').write(html)
        pg.set_input_files('#appIn', mod); pg.wait_for_timeout(900)
        check('Opened' in pg.inner_text('#startMsg') and 'Keeping' in pg.inner_text('#keepNote'), 'opening an app to upgrade')
        check(pg.input_value('#f-code') == 'PIG', 'its spec fills the form')
        pg.fill('#f-version', '1.1'); pg.fill('#f-changes', 'Custom readout.'); pg.wait_for_timeout(900)
        check(fr.locator('#myPanel').count() == 1, 'preview keeps the app panel')
        with pg.expect_download() as d: pg.click('#getApp')
        app2 = os.path.join(OUT, f'pig-1.1-{size}.html'); d.value.save_as(app2)
        h2 = open(app2, encoding='utf-8').read()
        check(d.value.suggested_filename == 'pig-1.1.html' and 'Custom readout' in h2 and 'id="myPanel"' in h2 and '"version": "1.1"' in h2, 'upgraded app keeps its code and panel, with the new version')
        # the upgraded app runs its own code
        c2 = br.new_context(viewport={'width': w, 'height': h}); a = c2.new_page(); aerr = []
        a.on('pageerror', lambda e: aerr.append(str(e))); a.on('console', lambda m: aerr.append(m.text) if m.type == 'error' else None)
        a.goto('file://' + app2); a.wait_for_timeout(300)
        a.set_input_files('#empty .fileIn', os.path.join(HERE, 'pics', 'scene.png')); a.wait_for_timeout(700)
        a.locator('#board').scroll_into_view_if_needed(); b = a.locator('#board').bounding_box(); a.mouse.click(b['x'] + b['width'] / 2, b['y'] + b['height'] / 2); a.wait_for_timeout(100)
        check(a.inner_text('#hudName').startswith('Custom readout'), 'the app\'s own hook runs: ' + a.inner_text('#hudName'))
        check(a.locator('#aboutList li').text_content() == 'Custom readout.', 'About shows the new change')
        check(not aerr, 'upgraded app has no console errors: ' + '; '.join(aerr[:3])); c2.close()
        # a file that wasn't made by the generator
        pg.set_input_files('#appIn', os.environ.get('NOT_GENERATED_APP', os.path.join(ROOT, 'README.md'))); pg.wait_for_timeout(400)
        check('wasn’t made by Manifest' in pg.inner_text('#startMsg'), 'a file it didn’t make is refused: ' + pg.inner_text('#startMsg'))
        # 1.10.4 (ARL round 1, F1, F2): damaged app files are refused with a message that is shown and read out; the form stays
        before = (pg.input_value('#f-code'), pg.input_value('#f-name'), pg.input_value('#f-version'))
        for f, want in [*[(os.path.join(OUT, 'bad-spec-%s.html' % n), 'damaged') for n in ('null', 'a-list', 'a-string', 'a-number', 'empty', 'broken-JSON')],
                        (os.path.join(OUT, 'bad-p-code.html'), 'APP CODE'), (os.path.join(OUT, 'bad-p-css.html'), 'APP CSS'), (plainhtml, 'made by Manifest')]:
            n0 = len(errs); pg.evaluate('for (const id of ["startMsg", "sr"]) document.getElementById(id).textContent = ""')
            pg.set_input_files('#appIn', f)   # 1.16: wait for the message to be read out (up to 5 s), not a fixed time, which a slow computer can miss
            try: pg.wait_for_function('() => { const m = document.getElementById("startMsg").textContent; return m && document.getElementById("sr").textContent === m }', timeout=5000)
            except Exception: pass   # the check below then says what is missing
            msg = pg.inner_text('#startMsg'); now = (pg.input_value('#f-code'), pg.input_value('#f-name'), pg.input_value('#f-version'))
            check(want in msg and now == before and pg.inner_text('#sr') == msg and len(errs) == n0, f'{os.path.basename(f)}: refused, read out, form unchanged, no page error: {msg[:70]}'
                  + ('' if pg.inner_text('#sr') == msg else ' (read out: ' + repr(pg.inner_text('#sr')[:70]) + ')') + ('' if now == before else f' (form: {before} became {now})') + ''.join(' (page error: ' + e[:120] + ')' for e in errs[n0:]))
        # 1.10.4 (ChatGPT D2): opening an app and downloading it straight away gives back the same spec
        pg.set_input_files('#appIn', id_app); pg.wait_for_timeout(900)
        with pg.expect_download() as d: pg.click('#getApp')
        rt = os.path.join(OUT, f'comma-check-again-{size}.html'); d.value.save_as(rt); got = json.loads(node(CLI, 'spec', rt).stdout)
        check(all(got[k] == id_spec[k] for k in ('palette', 'boards', 'sets')), 'an app opened and downloaded again keeps colour names with commas, board ids and sets')
        pg.fill('#f-boards', pg.input_value('#f-boards') + '\nThird board, 6 × 6'); pg.wait_for_timeout(800)
        with pg.expect_download() as d: pg.click('#getApp')
        d.value.save_as(rt); got = json.loads(node(CLI, 'spec', rt).stdout)
        check([b['id'] for b in got['boards']] == ['small-stable', 'large-stable', 'third-board'] and got['palette'] == id_spec['palette'], 'after editing the boards, the old boards keep their ids: ' + ', '.join(b['id'] for b in got['boards']))
        pg.click('#useExample'); pg.wait_for_timeout(800)
        # 1.10.4 (F5): when the app can't be made, nothing can be downloaded until it can again
        downloads = []; pg.on('download', lambda d: downloads.append(d))
        pg.evaluate("window.__gen=AppGen.generate;AppGen.generate=()=>{throw new Error('made to fail for the test')};0")
        pg.fill('#f-name', 'Pixel Image Generator 2'); pg.wait_for_timeout(800)
        DL = ['#getApp', '#getApp2', '#getSpec', '#getWeb', '#saveBrief', '#saveTest']
        check(all(pg.is_disabled(b) for b in DL) and 'could not be made' in pg.inner_text('#pvMsg'), 'a failed build turns the downloads off: ' + pg.inner_text('#pvMsg'))
        pg.evaluate("for(const id of ['getApp','getSpec','getWeb'])document.getElementById(id).click()"); pg.wait_for_timeout(1200)
        check(not downloads, 'and nothing downloads (%d)' % len(downloads))
        pg.evaluate("AppGen.generate=window.__gen;0"); pg.fill('#f-name', 'Pixel Image Generator'); pg.wait_for_timeout(800)
        check(not any(pg.is_disabled(b) for b in DL) and pg.inner_text('#dlMsg') == '', 'the downloads come back when the app can be made')
        # 1.11: games are made here too. New game, change it, download it, add its own code, open it again and upgrade it
        pg.click('[data-preset=one]'); pg.wait_for_timeout(1000)
        check(pg.input_value('#f-code') == 'GAME' and pg.is_visible('#gameBox') and not pg.is_visible('#sizeBox') and 'game' in pg.inner_text('#kindNote'), 'New game: the Game section shows, the picture sections hide')
        check(fr.locator('#c').count() == 1 and fr.locator('#overlay').count() == 1, 'the preview runs the game (its canvas and menu)')
        pg.click('#f-name'); pg.keyboard.type(' X'); pg.wait_for_timeout(1100); pg.keyboard.type('Y'); pg.wait_for_timeout(700)
        check(pg.input_value('#f-name') == 'New Game XY' and pg.evaluate('document.activeElement.id') == 'f-name', 'typing in the form while the game preview remakes keeps the focus in the form')
        pg.fill('#f-code', 'GMX'); pg.fill('#f-name', 'Game Check'); pg.fill('#f-story', 'A square runs. Catch it.')
        pg.click('[data-orient="sideways"]'); pg.fill('#f-buttons', 'J | JUMP\nD | DASH | rgba(167,139,250,.92) | #1e1240'); pg.check('#f-music'); pg.fill('#f-prog', 'Course'); pg.check('#f-wide'); pg.fill('#f-desc', 'A square to catch.'); pg.wait_for_timeout(900)
        wide = pg.get_attribute('#pv', 'srcdoc'); check('#hud{max-width:none}' in wide and '<meta name="claude:search" content="A square to catch.">' in wide, 'a wide top bar and a description go into the game')
        check(fr.locator('#bJ').count() == 1 and fr.locator('#bD').count() == 1, 'round buttons from the form are in the game')
        check('GMX: Game Check' in pg.input_value('#briefText') and 'game core' in pg.input_value('#briefText') and 'Music button' in pg.input_value('#testText'), 'both briefs are the game briefs')
        with pg.expect_download() as d: pg.click('#getApp')
        check(d.value.suggested_filename == 'gmx-0.1.html' and pg.inner_text('#getApp') == 'Download game', 'the game downloads: ' + d.value.suggested_filename)
        g1 = os.path.join(OUT, f'gmx-{size}.html'); d.value.save_as(g1)
        gs = json.loads(node(CLI, 'spec', g1).stdout)
        check(gs['kind'] == 'game' and gs['orientation'] == 'sideways' and gs['music'] is True and [b['id'] for b in gs['controls']['buttons']] == ['J', 'D']
              and gs['controls']['buttons'][1]['bg'] == 'rgba(167,139,250,.92)' and gs['hud']['progress']['label'] == 'Course' and gs['story'] == 'A square runs. Catch it.', 'the downloaded game carries the form\'s choices')
        with pg.expect_download() as d: pg.click('#getSpec')
        gspec = os.path.join(OUT, f'gmx-spec-{size}.json'); d.value.save_as(gspec)
        check(d.value.suggested_filename == 'gmx-spec.json' and json.load(open(gspec))['kind'] == 'game', 'the game\'s spec downloads')
        with pg.expect_download() as d: pg.click('#getWeb')
        check(d.value.suggested_filename == 'gmx-web-folder.zip', 'the game\'s web folder downloads')
        gh = open(g1, encoding='utf-8').read().replace('/* ==== APP CODE END ==== */', "GAME.how=()=>'<p id=\"myHow\">Catch the square.</p>';\n/* ==== APP CODE END ==== */")
        gh = gh.replace('<!-- ==== APP PANELS END ==== -->', '<div id="myGamePanel" hidden></div>\n<!-- ==== APP PANELS END ==== -->')
        gmod = os.path.join(OUT, f'gmx-mod-{size}.html'); open(gmod, 'w', encoding='utf-8').write(gh)
        pg.click('#useExample'); pg.wait_for_timeout(800)
        check(pg.is_visible('#sizeBox') and not pg.is_visible('#gameBox'), 'back to a picture app: the Game section hides')
        pg.set_input_files('#appIn', gmod); pg.wait_for_timeout(1000)
        check('Opened the game' in pg.inner_text('#startMsg') and 'Keeping the game' in pg.inner_text('#keepNote') and pg.input_value('#f-code') == 'GMX', 'a game file opens to upgrade: ' + pg.inner_text('#startMsg'))
        check(pg.input_value('#f-story') == 'A square runs. Catch it.' and pg.get_attribute('[data-orient="sideways"]', 'aria-pressed') == 'true' and pg.is_checked('#f-music') and pg.is_checked('#f-wide') and pg.input_value('#f-desc') == 'A square to catch.', 'its spec fills the Game section')
        check(fr.locator('#myGamePanel').count() == 1, 'the preview keeps the game\'s own panel')
        pg.fill('#f-version', '0.2'); pg.fill('#f-changes', 'Catch the square.'); pg.wait_for_timeout(900)
        with pg.expect_download() as d: pg.click('#getApp')
        g2 = os.path.join(OUT, f'gmx-0.2-{size}.html'); d.value.save_as(g2); h2 = open(g2, encoding='utf-8').read()
        check(d.value.suggested_filename == 'gmx-0.2.html' and 'myHow' in h2 and 'id="myGamePanel"' in h2 and '"version": "0.2"' in h2
              and json.loads(node(CLI, 'spec', g2).stdout)['controls']['buttons'][1]['bg'] == 'rgba(167,139,250,.92)', 'the upgraded game keeps its own code and panel, its button colours, and has the new version')
        c4 = br.new_context(viewport={'width': w, 'height': h}); a = c4.new_page(); aerr = []
        a.on('pageerror', lambda e: aerr.append(str(e))); a.on('console', lambda m: aerr.append(m.text) if m.type == 'error' else None)
        a.goto('file://' + g2); a.wait_for_timeout(500)
        check(a.locator('#myHow').count() == 1 and not aerr, 'the upgraded game runs its own code, with no console errors: ' + '; '.join(aerr[:3])); c4.close()
        # a game spec opens, and a picture app's kept code isn't carried into it
        pg.set_input_files('#appIn', mod); pg.wait_for_timeout(900)
        check('Keeping the app' in pg.inner_text('#keepNote'), 'a picture app is open with its own code kept')
        pg.set_input_files('#specIn', gspec); pg.wait_for_timeout(900)
        check(pg.input_value('#f-code') == 'GMX' and 'no longer kept' in pg.inner_text('#startMsg') and pg.inner_text('#keepNote') == '' and fr.locator('#c').count() == 1, 'a game spec opens without the picture app\'s code: ' + pg.inner_text('#startMsg'))
        pg.reload(); pg.wait_for_timeout(900)
        check(pg.input_value('#f-code') == 'GMX' and pg.is_visible('#gameBox'), 'a game draft is kept after a reload')
        check(all(k.startswith('mnfst:') for k in pg.evaluate('Object.keys(localStorage)')), 'the page keeps its work under mnfst: keys')
        pg.click('#useExample'); pg.wait_for_timeout(800)
        check(pg.inner_text('#keepNote') == '' and fr.locator('#appTitle').inner_text().startswith('TIG'), 'example drops the kept code')
        pg.reload(); pg.wait_for_timeout(800)
        check(pg.input_value('#f-code') == 'TIG', 'draft is kept after a reload')
        if size == 'desktop':
            for kind, f in evil.items():
                c3 = br.new_context(); e = c3.new_page(); eerr = []; e.on('pageerror', lambda x: eerr.append(str(x)))
                e.goto('file://' + f); e.wait_for_timeout(400)
                check(e.evaluate('window.__pwned') is None and not eerr and 'Evil */' in e.title(), f'{kind}: a name with */ and </script> in it stays text (no script runs, no errors)'); c3.close()
        if size == 'phone': pg.click('[data-pv="phone"]')
        pg.screenshot(path=os.path.join(OUT, f'generator-{size}.png'))
        check(not errs, 'no console errors: ' + '; '.join(errs[:3])); ctx.close()
    # 1.24: a spec whose story is too long says so when it's opened, until the form is changed; a picture app keeps its description
    ctx = br.new_context(); pg = ctx.new_page(); pg.goto('file://' + PAGE); pg.wait_for_timeout(500)
    longs = os.path.join(OUT, 'long-story.json'); json.dump({'kind': 'game', 'code': 'LONG', 'name': 'Long', 'story': 'word ' * 100}, open(longs, 'w'))
    pg.set_input_files('#specIn', longs); pg.wait_for_timeout(900); check('The story is longer than 400 characters' in pg.inner_text('#pvMsg'), 'a story that is cut short says so on the page')
    pg.fill('#f-story', 'Short.'); pg.wait_for_timeout(900); check('longer than' not in pg.inner_text('#pvMsg'), 'and stops saying so once it is changed')
    desc = os.path.join(OUT, 'desc.json'); json.dump({'code': 'DSC', 'name': 'Desc', 'description': 'What it is.'}, open(desc, 'w'))
    pg.set_input_files('#specIn', desc); pg.wait_for_timeout(900); check(pg.input_value('#f-desc') == 'What it is.' and 'content="What it is."' in pg.get_attribute('#pv', 'srcdoc'), 'a picture app keeps its description'); ctx.close()
    # 1.11: the page's code is MNFST. Work saved under gen: (and appgen:, before 1.6.1) moves across once; a newer mnfst: copy wins
    ctx = br.new_context(); pg = ctx.new_page(); pg.goto('file://' + PAGE); pg.wait_for_timeout(500)
    pg.evaluate("""localStorage.clear();localStorage.setItem('gen:draft',JSON.stringify({spec:{code:'OLDG',name:'Saved Before'},regions:null,from:''}));
      localStorage.setItem('gen:ui',JSON.stringify({gName:false}));localStorage.setItem('appgen:x','1');localStorage.setItem('mnfst:x','2');0""")
    pg.reload(); pg.wait_for_timeout(800); ks = sorted(pg.evaluate('Object.keys(localStorage)'))
    check(pg.input_value('#f-code') == 'OLDG' and not pg.evaluate("document.querySelector('[data-ui=gName]').open"), 'work saved under gen: opens after the move')
    check(all(k.startswith('mnfst:') for k in ks) and pg.evaluate("localStorage.getItem('mnfst:x')") == '2', 'the old keys are gone and the newer mnfst: copy won: ' + ', '.join(ks)); ctx.close()
    br.close()
print('\n' + ('All checks passed.' if not fails else f'{len(fails)} checks failed.')); sys.exit(1 if fails else 0)
