#!/usr/bin/env python3
"""ARAS-A11Y-001 B1 control runs: does the scanner see what it should, and fail loudly when it should?

    python3 -I tests/a11y/run_controls.py --site . --calib-site <checkout of c2601ab> --out a11y-controls

Each control runs a11y_scan.py in a subprocess on a small slice (FIG, 1280x900, light) and checks the evidence.
  K1 known-positive  frozen pre-fix FIG (c2601ab) must still show nested-interactive (calibration; G01)
  K2 mutation        removing the visible name of FIG's #blankGo button must add a button-name violation
  K3 restoration     the unmutated copy, same slice, must not have button-name
  K4 missing-app     an app folder that does not exist: every expected axe AND keyboard check is error or missing
  K5 image-fail      a corrupt image: image-loaded states are error (prerequisite image-ready), never pass/fail
  K6 already-open    every section already open before the state step: all-sections-open is still assessed
  K7 app-error       an injected uncaught exception: the state is error (app-runtime), axe kept with narrowed scope
  K8 browser-start   a browser that cannot start: exit 2, evidence.json written, every expected check missing
  K9 interrupted     SIGTERM mid-run: exit 2, evidence.json written with status interrupted and missing checks
Writes <out>/controls.json and each control's evidence under <out>/<control>/. Exit 0 if every control behaves as
expected, 1 otherwise (a scanner that cannot tell these cases apart is a harness-health failure).
"""
import argparse, json, os, shutil, signal, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
SCAN = HERE / 'a11y_scan.py'
SLICE = ['--viewports', '1280x900', '--schemes', 'light']


def run(out, site, apps, *extra, timeout=600):
    cmd = [sys.executable, '-I', str(SCAN), '--site', str(site), '--out', str(out), *SLICE, *extra, *apps]
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
    ev = json.loads((out / 'evidence.json').read_text()) if (out / 'evidence.json').exists() else None
    return r.returncode, ev, r.stdout[-400:] + r.stderr[-800:]


def rec(ev, cid):
    return next((c for c in ev['checks'] if c['id'] == cid), None) if ev else None


def rules(c):
    return {v['rule'] for v in (c or {}).get('violations', [])}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--site', required=True)
    ap.add_argument('--calib-site', required=True, help='checkout of web-mobile-apps at c2601ab (frozen pre-fix FIG)')
    ap.add_argument('--out', default='a11y-controls')
    a = ap.parse_args()
    out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    site = Path(a.site).resolve(); work = out / '_work'; shutil.rmtree(work, ignore_errors=True); work.mkdir()
    results = []

    def record(cid, expectation, ok, observed, code=None):
        results.append({'control': cid, 'expectation': expectation, 'ok': bool(ok), 'exit_code': code, 'observed': observed})
        print(('ok   ' if ok else 'FAIL ') + cid + ': ' + json.dumps(observed)[:300])

    # K1 calibration on the frozen pre-fix build
    code, ev, log = run(out / 'K1', a.calib_site, ['fig'], '--states', 'load', '--label', 'K1 known-positive c2601ab')
    c = rec(ev, 'fig__load__1280x900__light')
    record('K1-known-positive', 'frozen c2601ab FIG load: status fail with nested-interactive',
           c and c['status'] == 'fail' and 'nested-interactive' in rules(c),
           {'status': c and c['status'], 'rules': sorted(rules(c)), 'commit': ev and ev['source']['commit'],
            'fig_sha256': ev and ev['apps']['fig']['sha256']}, code)

    # K2/K3 mutation and restoration on a copy of the current FIG
    orig = (site / 'fig' / 'index.html').read_text()
    needle = 'id="blankGo">Start with an empty board</button>'
    for name, mutate in (('K2-mutation', True), ('K3-restoration', False)):
        s = work / name; (s / 'fig').mkdir(parents=True)
        html = orig.replace(needle, 'id="blankGo"></button>') if mutate else orig
        (s / 'fig' / 'index.html').write_text(html)
        code, ev, log = run(out / name, s, ['fig'], '--states', 'load', '--commit', 'mutation-control', '--label', name)
        c = rec(ev, 'fig__load__1280x900__light')
        if mutate:
            record(name, 'button-name violation appears after the seeded name defect',
                   needle in orig and c and c['status'] == 'fail' and 'button-name' in rules(c),
                   {'seeded': needle in orig, 'status': c and c['status'], 'rules': sorted(rules(c))}, code)
        else:
            record(name, 'button-name absent on the restored (unmutated) copy',
                   c and c['status'] in ('fail', 'incomplete', 'pass') and 'button-name' not in rules(c),
                   {'status': c and c['status'], 'rules': sorted(rules(c))}, code)

    # K4 missing app
    code, ev, log = run(out / 'K4', site, ['no-such-app'], '--commit', 'control', '--label', 'K4 missing-app')
    exp = [c for c in ev['checks'] if c['status'] != 'unsupported'] if ev else []
    kb = [c for c in exp if c.get('check', '').startswith('C2') or '__tab-walk__' in c['id'] or '__focus-style__' in c['id']]
    record('K4-missing-app', 'every expected axe and keyboard check is error or missing; health not_ok; exit 1',
           ev and code == 1 and exp and all(c['status'] in ('error', 'missing') for c in exp) and len(kb) == 2
           and ev['harness']['health'] == 'not_ok' and ev['harness']['expected'] == len(exp),
           {'expected': ev and ev['harness']['expected'], 'records': len(exp), 'keyboard_records': len(kb),
            'statuses': sorted({c['status'] for c in exp}), 'health': ev and ev['harness']['health']}, code)

    # K5 corrupt image
    bad = work / 'not-an-image.png'; bad.write_bytes(b'this is not a PNG file\n' * 4)
    code, ev, log = run(out / 'K5', site, ['fig'], '--states', 'image-loaded,image-loaded-all-open', '--image', str(bad),
                        '--commit', 'control', '--label', 'K5 image-fail')
    cs = [rec(ev, f'fig__{s}__1280x900__light') for s in ('image-loaded', 'image-loaded-all-open')]
    record('K5-image-fail', 'image-loaded states are error with failed prerequisite image-ready; health not_ok',
           all(c and c['status'] == 'error' and c['setup']['failed']['prerequisite'] == 'image-ready' for c in cs)
           and ev['harness']['health'] == 'not_ok',
           {'statuses': [c and c['status'] for c in cs], 'prereq': [c and c['setup'].get('failed', {}).get('prerequisite') for c in cs],
            'axe_scope': cs[0] and cs[0].get('axe_scope')}, code)

    # K6 already open
    pre = work / 'preopen.js'
    pre.write_text("addEventListener('load',()=>{const o=()=>document.querySelectorAll('details').forEach(d=>d.open=true);o();setTimeout(o,50);setTimeout(o,300)});")
    code, ev, log = run(out / 'K6', site, ['fig'], '--states', 'all-sections-open', '--init-script', str(pre),
                        '--commit', 'control', '--label', 'K6 already-open')
    c = rec(ev, 'fig__all-sections-open__1280x900__light')
    a6 = [x for x in (c or {}).get('setup', {}).get('assertions', []) if x['assert'] == 'all-sections-open']
    record('K6-already-open', 'all-sections-open assessed (not not_run) when zero sections needed opening',
           c and c['status'] in ('fail', 'incomplete', 'pass') and a6 and a6[0]['expr'].startswith('opened 0'),
           {'status': c and c['status'], 'assertion': a6 and a6[0]['expr']}, code)

    # K7 injected uncaught exception
    boom = work / 'boom.js'; boom.write_text("addEventListener('load',()=>setTimeout(()=>{throw new Error('control K7: injected app error')},0));")
    code, ev, log = run(out / 'K7', site, ['fig'], '--states', 'load', '--init-script', str(boom), '--commit', 'control', '--label', 'K7 app-error')
    c = rec(ev, 'fig__load__1280x900__light')
    f = (c or {}).get('setup', {}).get('failed', {})
    record('K7-app-error', 'status error, prerequisite no-uncaught-exceptions, kind app-runtime, axe result kept with narrowed scope; health not_ok',
           c and c['status'] == 'error' and f.get('prerequisite') == 'no-uncaught-exceptions' and f.get('kind') == 'app-runtime'
           and c.get('raw') and 'NOT reached' in c.get('axe_scope', '') and ev['harness']['health'] == 'not_ok',
           {'status': c and c['status'], 'failed': f, 'axe_kept': bool(c and c.get('raw')), 'violations_on_page_as_found': sorted(rules(c))}, code)

    # K8 browser cannot start
    code, ev, log = run(out / 'K8', site, ['fig'], '--browser', '/nonexistent/chromium', '--commit', 'control', '--label', 'K8 browser-start')
    record('K8-browser-start', 'exit 2; evidence.json written; terminal_error; every expected check missing',
           code == 2 and ev and ev['harness']['status'] == 'terminal_error' and ev['harness']['expected'] > 0
           and ev['harness']['missing'] == ev['harness']['expected'],
           {'exit': code, 'status': ev and ev['harness']['status'], 'expected': ev and ev['harness']['expected'],
            'missing': ev and ev['harness']['missing'], 'error': ev and ev['harness'].get('terminal_error', {}).get('detail', '')[:160]}, code)

    # K9 interrupted
    o9 = out / 'K9'
    p = subprocess.Popen([sys.executable, '-I', str(SCAN), '--site', str(site), '--out', str(o9), '--commit', 'control',
                          '--label', 'K9 interrupted', 'fig'], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    time.sleep(12); p.send_signal(signal.SIGTERM); p.communicate(timeout=180); code = p.returncode
    ev = json.loads((o9 / 'evidence.json').read_text()) if (o9 / 'evidence.json').exists() else None
    record('K9-interrupted', 'exit 2; evidence.json written with status interrupted and the unfinished checks missing',
           code == 2 and ev and ev['harness']['status'] == 'interrupted' and ev['harness']['missing'] > 0,
           {'exit': code, 'status': ev and ev['harness']['status'], 'expected': ev and ev['harness']['expected'],
            'produced': ev and ev['harness']['produced'], 'missing': ev and ev['harness']['missing']}, code)

    shutil.rmtree(work, ignore_errors=True)
    ok = all(r['ok'] for r in results)
    (out / 'controls.json').write_text(json.dumps({'schema': 'aras-a11y-controls/0.1', 'all_ok': ok, 'controls': results}, indent=1))
    print('All controls behaved as expected.' if ok else 'Some controls did NOT behave as expected.')
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
