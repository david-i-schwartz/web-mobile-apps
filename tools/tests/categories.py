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
check('<h1>Bead &amp; Craft</h1>' in hub and 'href="../tig/"' in hub and 'src="../tig/icon-192.png"' in hub and 'class="rb-back" href="../">‹ EXL</a>' in hub,
      'the category page lists TIG by ../ links, with ‹ EXL back to the front page')
check('href="../manifest.webmanifest"' in hub and 'href="../install/"' in hub and 'id="disBackup"' not in hub and 'class="tile"' not in hub,
      'it links the launcher\'s manifest and Show Me How, without the saves section or tiles')
t = read(d, 'out', 'tig', 'index.html')
check('"url":"../"' in t and '"back":"../bead-craft/"' in t, 'TIG\'s ‹ goes to bead-craft/, and the launcher is still the front page')
check('### Bead & Craft' in read(d, 'out', 'README.md') and '### Elsewhere' in read(d, 'out', 'README.md'), 'the README lists apps by category')

print('== an app on another site, and a site that belongs to another (1.16)')
away = {'link': 'https://example.org/lab/', 'code': 'FAR', 'name': 'Far Away Lab', 'tagline': 'Lives elsewhere.', 'accent': '#0E7C7B', 'section': 'Crafts', 'category': 'Bead & Craft'}
tig = {'file': 'tig.html', 'folder': 'tig', 'section': 'Crafts', 'category': 'Bead & Craft'}
d, r = build({**base, 'categories': cats, 'parent': {'short': 'TOP', 'url': 'https://example.org/top/'}, 'apps': [tig, away]}, 'away')
check(r.returncode == 0, 'it builds' + ('' if r.returncode == 0 else ': ' + r.stderr.strip()))
idx, hub, rd = read(d, 'out', 'index.html'), read(d, 'out', 'bead-craft', 'index.html'), read(d, 'out', 'README.md')
card = re.search(r'<a class="app ext" href="https://example.org/lab/".*?</a>', hub, re.S)
check(card is not None and 'FAR: Far Away Lab' in card.group(0) and 'Opens another site' in card.group(0) and 'src="data:image/png;base64,' in card.group(0),
      'the category page lists it, with its own icon, and says it opens another site')
check('class="app ext"' in idx and 'data-find="far far away lab' in idx, 'Find an App finds it')
check('>2 apps<' in idx, 'the tile counts it')
check(sorted(x for x in os.listdir(os.path.join(d, 'out')) if os.path.isdir(os.path.join(d, 'out', x))) == ['bead-craft', 'install', 'tig'], 'no folder is made for it')
check('<option value="tig">' in idx and 'FAR: Far Away Lab</option>' not in idx, 'Start Straight In offers only apps on this site')
check('[FAR](https://example.org/lab/): Far Away Lab, on another site' in rd, 'the README says it is on another site')
check('class="rb-back" href="https://example.org/top/">‹ TOP</a>' in idx and '‹ TOP' not in hub and 'class="rb-back" href="../">‹ EXL</a>' in hub, 'the front page links back to the site it belongs to; category pages still go to the front page')

print('== mistakes stop the build with a plain message')
for name, cfg, want in [
    ('unknown', {**base, 'categories': cats, 'apps': [{'file': 'tig.html', 'folder': 'tig', 'category': 'Nope'}]}, 'isn\'t in the "categories" list'),
    ('nofolder', {**base, 'categories': [{'name': 'No Folder'}], 'apps': [{'file': 'tig.html', 'folder': 'tig', 'category': 'No Folder'}]}, 'needs a "folder"'),
    ('clash', {**base, 'categories': [{'name': 'Crafts', 'folder': 'tig'}], 'apps': [{'file': 'tig.html', 'folder': 'tig', 'category': 'Crafts'}]}, 'both want the folder "tig"'),
    ('both', {**base, 'apps': [{**away, 'file': 'tig.html'}]}, 'not both'),
    ('awayhttp', {**base, 'apps': [tig, {**away, 'link': 'http://example.org/lab/'}]}, 'must start with https://'),
    ('noname', {**base, 'apps': [tig, {'link': 'https://example.org/lab/', 'code': 'FAR'}]}, 'needs a "code" and a "name"'),
    ('ownsite', {**base, 'base': 'https://example.org/', 'apps': [tig, away]}, 'is on this site'),
    ('parent', {**base, 'parent': {'short': 'TOP'}, 'apps': [tig]}, '"parent" needs'),
    ('http', {**base, 'categories': [{'name': 'Old', 'link': 'http://example.org/'}], 'apps': [{'file': 'tig.html', 'folder': 'tig'}]}, 'must start with https://')]:
    d, r = build(cfg, name)
    check(r.returncode == 1 and want in r.stderr and 'at ' not in r.stderr.split('\n')[0][:3] and not os.path.exists(os.path.join(d, 'out', 'index.html')),
          f'{name}: stops, saying "{want}"')
shutil.rmtree(TMP, ignore_errors=True)
print('\nAll checks passed.' if not bad else f'\n{bad} checks failed.'); sys.exit(1 if bad else 0)
