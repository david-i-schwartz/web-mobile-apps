"""Drift ledger: python3 ledger/drift.py [--offline] [--out ledger]

One row per app release on main, built from the repository's history and (unless --offline) GitHub's record of pull
requests, reviews and checks. A release is an app at one version: every commit that changed src/<app>.html while the
app kept the same version number is part of that release.

Columns (ledger/drift-ledger.csv):
  app, version, first_commit, last_commit, first_date, last_date
  commits         commits on main that changed the app at this version (more than 1 = fix-up rounds after it shipped)
  size_bytes      the app's file size at the last commit; size_change is against the previous release
  via             the pull requests it came through, or "direct" for commits pushed straight to main (no review)
  review_rounds   commits whose message names a review or repair round
  findings        findings per reviewer, for example "codex:4 chatgpt:5": comments and reviews on the pull request,
                  plus off-GitHub reviews written down in ledger/reviews.csv
  finding_ids_in_commits   finding ids named in commit messages, such as W1 to W5 or V1
  reviewers       who reviewed, with the model, from ledger/reviews.csv (reviewer models change without notice)
  interventions   the owner's own steps: merges plus his comments (comments written by Claude Code are left out)
  audit           the audit workflow's result on the last commit (ok, failed, or none before the audit existed)
  followup_fixes  commits within 7 days after the release whose message says fix, bug, revert, restore or broken:
                  a stand-in for bugs that escaped, until escaped bugs are counted by hand
  confirmed, rejected   from ledger/reviews.csv, once someone who didn't build the release adjudicates the findings
  playtests, fun  human play sessions for this release from ledger/playtests.csv: how many players, and their average
                  fun score (1 to 5); see ledger/PLAYTESTS.md
ledger/drift-summary.md lists review coverage per app and warning signs: size jumps over 15%, three or more fix-up
commits after an unreviewed release, red audits, follow-up fixes, and the drift pattern from the blind-spot review: reviewer findings falling
while follow-up fixes don't.
Needs git history (fetch-depth: 0) and, for GitHub data, the gh CLI or GH_TOKEN with read access."""
import csv, collections, datetime, json, os, re, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OFFLINE = '--offline' in sys.argv
OUT = sys.argv[sys.argv.index('--out') + 1] if '--out' in sys.argv else os.path.join(ROOT, 'ledger')
REPO = os.environ.get('GITHUB_REPOSITORY', 'david-i-schwartz/web-mobile-apps')
OWNER = REPO.split('/')[0]
FIX = re.compile(r'\b(fix|fixes|fixed|bug|revert|restore|broken|repair)\b', re.I)
BOT_NAMES = {'chatgpt-codex-connector[bot]': 'codex', 'claude[bot]': 'claude', 'github-actions[bot]': 'actions',
             'copilot-pull-request-reviewer[bot]': 'copilot', 'gemini-code-assist[bot]': 'gemini'}
CLAUDE_MARK = re.compile(r'Generated (by|with) \[?Claude Code', re.I)

def git(*a): return subprocess.run(['git', '-C', ROOT, *a], capture_output=True, text=True, check=True).stdout

def gh(path):
    if OFFLINE: return None
    r = subprocess.run(['gh', 'api', '-H', 'Accept: application/vnd.github+json', path], capture_output=True, text=True)
    if r.returncode: return None
    try: return json.loads(r.stdout)
    except ValueError: return None

VERSION_RES = [re.compile(r'\bGEN_VERSION\s*=\s*[\'"]([^\'"]+)[\'"]'), re.compile(r'"version"\s*:\s*"([^"]+)"'), re.compile(r'\bVERSION\s*=\s*[\'"]([^\'"]+)[\'"]'),
               re.compile(r'\bversion\s*:\s*[\'"](\d[^\'"]*)[\'"]')]
def version_of(sha, path, subject, code):
    if (sha, path) in deleted: return None
    text = git('show', f'{sha}:{path}')   # fails loudly if the history is incomplete (a shallow clone), never silently
    for rx in VERSION_RES:
        m = rx.search(text)
        if m: return m.group(1), len(text.encode('utf-8'))
    m = re.search(r'\b%s\s+v?(\d+(?:\.\d+)+)' % re.escape(code), subject, re.I) if code else None
    return (m.group(1) if m else '?'), len(text.encode('utf-8'))

# The apps and their codes, from site.json, so a commit message like "BIG 1.6.2: ..." can name a version too.
site = json.load(open(os.path.join(ROOT, 'site.json'), encoding='utf-8'))
codes = {os.path.basename(a['file'])[:-5]: (a.get('code') or '') for a in site['apps'] if a.get('file', '').startswith('src/')}

# Every non-merge commit that changed an app's source, oldest first.
log = git('log', '--reverse', '--no-merges', '--no-renames', '--format=%x1e%H%x1f%aI%x1f%an%x1f%s', '--name-status', '--', 'src/*.html')
changes, deleted = [], set()
for chunk in log.split('\x1e')[1:]:
    head, *files = chunk.strip().split('\n')
    sha, date, author, subject = head.split('\x1f')
    for line in files:
        if '\t' not in line: continue
        status, f = line.split('\t', 1); f = f.strip()
        if f.startswith('src/') and f.endswith('.html'):
            changes.append((sha, date, author, subject, f))
            if status.startswith('D'): deleted.add((sha, f))

# Reviews that happen off GitHub (blind rounds by ChatGPT, Gemini or a fresh Claude, relayed by hand) are written down in
# ledger/reviews.csv: one row per reviewer per release, with the model and date, so each reviewer gets a running record.
REVIEWS = collections.defaultdict(list)
rpath = os.path.join(ROOT, 'ledger', 'reviews.csv')
if os.path.exists(rpath):
    for rv in csv.DictReader(open(rpath, encoding='utf-8')):
        if (rv.get('app') or '').strip(): REVIEWS[(rv['app'].strip(), rv['version'].strip())].append(rv)
# Human play sessions (ledger/PLAYTESTS.md): one row per player per release, with no personal details.
PLAYS = collections.defaultdict(list)
ppath = os.path.join(ROOT, 'ledger', 'playtests.csv')
if os.path.exists(ppath):
    for pt in csv.DictReader(open(ppath, encoding='utf-8')):
        if (pt.get('app') or '').strip(): PLAYS[(pt['app'].strip(), pt['version'].strip())].append(pt)
def major(version):
    # 1.x and 2.x are majors; while a game is at 0.x, each second number counts (0.6, 0.7)
    parts = version.split('.')
    return '.'.join(parts[:2]) if parts[0] == '0' else parts[0]
# Commit messages often name review rounds and finding ids ("second review round (W1-W5)", "(V1)").
ROUND = re.compile(r'\b(review|repair round|round \d|second round|third round)\b', re.I)
IDS = re.compile(r'\b([A-Z])(\d+)(?:\s*[-–]\s*\1?(\d+))?\b')
def ids_in(subject):
    found = set()
    for m in IDS.finditer(subject):
        a = int(m.group(2)); b = int(m.group(3) or a)
        if b - a < 20: found.update(f'{m.group(1)}{i}' for i in range(a, b + 1))
    return found

pr_cache, check_cache = {}, {}
def prs_for(sha):
    if sha not in pr_cache:
        data = gh(f'repos/{REPO}/commits/{sha}/pulls') or []
        pr_cache[sha] = [p['number'] for p in data if p.get('merged_at')]
    return pr_cache[sha]

def audit_of(sha):
    if sha not in check_cache:
        data = gh(f'repos/{REPO}/commits/{sha}/check-runs?per_page=100')
        runs = (data or {}).get('check_runs', [])
        names = {'Site in step, phones, house rules', 'Manifest kit tests', 'Anchor guard', 'Gitleaks and zizmor', 'CodeQL'}
        mine = [r for r in runs if r['name'] in names and r.get('status') == 'completed']
        if not mine: check_cache[sha] = 'none'
        else: check_cache[sha] = 'failed' if any(r['conclusion'] not in ('success', 'skipped', 'neutral') for r in mine) else 'ok'
    return check_cache[sha]

review_cache = {}
def review_of(n):
    if n in review_cache: return review_cache[n]
    found, interventions = collections.Counter(), 0
    pr = gh(f'repos/{REPO}/pulls/{n}') or {}
    if (pr.get('merged_by') or {}).get('login') == OWNER: interventions += 1
    items = (gh(f'repos/{REPO}/pulls/{n}/comments?per_page=100') or []) + \
            [r for r in (gh(f'repos/{REPO}/pulls/{n}/reviews?per_page=100') or []) if (r.get('body') or '').strip()] + \
            (gh(f'repos/{REPO}/issues/{n}/comments?per_page=100') or [])
    for c in items:
        login = (c.get('user') or {}).get('login', '?'); body = c.get('body') or ''
        if login == OWNER:
            if CLAUDE_MARK.search(body): found['claude-code'] += 1
            else: interventions += 1
        else: found[BOT_NAMES.get(login, login)] += 1
    review_cache[n] = (found, interventions)
    return review_cache[n]

# Group commits into releases: an app keeps one release while its version stays the same.
releases, current = [], {}
for sha, date, author, subject, path in changes:
    app = os.path.basename(path)[:-5]
    got = version_of(sha, path, subject, codes.get(app, ''))
    if got is None:                      # the file was deleted here
        current.pop(app, None); continue
    ver, size = got
    r = current.get(app)
    if r and r['version'] == ver:
        r['commits'].append((sha, date, subject)); r['size_bytes'] = size
    else:
        r = {'app': app, 'version': ver, 'commits': [(sha, date, subject)], 'size_bytes': size,
             'prev_size': current[app]['size_bytes'] if app in current else None}
        releases.append(r); current[app] = r

def fun_of(plays):
    scores = [int(p['fun']) for p in plays if (p.get('fun') or '').strip().isdigit()]
    return f'{sum(scores) / len(scores):.1f}' if scores else ''

rows = []
for r in releases:
    shas = [c[0] for c in r['commits']]
    first_date, last_date = r['commits'][0][1], r['commits'][-1][1]
    prs = sorted({n for s in shas for n in prs_for(s)})
    findings, interventions = collections.Counter(), 0
    for n in prs:
        f, i = review_of(n); findings += f; interventions += i
    confirmed = rejected = 0; reviewers = []
    for rv in REVIEWS.get((r['app'], r['version']), []):
        who = rv['reviewer'].strip() + (f" ({rv['model'].strip()})" if rv.get('model', '').strip() else '')
        reviewers.append(who)
        findings[rv['reviewer'].strip()] += int(rv.get('findings') or 0)
        confirmed += int(rv.get('confirmed') or 0); rejected += int(rv.get('rejected') or 0)
    rounds = sum(1 for c in r['commits'] if ROUND.search(c[2]))
    named = set().union(*[ids_in(c[2]) for c in r['commits'] if ROUND.search(c[2]) or ids_in(c[2])]) if r['commits'] else set()
    # follow-up fixes: later commits on this app, within 7 days of the release's last commit, that read like fixes
    end = datetime.datetime.fromisoformat(last_date)
    later = [c for c in changes if os.path.basename(c[4])[:-5] == r['app'] and c[1] > last_date
             and datetime.datetime.fromisoformat(c[1]) - end <= datetime.timedelta(days=7) and FIX.search(c[3])]
    change = '' if not r['prev_size'] else f"{(r['size_bytes'] - r['prev_size']) / r['prev_size']:+.1%}"
    rows.append({'app': r['app'], 'version': r['version'], 'first_commit': shas[0][:7], 'last_commit': shas[-1][:7],
                 'first_date': first_date[:10], 'last_date': last_date[:10], 'commits': len(shas),
                 'size_bytes': r['size_bytes'], 'size_change': change,
                 'via': ' '.join(f'#{n}' for n in prs) if prs else ('direct' if not OFFLINE else '?'),
                 'review_rounds': rounds, 'findings': ' '.join(f'{k}:{v}' for k, v in sorted(findings.items())),
                 'finding_ids_in_commits': ' '.join(sorted(named, key=lambda x: (x[0], int(x[1:])))),
                 'reviewers': '; '.join(reviewers),
                 'interventions': interventions if not OFFLINE else '', 'audit': audit_of(shas[-1]) if not OFFLINE else '',
                 'followup_fixes': len({c[0] for c in later}),
                 'confirmed': confirmed or '', 'rejected': rejected or '',
                 'playtests': len(PLAYS.get((r['app'], r['version']), [])) or '',
                 'fun': fun_of(PLAYS.get((r['app'], r['version']), []))})

os.makedirs(OUT, exist_ok=True)
with open(os.path.join(OUT, 'drift-ledger.csv'), 'w', newline='', encoding='utf-8') as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)

# Warning signs.
def nfind(row):
    n = sum(int(x.split(':')[1]) for x in row['findings'].split() if not x.startswith('claude-code'))
    return n or len(row['finding_ids_in_commits'].split())
flags = []
for row in rows:
    why = []
    if row['size_change'] and float(row['size_change'].rstrip('%')) > 15: why.append(f"size jump {row['size_change']}")
    if row['via'] == 'direct' and row['commits'] >= 4: why.append(f"{row['commits'] - 1} fix-up commits after it shipped, with no review")
    if row['audit'] == 'failed': why.append('audit failed on its last commit')
    if row['followup_fixes']: why.append(f"{row['followup_fixes']} follow-up fix(es) within 7 days")
    if why: flags.append((row, why))
drift = []
by_app = collections.defaultdict(list)
for row in rows:
    if row['via'] not in ('direct', '?') or row['reviewers'] or row['review_rounds']: by_app[row['app']].append(row)
for app, rs in by_app.items():
    if len(rs) >= 3:
        a, b, c = rs[-3:]
        if nfind(a) > nfind(b) > nfind(c) and c['followup_fixes'] >= a['followup_fixes']:
            drift.append(f"{app}: findings fell {nfind(a)} → {nfind(b)} → {nfind(c)} over {a['version']} → {c['version']}, "
                         f"while follow-up fixes went {a['followup_fixes']} → {c['followup_fixes']}")
reviewed_rows = [r for r in rows if r['via'] not in ('direct', '?') or r['reviewers'] or r['review_rounds']]
direct = len(rows) - len(reviewed_rows); reviewed = len(reviewed_rows)
per_app = collections.Counter(r['app'] for r in rows); per_app_rev = collections.Counter(r['app'] for r in reviewed_rows)
lines = ['# Drift ledger summary', '',
         f'{len(rows)} releases of {len({r["app"] for r in rows})} apps, {rows[0]["first_date"]} to {rows[-1]["last_date"]}. '
         f'{reviewed} show a review (a pull request, a review round in a commit message, or a row in reviews.csv); '
         f'{direct} were pushed straight to main with no review on record.', '',
         '## Review coverage by app', '', '| App | Releases | Reviewed |', '|---|---|---|']
lines += [f'| {a} | {n} | {per_app_rev[a]} |' for a, n in sorted(per_app.items(), key=lambda kv: (-kv[1], kv[0]))]
lines += ['',
         '## Drift pattern (findings falling while fixes don\'t)', '']
lines += [f'- {d}' for d in drift] or ['- None yet. It needs 3 reviewed releases of one app.']
# Games (apps built on Manifest's game core) and whether their latest major version has had a human play session.
games = sorted(a for a in per_app if a != 'generator' and os.path.exists(os.path.join(ROOT, 'src', a + '.html'))
               and '__gamecore' in open(os.path.join(ROOT, 'src', a + '.html'), encoding='utf-8').read())
latest = {row['app']: row for row in rows}
lines += ['', '## Human play sessions (ledger/PLAYTESTS.md)', '',
          '| Game | Latest version | Players for that major version | Average fun |', '|---|---|---|---|']
for g in games:
    if g not in latest: continue
    m = major(latest[g]['version'])
    plays = [p for (a, v), ps in PLAYS.items() if a == g and v != '?' and major(v) == m for p in ps]
    lines.append(f"| {g} | {latest[g]['version']} | {len(plays) or 'none yet'} | {fun_of(plays) or '–'} |")
lines += ['', '## Releases to look at', '', '| App | Version | Dates | Why |', '|---|---|---|---|']
for row, why in flags[-40:]:
    dates = row['first_date'] if row['first_date'] == row['last_date'] else f"{row['first_date']} to {row['last_date']}"
    lines.append(f"| {row['app']} | {row['version']} | {dates} | {'; '.join(why)} |")
if len(flags) > 40: lines.append(f'\n({len(flags) - 40} older ones are in drift-ledger.csv.)')
open(os.path.join(OUT, 'drift-summary.md'), 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
print('\n'.join(lines))
