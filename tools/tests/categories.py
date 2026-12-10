"""Manifest 1.12 checks: a site's categories. With "categories" in site.json and a "category" on each app, `node cli.js site`
makes a front page of tiles (with Find an App) and a page per category in its own folder; apps keep their own folders, and an
app's ‹ button (HOME_HUB.back) goes to its first category's page. A site without categories builds as before. Mistakes stop
the build with a plain message: an unknown category, a category without a folder, a folder an app also wants, a link that
isn't https. No browser needed (tests/phones.py checks a built site with categories in a browser).
python3 tests/categories.py [kit folder]   (the kit folder defaults to this one; on Manifest 1.11.1 these checks fail)"""
import json, os, re, shutil, subprocess, sys, tempfile
ROOT = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
bad = 0
def check(c, m):
    global bad
    if not c: bad += 1
    print(('  ok   ' if c else '  FAIL ') + m)
TMP = tempfile.mkdtemp(prefix='mnfst-cats-')
TIG = os.path.join(TMP, 'tig.html')
subprocess.run(['node', os.path.join(ROOT, 'cli.js'), 'new', os.path.join(ROOT, 'examples', 'tig.json'), TIG], check=True, capture_output=True)
APP = {'name': 'Example Launcher', 'short': 'EXL', 'version': '0.1', 'date': '10 Dec 2026', 'changes': 'Test.'}
def build(cfg, name):
    d = os.path.join(TMP, name); os.makedirs(d, exist_ok=True)
    json.dump(cfg, open(os.path.join(d, 'site.json'), 'w'))
    shutil.copy(TIG, os.path.join(d, 'tig.html'))
    r = subprocess.run(['node', os.path.join(ROOT, 'cli.js'), 'site', os.path.join(d, 'site.json'), os.path.join(d, 'out')], capture_output=True, text=True)
    return d, r
read = lambda *p: open(os.path.join(*p), encoding='utf-8').read() if os.path.isfile(os.path.join(*p)) else ''
base = {'title': 'Test', 'tagline': 'Test site.', 'accent': '#3D4FB5', 'app': APP, 'sections': [{'name': 'Crafts'}],
        'readme': ['# Test', '', '__APPS__']}

print('== a site without categories builds as before')
d, r = build({**base, 'apps': [{'file': 'tig.html', 'folder': 'tig', 'section': 'Crafts'}]}, 'plain')
idx = read(d, 'out', 'index.html')
check(r.returncode == 0 and 'class="tile"' not in idx and 'id="find"' not in idx and 'class="sec"' in idx, 'sections, no tiles, no Find an App')
t = read(d, 'out', 'tig', 'index.html'); check('"url":"../"' in t and ('"back"' not in t or '"back":"../"' in t), 'the app\'s ‹ goes to the front page')

print('== a site with categories')
cats = [{'name': 'Bead & Craft', 'folder': 'bead-craft', 'accent': '#BE185D', 'blurb': 'Pattern makers.'},
        {'name': 'Empty', 'folder': 'empty', 'blurb': 'Nothing here yet.'},
        {'name': 'Elsewhere', 'link': 'https://example.org/', 'blurb': 'Another site.'}]
d, r = build({**base, 'categories': cats, 'apps': [{'file': 'tig.html', 'folder': 'tig', 'section': 'Crafts', 'category': 'Bead & Craft'}]}, 'cats')
check(r.returncode == 0, 'it builds' + ('' if r.returncode == 0 else ': ' + r.stderr.strip()))
idx = read(d, 'out', 'index.html')
tiles = re.findall(r'<a class="tile" href="([^"]+)"', idx)
check(tiles == ['bead-craft/', 'https://example.org/'], 'a tile per category with apps, and the link tile; the empty one is left out: ' + ', '.join(tiles))
check('id="find"' in idx and 'id="found" hidden' in idx and 'href="tig/"' in idx, 'Find an App, with every app listed (hidden) for it')
check(not os.path.exists(os.path.join(d, 'out', 'empty')), 'no page for an empty category')
hub = read(d, 'out', 'bead-craft', 'index.html')
check('<h1>Bead &amp; Craft</h1>' in hub and 'href="../tig/"' in hub and 'src="../tig/icon-192.png"' in hub and '<a href="../">‹ EXL</a>' in hub,
      'the category page lists TIG by ../ links, with ‹ EXL back to the front page')
check('href="../manifest.webmanifest"' in hub and 'href="../install/"' in hub and 'id="disBackup"' not in hub and 'class="tile"' not in hub,
      'it links the launcher\'s manifest and Show Me How, without the saves section or tiles')
t = read(d, 'out', 'tig', 'index.html')
check('"url":"../"' in t and '"back":"../bead-craft/"' in t, 'TIG\'s ‹ goes to bead-craft/, and the launcher is still the front page')
check('### Bead & Craft' in read(d, 'out', 'README.md') and '### Elsewhere' in read(d, 'out', 'README.md'), 'the README lists apps by category')

print('== mistakes stop the build with a plain message')
for name, cfg, want in [
    ('unknown', {**base, 'categories': cats, 'apps': [{'file': 'tig.html', 'folder': 'tig', 'category': 'Nope'}]}, 'isn\'t in the "categories" list'),
    ('nofolder', {**base, 'categories': [{'name': 'No Folder'}], 'apps': [{'file': 'tig.html', 'folder': 'tig', 'category': 'No Folder'}]}, 'needs a "folder"'),
    ('clash', {**base, 'categories': [{'name': 'Crafts', 'folder': 'tig'}], 'apps': [{'file': 'tig.html', 'folder': 'tig', 'category': 'Crafts'}]}, 'both want the folder "tig"'),
    ('http', {**base, 'categories': [{'name': 'Old', 'link': 'http://example.org/'}], 'apps': [{'file': 'tig.html', 'folder': 'tig'}]}, 'must start with https://')]:
    d, r = build(cfg, name)
    check(r.returncode == 1 and want in r.stderr and 'at ' not in r.stderr.split('\n')[0][:3] and not os.path.exists(os.path.join(d, 'out', 'index.html')),
          f'{name}: stops, saying "{want}"')
shutil.rmtree(TMP, ignore_errors=True)
print('\nAll checks passed.' if not bad else f'\n{bad} checks failed.'); sys.exit(1 if bad else 0)
