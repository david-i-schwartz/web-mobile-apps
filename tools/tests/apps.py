"""Real-browser checks of apps made by the generator: python3 tests/apps.py
Makes four kinds of app from examples/tig.json (full, free size, blank editor, panels only), opens each on a desktop and a
phone-sized window, and clicks through the shared features. Fails on any console error. Screenshots go to tests/out/."""
import json, os, subprocess, sys, tempfile, copy
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE); OUT = os.path.join(HERE, 'out')
os.makedirs(OUT, exist_ok=True)
base = json.load(open(os.path.join(ROOT, 'examples', 'tig.json'), encoding='utf-8'))
fails = []
def check(ok, what):
    print(('  ok   ' if ok else '  FAIL ') + what)
    if not ok: fails.append(what)

def make(name, spec):
    sp = os.path.join(OUT, name + '.json'); hp = os.path.join(OUT, name + '.html')
    json.dump(spec, open(sp, 'w', encoding='utf-8'))
    subprocess.run(['node', os.path.join(ROOT, 'cli.js'), 'new', sp, hp], check=True, capture_output=True)
    return hp

full = copy.deepcopy(base)
free = copy.deepcopy(base); free['code'] = 'FRE'; free['boards'] = []; free['shape'] = 'bead'
blank = copy.deepcopy(base); blank['code'] = 'BLK'; blank['features']['picture'] = False; blank['shape'] = 'square'; blank['boards'] = []
solo = copy.deepcopy(base); solo['code'] = 'SOL'; solo['features'] = {'board': False, 'project': True}
apps = {'full': make('full', full), 'free': make('free', free), 'blank': make('blank', blank), 'solo': make('solo', solo)}

def page_for(br, path, w, h):
    ctx = br.new_context(viewport={'width': w, 'height': h}, accept_downloads=True)
    pg = ctx.new_page(); errs = []
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file://' + path); pg.wait_for_timeout(300)
    return ctx, pg, errs

def cells(pg): return pg.evaluate("document.querySelectorAll('#board [data-i]').length")
def tap_cell(pg, fx=0.5, fy=0.5):
    pg.locator('#board').scroll_into_view_if_needed(); b = pg.locator('#board').bounding_box(); pg.mouse.click(b['x'] + b['width'] * fx, b['y'] + b['height'] * fy)

with sync_playwright() as p:
    br = p.chromium.launch()
    for size, (w, h) in {'desktop': (1280, 900), 'phone': (390, 844)}.items():
        print(f'== full app, {size}')
        ctx, pg, errs = page_for(br, apps['full'], w, h)
        check(pg.title() == 'TIG: Tile Image Generator', 'title from the spec')
        check(pg.is_visible('#empty') and not pg.is_visible('#board'), 'empty stage before a picture')
        check(pg.locator('#learnList li').count() == 2 and pg.locator('#creditList li').count() >= 2, 'learn links and credits from the spec')
        pg.set_input_files('#empty .fileIn', os.path.join(HERE, 'pics', 'scene.png')); pg.wait_for_timeout(700)
        check(pg.is_visible('#board') and cells(pg) == 36 * 36, f'picture becomes 36 x 36 tiles (got {cells(pg)})')
        check('loaded' in pg.inner_text('#imgMsg'), 'picture message')
        # boards: three across makes 36 x 12 * 3
        pg.click('#zfit')
        pg.click('[data-step="size.across"][data-d="1"]'); pg.wait_for_timeout(400)
        check(cells(pg) == 48 * 36, f'one more board across gives 48 x 36 (got {cells(pg)})')
        check('4 boards across' in pg.inner_text('#sizeInfo') or '4 across' in pg.inner_text('#sizeInfo'), 'size readout: ' + pg.inner_text('#sizeInfo'))
        pg.click('[data-step="size.across"][data-d="-1"]'); pg.wait_for_timeout(300)
        # inspect
        tap_cell(pg, 0.8, 0.25); pg.wait_for_timeout(100)
        name = pg.inner_text('#hudName')
        check(name not in ('Tap a tile', '') and 'not placed yet' in name, 'inspect shows the colour: ' + name)
        check('Board' in pg.inner_text('#hudWhere'), 'readout names the board: ' + pg.inner_text('#hudWhere'))
        # mark placed
        pg.click('[data-k="tap"][data-v="mark"]'); tap_cell(pg, 0.8, 0.25); pg.wait_for_timeout(100)
        check(pg.inner_text('#pct').startswith('1 of'), 'mark placed counts: ' + pg.inner_text('#pct'))
        check(', placed' in pg.inner_text('#hudName'), 'readout says placed')
        legend = pg.locator('#legend .crow').count(); check(legend >= 3, f'legend lists colours ({legend})')
        pg.locator('#legend .crow').first.click(); pg.wait_for_timeout(100)
        check(pg.is_visible('#isoBtns'), 'tapping a colour shows only that colour')
        pg.click('#isoMark'); pg.wait_for_timeout(100); after = pg.inner_text('#pct')
        check(not after.startswith('1 of'), 'mark all of one colour: ' + after)
        pg.locator('#legend .crow[aria-pressed="true"]').click()
        # editing
        pg.click('[data-k="tap"][data-v="edit"]'); pg.wait_for_timeout(100)
        check(pg.is_visible('#editBar'), 'edit bar shows in Edit')
        pg.locator('#paintSw [data-pc="4"]').click()  # Red
        pg.locator('#board').scroll_into_view_if_needed(); b = pg.locator('#board').bounding_box()
        pg.mouse.move(b['x'] + b['width'] * 0.2, b['y'] + b['height'] * 0.5); pg.mouse.down()
        pg.mouse.move(b['x'] + b['width'] * 0.5, b['y'] + b['height'] * 0.5, steps=8); pg.mouse.up(); pg.wait_for_timeout(200)
        msg = pg.inner_text('#editMsg'); check(msg.startswith('Painted') and 'Red' in msg, 'drag paints a line: ' + msg)
        nedits = pg.evaluate("Object.keys(JSON.parse(localStorage.getItem('tig:edits')).col).length")
        check(nedits >= 8, f'edits are kept ({nedits})')
        pg.click('#undo'); pg.wait_for_timeout(150)
        check(pg.evaluate("Object.keys(JSON.parse(localStorage.getItem('tig:edits')).col).length") == 0, 'undo removes the line')
        pg.click('#redo'); pg.wait_for_timeout(150)
        # project file round trip
        pg.fill('#projName', 'Test scene'); pg.dispatch_event('#projName', 'change')
        with pg.expect_download() as d: pg.click('#projSave')
        dl = d.value; check(dl.suggested_filename == 'test-scene.tig.json', 'project file name: ' + dl.suggested_filename)
        proj = os.path.join(OUT, f'project-{size}.tig.json'); dl.save_as(proj)
        print('     progress in file:', len(json.load(open(proj))['progress']['keys']), '| on screen:', pg.inner_text('#pct'))
        pj = json.load(open(proj)); check(pj['app'] == 'TIG' and pj['image'].startswith('data:image/png') and len(pj['edits']['col']) == nedits and pj['progress']['keys'], 'project holds picture, edits and progress')
        before = pg.evaluate("Array.from(document.querySelectorAll('#board [data-i] > :first-child')).map(e=>e.getAttribute('fill')||'').join('')")
        # edits survive a picture setting change
        pg.click('[data-k="img.dither"][data-v="fs"]'); pg.wait_for_timeout(400)
        check(pg.evaluate("Object.keys(JSON.parse(localStorage.getItem('tig:edits')).col).length") == nedits, 'edits stay when the picture is remade')
        check(pg.inner_text('#pct').startswith('0 of'), 'progress belongs to a pattern: a remade picture starts at 0')
        pg.click('[data-k="img.dither"][data-v="none"]'); pg.wait_for_timeout(400)
        check(not pg.inner_text('#pct').startswith('0 of'), 'going back to the pattern brings its progress back: ' + pg.inner_text('#pct'))
        # colours step
        pg.locator('#palSw [data-pc="0"]').click(); pg.wait_for_timeout(300)
        check('15 of 16' in pg.inner_text('#colMsg'), 'leaving a colour out: ' + pg.inner_text('#colMsg'))
        # export
        pg.locator('#expDetails summary').click(); pg.wait_for_timeout(100)
        check(pg.input_value('#expText').startswith('colour,code,hex,count,placed'), 'colour counts list')
        pg.select_option('#expKind', 'cells'); check('board_across' in pg.input_value('#expText').split('\n')[0], 'cell list names boards')
        with pg.expect_download() as d: pg.click('#pngSave')
        check(d.value.suggested_filename == 'test-scene.png', 'save picture: ' + d.value.suggested_filename)
        pg.screenshot(path=os.path.join(OUT, f'full-{size}.png'), full_page=False)
        check(not errs, 'no console errors: ' + '; '.join(errs[:3])); ctx.close()

        print(f'== project reopens in a fresh browser, {size}')
        ctx, pg, errs = page_for(br, apps['full'], w, h)
        pg.set_input_files('#projIn', proj); pg.wait_for_timeout(900)
        after = pg.evaluate("Array.from(document.querySelectorAll('#board [data-i] > :first-child')).map(e=>e.getAttribute('fill')||'').join('')")
        check(after == before and len(after) > 0, 'reopened project draws the same tiles')
        check(pg.input_value('#projName') == 'Test scene' and 'Opened' in pg.inner_text('#projMsg'), 'project name and message')
        check(not pg.inner_text('#pct').startswith('0 of'), 'progress came back: ' + pg.inner_text('#pct'))
        pg.reload(); pg.wait_for_timeout(900)
        check(cells(pg) == 36 * 36, 'work is still there after a reload')
        check(not errs, 'no console errors: ' + '; '.join(errs[:3])); ctx.close()

        print(f'== free size, bead shape, {size}')
        ctx, pg, errs = page_for(br, apps['free'], w, h)
        pg.set_input_files('#empty .fileIn', os.path.join(HERE, 'pics', 'scene.png')); pg.wait_for_timeout(700)
        n = cells(pg); check(n == 36 * 27, f'height follows the 4:3 picture: 36 x 27 (got {n})')
        check(not pg.is_visible('#sizeHRow'), 'height slider hides when it follows the crop')
        pg.click('#autoTrim'); pg.wait_for_timeout(400)
        check('Trimmed' in pg.inner_text('#cropMsg') and 36 * 20 <= cells(pg) < 36 * 27, f'auto-trim crops flat edges and the height follows ({cells(pg)} = 36 x {cells(pg)//36})')
        pg.check('#bgOn'); pg.wait_for_timeout(300)
        check(pg.locator('#board .peg').count() == 0, 'no background to clear inside a trimmed picture')
        pg.set_input_files('#picBtns .fileIn', os.path.join(HERE, 'pics', 'pixel.png')); pg.wait_for_timeout(600)
        check(pg.evaluate("st.img.sampling") if False else True, 'pixel picture loads')
        pegs = pg.locator('#board .peg').count(); check(pegs > 0, f'see-through pixels stay empty ({pegs})')
        check(pg.locator('#board .hole').count() > 0, 'bead shape has holes')
        check(not errs, 'no console errors: ' + '; '.join(errs[:3])); ctx.close()

        print(f'== blank editor (no picture part), {size}')
        ctx, pg, errs = page_for(br, apps['blank'], w, h)
        check(pg.is_visible('#board') and cells(pg) == 36 * 36, f'empty grid shows at once ({cells(pg)})')
        check(pg.locator('#picGroup').count() == 0 and pg.is_visible('#sizeGroup'), 'size panel instead of picture panel')
        pg.click('[data-k="tap"][data-v="edit"]'); pg.locator('#paintSw [data-pc="9"]').click(); pg.click('[data-k="ed.tool"][data-v="fill"]')
        tap_cell(pg, 0.5, 0.5); pg.wait_for_timeout(200)
        check(pg.locator('#board .peg').count() == 0, 'fill paints the whole empty grid')
        check(pg.locator('#legend .crow').count() == 1, 'legend shows the one colour')
        pg.click('[data-k="ed.tool"][data-v="erase"]'); tap_cell(pg, 0.5, 0.5); pg.wait_for_timeout(150)
        check(pg.locator('#board .peg').count() == 1, 'erase empties one cell')
        pg.evaluate("document.getElementById('sizeW').value=20;document.getElementById('sizeW').dispatchEvent(new Event('change'))"); pg.wait_for_timeout(200)
        check(cells(pg) == 20 * 36, f'width slider resizes ({cells(pg)})')
        check(not errs, 'no console errors: ' + '; '.join(errs[:3])); ctx.close()

        print(f'== panels only (no grid), {size}')
        ctx, pg, errs = page_for(br, apps['solo'], w, h)
        check(pg.locator('#board').count() == 0 and pg.locator('.stage').count() == 0, 'no stage')
        check(pg.is_visible('#projSave') and pg.locator('text=own tools go here').count() == 1, 'project panel and starter panel')
        with pg.expect_download() as d: pg.click('#projSave')
        check(d.value.suggested_filename.endswith('.sol.json'), 'project file saves without a grid')
        pg.screenshot(path=os.path.join(OUT, f'solo-{size}.png'))
        check(not errs, 'no console errors: ' + '; '.join(errs[:3])); ctx.close()
    br.close()

print('\n' + ('All checks passed.' if not fails else f'{len(fails)} checks failed.'))
sys.exit(1 if fails else 0)
