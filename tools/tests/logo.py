#!/usr/bin/env python3
"""The logo beside the title (Manifest 1.28): python3 tests/logo.py
Makes apps and games with short and long names, opens each as a saved file (no server, no network) on a small phone, a phone and a
computer, light and dark, and measures: the logo is there and is the Home Screen icon's picture, it sits left of the title, their middles level
however many lines the title takes, every wrapped line starts under the first one, and nothing runs off the screen."""
import json, pathlib, subprocess, sys, tempfile
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
TMP = pathlib.Path(tempfile.mkdtemp()); fails = []
def check(ok, what):
    print(('ok   ' if ok else 'FAIL ') + what)
    if not ok: fails.append(what)
NAMES = [('AB', 'Dig', '#0E7C7B'), ('TRAVEL', 'The Very Long Travel Expense Packet Name', '#F2C230'), ('W0RD', 'Incomprehensibilities Explained', '#B93C0B')]
MEASURE = """async () => { const h = document.querySelector('.logo-h'), b = h.getBoundingClientRect(), cs = getComputedStyle(h), r = document.createRange();
  r.selectNodeContents(h); const rows = {}; for (const q of r.getClientRects()) if (q.width) { const k = Math.round(q.top); rows[k] = rows[k] || {top: q.top, bottom: q.bottom, left: q.left, right: q.right};
    rows[k].left = Math.min(rows[k].left, q.left); rows[k].right = Math.max(rows[k].right, q.right) }
  const im = new Image(); im.src = cs.backgroundImage.slice(5, -2).replace(/\\\\"/g, '"'); await im.decode(); const c = document.createElement('canvas'); c.width = c.height = 192;
  const g = c.getContext('2d'); g.drawImage(im, 0, 0, 192, 192);
  return {x: b.x, y: b.y, right: b.right, h: b.height, size: parseFloat(cs.backgroundSize), pos: cs.backgroundPosition, lines: Object.values(rows).sort((a, z) => a.top - z.top), over: document.documentElement.scrollWidth - innerWidth,
    pixels: [...g.getImageData(0, 0, 192, 192).data]} }"""
ICON = "const W=require('./web.js');process.stdout.write(JSON.stringify([...W.iconPixels(192,process.argv[1],process.argv[2])]))"
with sync_playwright() as p:
    br = p.chromium.launch()
    for code, name, accent in NAMES:
        icon = json.loads(subprocess.run(['node', '-e', ICON, code, accent], cwd=ROOT, capture_output=True, text=True, check=True).stdout)
        for kind in ('app', 'game'):
            spec = {'code': code, 'name': name, 'accent': accent, 'tagline': 'A test.', 'changes': ['First.']}
            spec.update({'kind': 'game'} if kind == 'game' else {'features': {k: False for k in ('board', 'picture', 'edit', 'progress', 'project', 'export')}})
            sp, out = TMP / 'spec.json', TMP / f'{code}-{kind}.html'; sp.write_text(json.dumps(spec))
            subprocess.run(['node', 'cli.js', 'new', str(sp), str(out)], cwd=ROOT, check=True, capture_output=True)
            for w, h, dark in ((320, 640, False), (390, 844, True), (1280, 900, False)):
                c = br.new_context(viewport={'width': w, 'height': h}, color_scheme='dark' if dark else 'light', offline=True)
                pg = c.new_page(); bad = []; pg.on('pageerror', lambda e: bad.append(str(e))); pg.goto(out.as_uri()); pg.wait_for_timeout(250)
                m = pg.evaluate(MEASURE); L = m['lines']; who = f'{code} {kind} {w} px'
                # the middle, away from the rounded corners and soft edges: nearly every pixel is the same as the icon's
                same = n = 0
                for y in range(30, 162, 2):
                    for x in range(12, 180, 2):
                        i = (y * 192 + x) * 4; n += 1; same += max(abs(m['pixels'][i + k] - icon[i + k]) for k in range(3)) < 90
                check(same / n > 0.97, f'{who}: the logo is the Home Screen icon ({same / n:.1%} alike)')
                check(all(l['left'] >= m['x'] + m['size'] + 8 for l in L), f'{who}: the title is right of the logo on all {len(L)} lines')
                check(max(l['left'] for l in L) - min(l['left'] for l in L) < 1.5, f'{who}: every line starts under the first')
                mid = (L[0]['top'] + L[-1]['bottom']) / 2 - (m['y'] + m['h'] / 2)
                check(abs(mid) < 2 and m['pos'] == '0px 50%', f'{who}: the logo and the whole title have their middles level ({mid:.1f} px off, {len(L)} lines)')
                check(m['h'] >= m['size'] and m['over'] <= 0 and max(l['right'] for l in L) <= m['right'] + 1 and not bad, f'{who}: it all fits, with no errors')
                if code == 'TRAVEL' and w < 600: check(len(L) > 1, f'{who}: the long name does wrap ({len(L)} lines)')
                c.close()
    br.close()
print(f'{len(fails)} failed.' if fails else 'All checks passed.'); sys.exit(1 if fails else 0)
