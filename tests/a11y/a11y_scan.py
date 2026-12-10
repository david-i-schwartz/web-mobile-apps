#!/usr/bin/env python3
"""ARAS-A11Y-001 B1: report-only accessibility scan (axe-core + keyboard heuristics) of built single-file apps.

    python3 -I tests/a11y/a11y_scan.py --site . --out a11y-out fig big iso-lab

Writes <out>/evidence.json (schema aras-a11y-evidence/0.3) and <out>/raw/<check id>.axe.json (full axe results).
The evidence keeps three outcomes apart:
  findings   axe violations in a state that was reached and verified (status fail)
  triage     axe incomplete results and keyboard heuristics (status incomplete); never a confirmed defect
  health     whether the harness ran every expected check: error, missing and not_run records, terminal errors
Check statuses: pass | fail | incomplete | error | not_run | unsupported | missing.
  error       the requested state was not reached or verified (setup.failed names the prerequisite), the app raised
              an uncaught exception, or axe itself failed. Never counted as an assessment of the requested state.
  unsupported the app does not have that state (declared, with a reason, in matrix.json); not expected, not missing.
  missing     expected from matrix.json but never produced (crash, interruption, browser failure).
Exit codes: 0 health ok; 1 health not ok (some expected check is error, missing or not_run); 2 the harness could not
start or stopped early. evidence.json is written in every case, including a crash, a failed browser start and SIGTERM.
Accessibility findings never change the exit code (report only).
Test hooks for the control runs (run_controls.py): --init-script, --image, --browser, --states, --viewports, --schemes.
"""
import argparse, functools, hashlib, http.server, json, platform, signal, socketserver, sys, threading, time, traceback
from pathlib import Path

HERE = Path(__file__).resolve().parent
SCHEMA = 'aras-a11y-evidence/0.3'
SEED = ("(()=>{let s=42;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);"
        "t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};})();")
OPEN_ALL = "()=>{const d=[...document.querySelectorAll('details:not([open])')];d.forEach(x=>x.open=true);return d.length}"
ALL_OPEN = "()=>({total:document.querySelectorAll('details').length,closed:document.querySelectorAll('details:not([open])').length})"
FOCUS = """()=>{const e=document.activeElement;if(!e||e===document.body)return null;const cs=getComputedStyle(e);
 const idx=[...document.querySelectorAll('*')].indexOf(e);
 return {sel:e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+'@'+idx,
         styled:(cs.outlineStyle!=='none'&&parseFloat(cs.outlineWidth)>0)||(cs.boxShadow&&cs.boxShadow!=='none')}}"""
STATE_ORDER = ['load', 'all-sections-open', 'blank-board', 'image-loaded', 'image-loaded-all-open']


class Interrupted(BaseException):
    pass


def sha256(p):
    p = Path(p)
    return hashlib.sha256(p.read_bytes()).hexdigest() if p.is_file() else None


def serve(root):
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Q, directory=str(root)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f'http://127.0.0.1:{srv.server_address[1]}/'


def expected_ids(matrix, apps, states, viewports, schemes):
    """The declared inventory: (expected check ids, unsupported records)."""
    exp, unsup = [], []
    for app in apps:
        spec = matrix['apps'].get(app, {'supported': ['load', 'all-sections-open'], 'undeclared': True})
        for st in states:
            if st in spec.get('supported', []):
                exp += [f'{app}__{st}__{v}__{s}' for v in viewports for s in schemes]
            else:
                reason = spec.get('unsupported', {}).get(st, 'not declared as supported in matrix.json')
                unsup += [{'id': f'{app}__{st}__{v}__{s}', 'check': 'C1.axe', 'app': app, 'state': st, 'viewport': v,
                           'scheme': s, 'status': 'unsupported', 'reason': reason} for v in viewports for s in schemes]
        if 'load' in states:
            for v in viewports:
                exp += [f'{app}__tab-walk__{v}', f'{app}__focus-style__{v}']
    return exp, unsup


def stable_view(ev):
    """Fields that two runs of the same inputs must agree on. Excludes timestamps, durations, ports, tracebacks."""
    rows = []
    for c in sorted(ev['checks'], key=lambda c: c['id']):
        r = {k: c.get(k) for k in ('id', 'check', 'status', 'unique_stops', 'cycle_closed', 'repeat5', 'unstyled')}
        r['violations'] = sorted((x['rule'], x['nodes']) for x in c.get('violations', []))
        r['incomplete'] = sorted((x['rule'], x['nodes']) for x in c.get('incomplete', []))
        r['setup'] = (c.get('setup') or {}).get('status')
        rows.append(r)
    return {'apps': ev['apps'], 'checks': rows, 'counts': ev.get('summary', {}).get('by_status')}


def triage_queue(checks):
    """Manual-review queue, one entry per check id. A check enters it when it was validly assessed (pass, fail or
    incomplete) and has unresolved evidence: axe incomplete results, or a keyboard heuristic flagged incomplete.
    A fail check keeps its status and its confirmed findings; its incomplete results are queued here as well."""
    items = {}
    for c in checks:
        if c['status'] not in ('pass', 'fail', 'incomplete'):
            continue
        axe_inc = [f"{x['rule']}:{x['nodes']}" for x in c.get('incomplete', [])]
        heur = (c.get('triage') or []) + ([f"unstyled focus on {len(c['unstyled'])} element(s)"] if c.get('unstyled') else [])
        if c.get('check', '').startswith('C2') and c['status'] == 'incomplete' and not heur:
            heur = ['heuristic flagged incomplete']
        if not axe_inc and not heur:
            continue
        items[c['id']] = {'id': c['id'], 'check': c.get('check'), 'status': c['status'],
                          'confirmed_violations': [v['rule'] for v in c.get('violations', [])],
                          'axe_incomplete': axe_inc, 'heuristic': heur}
    q = sorted(items.values(), key=lambda x: x['id'])
    return {'checks': len(q),
            'with_axe_incomplete': sum(1 for x in q if x['axe_incomplete']),
            'with_heuristic': sum(1 for x in q if x['heuristic']),
            'mixed_fail_and_incomplete': sum(1 for x in q if x['status'] == 'fail'),
            'items': q}


def summarise(ev, expected):
    produced = {c['id'] for c in ev['checks']}
    for cid in expected:
        if cid not in produced:
            app = cid.split('__')[0]
            ev['checks'].append({'id': cid, 'app': app, 'status': 'missing',
                                 'error': 'expected by matrix.json but never produced' +
                                          (f" (harness stopped: {ev['harness']['terminal_error']['kind']})" if ev['harness'].get('terminal_error') else '')})
    by = {}
    for c in ev['checks']:
        by[c['status']] = by.get(c['status'], 0) + 1
    exp_set = set(expected)
    got = [c for c in ev['checks'] if c['id'] in exp_set]
    bad = [c['id'] for c in got if c['status'] in ('error', 'missing', 'not_run')]
    extra = sorted(c['id'] for c in ev['checks'] if c['id'] not in exp_set and c['status'] != 'unsupported')
    h = ev['harness']
    h.update(expected=len(expected), produced=sum(1 for c in got if c['status'] != 'missing'),
             missing=sum(1 for c in got if c['status'] == 'missing'), unexpected=extra, not_assessed=bad)
    h['health'] = 'ok' if (not bad and not extra and h['status'] == 'completed') else 'not_ok'
    rules = {}
    for c in ev['checks']:
        if c['status'] == 'fail':
            for v in c.get('violations', []):
                rules.setdefault(f"{c['app']}:{v['rule']}", []).append(c['id'])
    ev['summary'] = {'by_status': by,
                     'findings': {k: len(v) for k, v in sorted(rules.items())},
                     'triage': triage_queue(ev['checks'])}
    ev['stable_sha256'] = hashlib.sha256(json.dumps(stable_view(ev), sort_keys=True).encode()).hexdigest()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--site', required=True, help='built site root (repository checkout after the build)')
    ap.add_argument('--commit', default=None, help='source commit; default: git rev-parse HEAD in --site')
    ap.add_argument('--out', default='a11y-out')
    ap.add_argument('--matrix', default=str(HERE / 'matrix.json'))
    ap.add_argument('--axe', default=str(HERE / 'node_modules/axe-core/axe.min.js'))
    ap.add_argument('--browser', default=None, help='Chromium executable; default: Playwright bundled Chromium')
    ap.add_argument('--image', default=str(HERE / 'fixture-64.png'))
    ap.add_argument('--init-script', default=None, help='test hook: extra script injected before app code')
    ap.add_argument('--states', default=None, help='comma list; default: all')
    ap.add_argument('--viewports', default=None, help='comma list of names; default: all in matrix.json')
    ap.add_argument('--schemes', default=None)
    ap.add_argument('--label', default='', help='free text recorded in evidence.json, e.g. control name')
    ap.add_argument('apps', nargs='+')
    a = ap.parse_args()

    out = Path(a.out); (out / 'raw').mkdir(parents=True, exist_ok=True)
    site = Path(a.site).resolve()
    t0 = time.time()
    ev = {'schema': SCHEMA, 'kind': 'report-only', 'label': a.label, 'generated': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
          'command': ' '.join(sys.argv), 'source': {}, 'tools': {'python': platform.python_version()},
          'harness': {'status': 'starting', 'script_sha256': sha256(__file__), 'matrix_sha256': sha256(a.matrix)},
          'fixture': {'image': Path(a.image).name, 'sha256': sha256(a.image)}, 'apps': {}, 'checks': []}
    expected = []
    srv = br = None

    # A signal only sets a flag: raising inside a Playwright call can hang the driver. The scan stops before its next
    # check (at most one check later) and the terminal receipt is written as usual.
    stop = []
    def on_term(signum, frame):
        stop.append(signum)
    signal.signal(signal.SIGTERM, on_term)
    signal.signal(signal.SIGINT, on_term)

    def write():
        ev['harness']['seconds'] = round(time.time() - t0, 1)
        summarise(ev, expected)
        (out / 'evidence.json').write_text(json.dumps(ev, indent=1))

    code = 0
    try:
        matrix = json.loads(Path(a.matrix).read_text())
        states = a.states.split(',') if a.states else STATE_ORDER
        vps = [v for v in matrix['viewports'] if not a.viewports or v[0] in a.viewports.split(',')]
        schemes = a.schemes.split(',') if a.schemes else matrix['schemes']
        expected, unsupported = expected_ids(matrix, a.apps, states, [v[0] for v in vps], schemes)
        ev['declared'] = {'apps': a.apps, 'states': states, 'viewports': [v[0] for v in vps], 'schemes': schemes}
        ev['checks'] += unsupported
        if a.commit is None:
            import subprocess
            r = subprocess.run(['git', '-C', str(site), 'rev-parse', 'HEAD'], capture_output=True, text=True)
            a.commit = r.stdout.strip() or 'unknown'
        ev['source'] = {'commit': a.commit, 'site': str(site)}
        import importlib.metadata as md
        from playwright.sync_api import sync_playwright
        ev['tools']['playwright'] = md.version('playwright')
        axe_src = Path(a.axe).read_text()
        ev['tools']['axe_sha256'] = sha256(a.axe)
        init_extra = Path(a.init_script).read_text() if a.init_script else None
        if init_extra:
            ev['harness']['init_script_sha256'] = sha256(a.init_script)
        srv, base = serve(site)
        ev['harness']['status'] = 'running'
        with sync_playwright() as p:
            try:
                br = p.chromium.launch(**({'executable_path': a.browser} if a.browser else {}))
            except Exception as e:
                raise RuntimeError(f'browser did not start: {e}'[:600])
            ev['tools']['browser'] = {'name': 'chromium', 'version': br.version, 'executable': a.browser or 'playwright-bundled'}
            for app in a.apps:
                spec = matrix['apps'].get(app, {'ready': ["document.readyState==='complete'"], 'supported': ['load', 'all-sections-open'], 'undeclared': True})
                idx = site / app / 'index.html'
                ev['apps'][app] = {'artifact': f'{app}/index.html', 'sha256': sha256(idx), 'declared': not spec.get('undeclared')}
                for st in [s for s in states if s in spec.get('supported', [])]:
                    for vpn, w, h in vps:
                        for scheme in schemes:
                            if stop:
                                raise Interrupted(f'signal {stop[0]}')
                            ev['checks'] += scan_one(br, base, app, spec, st, vpn, w, h, scheme, axe_src, matrix, a, idx, out, init_extra)
            br.close(); br = None
        ev['harness']['status'] = 'completed'
    except Interrupted as e:
        ev['harness'].update(status='interrupted', terminal_error={'kind': 'interrupted', 'detail': str(e)}); code = 2
    except BaseException as e:  # noqa: BLE001 -- a terminal receipt must be written whatever happened
        ev['harness'].update(status='terminal_error', terminal_error={'kind': type(e).__name__, 'detail': str(e)[:600],
                                                                       'traceback': traceback.format_exc()[-2000:]})
        code = 2
    finally:
        try:
            if br:
                br.close()
        except Exception:
            pass
        if srv:
            srv.shutdown(); srv.server_close()
        write()
    if code == 0 and ev['harness']['health'] != 'ok':
        code = 1
    print(json.dumps({'health': ev['harness']['health'], 'status': ev['harness']['status'], **ev['summary']['by_status']}))
    sys.exit(code)


def assert_all(pg, exprs, name):
    res = []
    for x in exprs:
        try:
            ok = bool(pg.evaluate(x))
        except Exception as e:
            ok, x = False, f'{x} -> {e!r}'[:300]
        res.append({'assert': name, 'expr': x, 'ok': ok})
    return res


def wait_for(pg, exprs, name, timeout_ms=8000):
    t = time.time()
    while True:
        res = assert_all(pg, exprs, name)
        if all(r['ok'] for r in res) or (time.time() - t) * 1000 > timeout_ms:
            return res
        pg.wait_for_timeout(150)


def scan_one(br, base, app, spec, st, vpn, w, h, scheme, axe_src, matrix, a, idx, out, init_extra):
    cid = f'{app}__{st}__{vpn}__{scheme}'
    rec = {'id': cid, 'check': 'C1.axe', 'app': app, 'state': st, 'viewport': vpn, 'scheme': scheme}
    setup = {'status': 'ready', 'assertions': [], 'page_errors': [], 'diagnostics': []}
    rec['setup'] = setup
    extra = []
    ctx = None
    try:
        ctx = br.new_context(viewport={'width': w, 'height': h}, color_scheme=scheme)
        ctx.add_init_script(SEED)
        if init_extra:
            ctx.add_init_script(init_extra)
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: setup['page_errors'].append(str(e)[:300]))
        pg.on('console', lambda m: m.type == 'error' and setup['diagnostics'].append({'console_error': m.text[:300]}))
        pg.on('requestfailed', lambda r: setup['diagnostics'].append({'request_failed': r.url[-120:]}))
        pg.on('response', lambda r: r.status >= 400 and setup['diagnostics'].append({'http': r.status, 'url': r.url[-120:]}))

        def fail(prereq, detail=None):
            setup['status'] = 'failed'
            setup.setdefault('failed', {'prerequisite': prereq, 'detail': detail})

        if not idx.is_file():
            fail('artifact', f'{app}/index.html not found in the site')
            rec.update(status='error', error_kind='setup')
            return [rec] + (kb_error(app, vpn, 'artifact missing; keyboard walk not run') if st == 'load' and scheme == 'light' else [])
        resp = pg.goto(base + app + '/')
        if resp is None or resp.status != 200:
            fail('page-load', f'HTTP {resp.status if resp else None}')
        else:
            setup['assertions'] += wait_for(pg, spec.get('ready', []), 'app-ready')
            if not all(x['ok'] for x in setup['assertions']):
                fail('app-ready', 'readiness postcondition false')
        if setup['status'] == 'ready' and st == 'blank-board':
            bb = spec['blank_board']
            if pg.locator(bb['click']).count() != 1:
                fail('blank-board-control', f"{bb['click']} not found")
            else:
                pg.click(bb['click'])
                r = wait_for(pg, bb['ready'], 'blank-board-ready'); setup['assertions'] += r
                if not all(x['ok'] for x in r):
                    fail('blank-board-ready', 'postcondition false after pressing the control')
        if setup['status'] == 'ready' and st.startswith('image-loaded'):
            inp = pg.locator('input[type=file][accept*="image"]')
            if inp.count() == 0:
                fail('image-input', 'no input[type=file][accept*=image]')
            else:
                inp.first.set_input_files(a.image)
                r = wait_for(pg, spec.get('image_ready', ['false']), 'image-ready'); setup['assertions'] += r
                if not all(x['ok'] for x in r):
                    fail('image-ready', 'image-loaded postcondition false (image did not load or app did not show it)')
        if setup['status'] == 'ready' and st in ('all-sections-open', 'image-loaded-all-open'):
            changed = pg.evaluate(OPEN_ALL); pg.wait_for_timeout(300)
            after = pg.evaluate(ALL_OPEN)
            ok = after['total'] > 0 and after['closed'] == 0
            setup['assertions'].append({'assert': 'all-sections-open', 'expr': f"opened {changed}; total {after['total']}; closed {after['closed']}", 'ok': ok})
            if not ok:
                fail('all-sections-open', 'no <details> on the page' if after['total'] == 0 else f"{after['closed']} still closed")
        pg.wait_for_timeout(200)
        if setup['page_errors']:
            fail('no-uncaught-exceptions', f"{len(setup['page_errors'])} uncaught exception(s) while reaching the state")
            setup['failed']['kind'] = 'app-runtime'
        # axe runs even when setup failed: its result is kept, scoped to "the page as found", never as the state's assessment
        pg.add_script_tag(content=axe_src)
        res = pg.evaluate("async t=>await axe.run(document,{runOnly:{type:'tag',values:t},resultTypes:['violations','incomplete']})", matrix['axe_tags'])
        (out / 'raw' / f'{cid}.axe.json').write_text(json.dumps(res, indent=1))
        rec['axe_version'] = res['testEngine']['version']
        rec['raw'] = f'raw/{cid}.axe.json'
        rec['violations'] = [{'rule': x['id'], 'impact': x['impact'], 'nodes': len(x['nodes']),
                              'sc_tags': [t for t in x['tags'] if t.startswith('wcag')]} for x in res['violations']]
        rec['incomplete'] = [{'rule': x['id'], 'nodes': len(x['nodes'])} for x in res['incomplete']]
        if setup['status'] != 'ready':
            rec.update(status='error', error_kind='setup', axe_scope='page as found; requested state NOT reached, so this axe result is not an assessment of it')
        else:
            rec['status'] = 'fail' if rec['violations'] else ('incomplete' if rec['incomplete'] else 'pass')
            rec['axe_scope'] = 'requested state, readiness verified'
        if st == 'load' and scheme == 'light':
            extra = keyboard(pg, app, vpn, matrix['tab_budget'], setup['status'] == 'ready')
    except Exception as e:
        if 'status' not in rec or rec['status'] not in ('error',):
            rec.update(status='error', error_kind='harness', error=repr(e)[:400])
        if st == 'load' and scheme == 'light' and not extra:
            extra = kb_error(app, vpn, 'load-state setup or axe failed before the keyboard walk')
    finally:
        if ctx:
            try:
                ctx.close()
            except Exception:
                pass
    return [rec] + extra


def kb_error(app, vpn, why):
    return [{'id': f'{app}__{k}__{vpn}', 'check': f'C2.{k}', 'app': app, 'state': 'load', 'viewport': vpn,
             'status': 'error', 'error': why} for k in ('tab-walk', 'focus-style')]


def keyboard(pg, app, vpn, budget, ready):
    if not ready:
        return kb_error(app, vpn, 'load state not verified; keyboard walk not run')
    pg.evaluate("()=>{document.activeElement&&document.activeElement.blur&&document.activeElement.blur();window.scrollTo(0,0)}")
    seq = []
    for _ in range(budget):
        pg.keyboard.press('Tab'); seq.append(pg.evaluate(FOCUS))
    sels = [s['sel'] if s else None for s in seq]
    closed = sels[0] is not None and sels[0] in sels[1:]
    stuck = any(sels[i] and len(set(sels[i:i + 5])) == 1 for i in range(len(sels) - 4))
    unstyled = sorted({s['sel'] for s in seq if s and not s['styled']})
    reasons = ([] if closed else [f'Tab cycle did not return to the first stop within {budget} presses']) + \
              (['the same element kept focus for 5 presses in a row'] if stuck else [])
    return [
        {'id': f'{app}__tab-walk__{vpn}', 'check': 'C2.tab-walk', 'app': app, 'state': 'load', 'viewport': vpn,
         'tab_budget': budget, 'unique_stops': len({x for x in sels if x}), 'cycle_closed': closed, 'repeat5': stuck,
         'status': 'incomplete' if reasons else 'pass', 'triage': reasons,
         'functional_trap_evidence': None,
         'scope_note': 'Heuristic (Tab-order closure and repeated focus) in the load state only. A non-closing or repeated '
                       'walk is incomplete pending adjudication, never a confirmed trap; a trap needs its own functional '
                       'evidence. Not task completion; dialogs, crop, save/restore and print are untested.'},
        {'id': f'{app}__focus-style__{vpn}', 'check': 'C2.focus-style', 'app': app, 'state': 'load', 'viewport': vpn,
         'unstyled': unstyled, 'status': 'incomplete' if unstyled else 'pass',
         'scope_note': 'Heuristic: outline or box-shadow on the focused element only; unstyled = investigate, not a defect.'}]


if __name__ == '__main__':
    main()
