"""Core 1.7.2 checks (ARL round 1 F4, A11Y G01): no button inside a <summary>. A section's ? sits just after its </summary>,
shows at the end of the heading while the section is open, opens its help without folding the section, and has its own
place in the keyboard order. Checked on TIG (examples/tig-<core version>.html), the generator page, an app whose own
panels were written the old way (? inside the summary: the generator moves it), at desktop and phone sizes, light and dark.
python3 tests/summary.py [kit folder]   (the kit folder defaults to this one; on Manifest 1.11 these checks fail)"""
import json, os, subprocess, sys
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ver = lambda k: json.loads(subprocess.run(['node', '-e', f'console.log(JSON.stringify(require("./generate.js").{k}))'], cwd=ROOT, capture_output=True, text=True).stdout)
TIG = os.path.join(ROOT, 'examples', 'tig-%s.html' % ver('CORE_VERSION'))
GEN = os.path.join(ROOT, 'dist', 'manifest-%s.html' % ver('GEN_VERSION'))
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out'); os.makedirs(OUT, exist_ok=True)
OLD = os.path.join(OUT, 'old-style-panel.html')
if not os.path.exists(TIG):   # a copy of the kit without examples/tig-*.html (the sites' tools/): make TIG from its spec
    TIG = os.path.join(OUT, 'tig-made.html')
    subprocess.run(['node', 'cli.js', 'new', os.path.join('examples', 'tig.json'), TIG], cwd=ROOT, check=True, capture_output=True)
# an app whose own panel has its ? inside the summary, the way the brief asked for it before core 1.7.2
subprocess.run(['node', '-e', r'''
const G=require("./generate.js"),fs=require("fs"),files={};for(const f of G.coreFiles)files[f]=fs.readFileSync(f,"utf8");
const panels='    <details class="group" id="mySec" data-ui="mySec" open><summary><h2>My Tools <button type="button" class="q" aria-expanded="false" aria-controls="t-mine" aria-label="Help: my tools">?</button></h2></summary>\n      <div class="sub tip" id="t-mine" hidden><p>Help for my tools.</p></div>\n      <p>My own tools.</p>\n    </details>';
fs.writeFileSync(process.argv[1],G.generate({code:"OLDP",name:"Old Panel",features:{board:false}},files,{css:"",stage:"",panels,code:""}).html)''', OLD], cwd=ROOT, check=True)
bad = 0
def check(c, m):
    global bad
    if not c: bad += 1
    print(('  ok   ' if c else '  FAIL ') + m)
INSIDE = "[...document.querySelectorAll('summary button, summary input, summary select, summary textarea, summary a[href], summary [tabindex]')].length"
with sync_playwright() as p:
    br = p.chromium.launch()
    for size, (w, h), scheme in [('desktop', (1280, 900), 'light'), ('phone', (390, 844), 'dark')]:
        for name, path in [('TIG', TIG), ('the generator page', GEN), ('an app with an old-style panel', OLD)]:
            print(f'== {name}, {size}, {scheme}')
            ctx = br.new_context(viewport={'width': w, 'height': h}, color_scheme=scheme); pg = ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.goto('file://' + path); pg.wait_for_timeout(700)
            n = pg.evaluate(INSIDE)
            check(n == 0, f'no button or other control inside a <summary> ({n} found)')
            secs = pg.evaluate("[...document.querySelectorAll('details')].filter(d=>d.querySelector(':scope>.q')||d.querySelector(':scope>summary .q')).map(d=>d.dataset.ui||d.id)")
            check(len(secs) > 0, f'{len(secs)} sections have a ? ({", ".join(secs[:8])})')
            for d in pg.locator('details:has(> .q.fq)').all():
                if not d.is_visible(): continue
                d.evaluate('d=>{d.open=true}'); q = d.locator(':scope > .q.fq'); s = d.locator(':scope > summary')
                q.scroll_into_view_if_needed(); qb, sb = q.bounding_box(), s.bounding_box()
                mid = qb['y'] + qb['height'] / 2
                check(sb['y'] - 2 <= mid <= sb['y'] + sb['height'] + 2 and qb['x'] + qb['width'] <= sb['x'] + sb['width'] + 12 and qb['x'] > sb['x'] + sb['width'] / 2,
                      f'{d.get_attribute("data-ui")}: its ? sits at the end of the heading row')
                tid = q.get_attribute('aria-controls'); q.click(); pg.wait_for_timeout(120)
                check(d.evaluate('d=>d.open') and pg.is_visible('#' + tid) and q.get_attribute('aria-expanded') == 'true', f'{d.get_attribute("data-ui")}: the ? opens its help without folding the section')
                q.click(); pg.wait_for_timeout(80)
                check(pg.is_hidden('#' + tid) and q.get_attribute('aria-expanded') == 'false', f'{d.get_attribute("data-ui")}: a second tap closes it')
                vis = q.evaluate("q=>{const r=q.getBoundingClientRect(),c=getComputedStyle(q);return [Math.round(r.width),Math.round(r.height),c.backgroundClip]}")
                check(vis[0] >= 44 and vis[1] >= 44 and vis[2] == 'padding-box', f'{d.get_attribute("data-ui")}: a 44 px target with a small circle ({vis})')
                break
            # keyboard: the summary and its ? are two separate stops, summary first
            first = pg.locator('details:has(> .q.fq):visible').first
            if first.count():
                first.locator(':scope > summary').focus(); pg.keyboard.press('Tab')
                check(pg.evaluate("document.activeElement.classList.contains('fq')"), 'Tab goes from a heading to its ?')
                pg.keyboard.press('Shift+Tab'); pg.keyboard.press('Enter'); pg.wait_for_timeout(100)
                check(not first.evaluate('d=>d.open'), 'Enter on the heading still folds the section')
                check(not first.locator(':scope > .q.fq').is_visible(), 'a folded section shows only its heading')
                pg.keyboard.press('Enter'); pg.wait_for_timeout(100)
            check(not errs, 'no page errors ' + str(errs[:2])); ctx.close()
    # the generator moves the ? the same way when it reads an old app and makes it again
    print('== upgrading the old-style app keeps its moved ? and nothing else changes')
    r = subprocess.run(['node', 'cli.js', 'upgrade', OLD, OLD + '.2.html'], cwd=ROOT, capture_output=True, text=True)
    html = open(OLD + '.2.html', encoding='utf-8').read() if r.returncode == 0 else ''
    check('<summary><h2>My Tools</h2></summary><button type="button" class="q fq"' in html and html.count('class="q fq" aria-expanded="false" aria-controls="t-mine"') == 1, 'upgrading again leaves one ? after the summary')
    br.close()
print('\nAll checks passed.' if not bad else f'\n{bad} checks failed.')
sys.exit(1 if bad else 0)
