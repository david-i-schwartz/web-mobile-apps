#!/usr/bin/env python3
"""Verify a rebuilt app's fix for G01 (Help ? buttons inside <summary>), separately from the B1 scan.

    python3 -I tests/a11y/verify_help_fix.py --site . --out help-fix-big.json big

For each app, at 1280x900 light and 390x844 dark, after loading the fixture image with every section open:
  H1 no button, link or focusable element inside any <summary>
  H2 every section ? sits directly after its </summary> (details > summary + .q)
  H3 clicking a section's title still folds and unfolds it
  H4 clicking its ? toggles aria-expanded and shows or hides the help named by aria-controls, without folding the section
  H5 the ? is reachable with Tab and works with Enter
  H6 folded and unfolded state after a reload (recorded as observed: remembered or not; not asserted)
Responsive fit and 44 px touch targets are left to tools/tests/house_rules.py on the same build; screen-reader
behaviour is NOT verified here and is reported as unverified.
"""
import argparse, functools, hashlib, http.server, json, socketserver, subprocess, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
INSIDE = "[...document.querySelectorAll('summary button, summary input, summary select, summary textarea, summary a[href], summary [tabindex]')].length"
SECS = """()=>[...document.querySelectorAll('details')].map((d,i)=>{const s=d.querySelector(':scope>summary');const q=s&&s.nextElementSibling;
 return {i, key:d.dataset.ui||d.dataset.fold||d.id||('#'+i), q: !!(q&&q.matches('.q')), qInSummary: !!(s&&s.querySelector('.q'))}})"""


def serve(root):
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Q, directory=str(root)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f'http://127.0.0.1:{srv.server_address[1]}/'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--site', required=True); ap.add_argument('--out', required=True)
    ap.add_argument('--image', default=str(HERE / 'fixture-64.png')); ap.add_argument('apps', nargs='+')
    a = ap.parse_args()
    site = Path(a.site).resolve()
    commit = subprocess.run(['git', '-C', str(site), 'rev-parse', 'HEAD'], capture_output=True, text=True).stdout.strip()
    res = {'schema': 'aras-a11y-help-fix/0.1', 'commit': commit, 'apps': {}, 'assistive_technology': 'not verified'}
    srv, base = serve(site); bad = 0
    with sync_playwright() as p:
        br = p.chromium.launch(); res['browser'] = br.version
        for app in a.apps:
            f = site / app / 'index.html'
            r = res['apps'][app] = {'sha256': hashlib.sha256(f.read_bytes()).hexdigest(), 'runs': []}
            for (w, h), scheme in (((1280, 900), 'light'), ((390, 844), 'dark')):
                ctx = br.new_context(viewport={'width': w, 'height': h}, color_scheme=scheme); pg = ctx.new_page(); errs = []
                pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
                pg.goto(base + app + '/'); pg.wait_for_timeout(800)
                inp = pg.locator('input[type=file][accept*="image"]')
                if inp.count():
                    inp.first.set_input_files(a.image); pg.wait_for_timeout(2500)
                pg.evaluate("()=>document.querySelectorAll('details').forEach(d=>d.open=true)"); pg.wait_for_timeout(300)
                run = {'viewport': f'{w}x{h}', 'scheme': scheme, 'checks': {}}
                c = run['checks']
                n = pg.evaluate(INSIDE); c['H1_no_control_in_summary'] = {'ok': n == 0, 'found': n}
                secs = pg.evaluate(SECS)
                withq = [s for s in secs if s['q'] or s['qInSummary']]
                c['H2_q_after_summary'] = {'ok': bool(withq) and all(s['q'] and not s['qInSummary'] for s in withq),
                                           'sections_with_q': len(withq), 'wrong': [s['key'] for s in withq if s['qInSummary'] or not s['q']]}
                h3, h4, h5 = [], [], []
                for s in withq:
                    d = pg.locator('details').nth(s['i'])
                    if not d.is_visible():
                        continue
                    summ = d.locator(':scope > summary'); q = d.locator(':scope > summary + .q')
                    if not q.count() or not q.is_visible():
                        continue
                    o0 = d.evaluate('e=>e.open'); summ.click(); pg.wait_for_timeout(120); o1 = d.evaluate('e=>e.open')
                    summ.click(); pg.wait_for_timeout(120); o2 = d.evaluate('e=>e.open')
                    h3.append({'sec': s['key'], 'ok': o0 != o1 and o2 == o0})
                    if not d.evaluate('e=>e.open'):
                        d.evaluate('e=>e.open=true')
                    tid = q.get_attribute('aria-controls')
                    shown = lambda: pg.evaluate("id=>{const t=document.getElementById(id);return !!t&&!t.hidden&&t.getClientRects().length>0}", tid)
                    e0, v0 = q.get_attribute('aria-expanded'), shown()
                    q.click(); pg.wait_for_timeout(150)
                    e1, v1, open1 = q.get_attribute('aria-expanded'), shown(), d.evaluate('e=>e.open')
                    q.click(); pg.wait_for_timeout(150)
                    e2, v2 = q.get_attribute('aria-expanded'), shown()
                    h4.append({'sec': s['key'], 'ok': e0 == 'false' and e1 == 'true' and v1 and not v0 and open1 and e2 == 'false' and not v2,
                               'aria': [e0, e1, e2], 'help_shown': [v0, v1, v2], 'section_stayed_open': open1})
                    summ.focus(); pg.keyboard.press('Tab')
                    focused = pg.evaluate("()=>document.activeElement&&document.activeElement.matches('.q')&&document.activeElement.getAttribute('aria-controls')")
                    pg.keyboard.press('Enter'); pg.wait_for_timeout(150); e3 = q.get_attribute('aria-expanded')
                    pg.keyboard.press('Enter'); pg.wait_for_timeout(150)
                    h5.append({'sec': s['key'], 'ok': focused == tid and e3 == 'true'})
                for k, v in (('H3_title_folds', h3), ('H4_help_independent', h4), ('H5_keyboard', h5)):
                    c[k] = {'ok': bool(v) and all(x['ok'] for x in v), 'tested': len(v), 'failed': [x for x in v if not x['ok']]}
                # H6: fold the first visible section with a ?, reload, see whether it stays folded
                tgt = next((s for s in withq if pg.locator('details').nth(s['i']).is_visible()), None)
                if tgt:
                    d = pg.locator('details').nth(tgt['i'])
                    if d.evaluate('e=>e.open'):
                        d.locator(':scope > summary').click(); pg.wait_for_timeout(300)
                    pg.reload(); pg.wait_for_timeout(1000)
                    after = pg.evaluate("k=>{const d=[...document.querySelectorAll('details')].find(x=>(x.dataset.ui||x.dataset.fold||x.id)===k);return d?d.open:null}", tgt['key'])
                    c['H6_remembered_fold'] = {'observed_only': True, 'section': tgt['key'], 'open_after_reload': after,
                                               'remembered': after is False}
                c['page_errors'] = {'ok': not errs, 'errors': errs}
                for k, v in c.items():
                    if not v.get('observed_only') and not v['ok']:
                        bad += 1
                r['runs'].append(run); ctx.close()
        br.close()
    srv.shutdown()
    res['all_ok'] = bad == 0
    Path(a.out).write_text(json.dumps(res, indent=1))
    for app, r in res['apps'].items():
        for run in r['runs']:
            print(app, run['viewport'], run['scheme'], {k: (v.get('ok') if not v.get('observed_only') else ('remembered' if v['remembered'] else 'not remembered')) for k, v in run['checks'].items()})
    sys.exit(0 if bad == 0 else 1)


if __name__ == '__main__':
    main()
