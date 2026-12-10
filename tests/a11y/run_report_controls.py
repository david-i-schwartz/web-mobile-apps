#!/usr/bin/env python3
"""Reporting controls (V2-01, V2-02): the comparison and the CI summary must not report health they cannot show.

    python3 -I tests/a11y/run_report_controls.py --evidence a11y-out --baseline a11y-out/baseline-house-rules.json \
        --commit "$(git rev-parse HEAD)" --out a11y-out/report-controls

Uses the real evidence of this run (run-a, run-b, determinism.json, controls/) and changes only the baseline or the
evidence under test. No browser. For each control it keeps a receipt folder with the compare.json, summary.md and exit
codes it produced.
  R0 valid baseline, stated same commit      comparison healthy; summary health OK (exit 0)
  R1 baseline file absent                    comparison not_ok "baseline file absent"; summary exit 1
  R2 baseline {}                             comparison not_ok (no house-rules structure); summary exit 1
  R3 baseline with an empty results list     comparison not_ok (no records; every app incomplete); summary exit 1
  R4 baseline missing one app's records      comparison not_ok naming that app and its 8 missing checks; summary exit 1
  R5 baseline commit not stated              comparison not_ok, same_commit false; summary exit 1
  R6 baseline commit mismatched              comparison not_ok "commit mismatch"; summary exit 1
  R7 mixed record (fixture)                  a check with a violation AND an incomplete result keeps status fail, is in
                                             findings and in the deduplicated triage queue; health stays OK (exit 0)
  R8 retained evidence                       the stored triage count equals a recount from the checks, and every check
                                             with axe incomplete results or a flagged heuristic is in the queue
Exit 0 if every control behaves as expected, 1 otherwise.
"""
import argparse, json, os, shutil, subprocess, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from a11y_scan import summarise, triage_queue  # noqa: E402

PY = [sys.executable, '-I']


def run(cmd, **kw):
    env = {k: v for k, v in os.environ.items() if not k.startswith('OUTCOME_') and k != 'REQUIRE_REPORT_CONTROLS'}
    r = subprocess.run(cmd, capture_output=True, text=True, env=env, **kw)
    return r.returncode, r.stdout, r.stderr


def sim(dirp, src, run_a=None):
    """A copy of the real evidence folder, optionally with a different run-a/run-b evidence file."""
    for name in ('run-a', 'run-b', 'controls'):
        if (src / name).exists():
            shutil.copytree(src / name, dirp / name, ignore=shutil.ignore_patterns('raw', '_work'))
    if (src / 'determinism.json').exists():
        shutil.copy(src / 'determinism.json', dirp / 'determinism.json')
    if run_a is not None:
        for name in ('run-a', 'run-b'):
            (dirp / name).mkdir(exist_ok=True)
            (dirp / name / 'evidence.json').write_text(json.dumps(run_a, indent=1))
        code, _, _ = run(PY + [str(HERE / 'determinism.py'), str(dirp / 'run-a/evidence.json'), str(dirp / 'run-b/evidence.json'),
                               '--out', str(dirp / 'determinism.json')])


def compare_and_summarise(d, baseline, commit, evidence):
    args = PY + [str(HERE / 'compare_baseline.py'), '--baseline', str(baseline), '--b1', str(evidence), '--out', str(d / 'compare.json')]
    if commit is not None:
        args += ['--baseline-commit', commit]
    cc, _, cerr = run(args)
    sc, sout, serr = run(PY + [str(HERE / 'ci_summary.py'), str(d)])
    (d / 'summary.md').write_text(sout)
    cmp_ = json.loads((d / 'compare.json').read_text()) if (d / 'compare.json').exists() else None
    return cc, cmp_, sc, sout, cerr + serr


def fixture():
    """Minimal evidence: one fail check that also has incomplete results, one incomplete-only, one pass, one keyboard."""
    def axe(cid, st, viol, inc):
        return {'id': cid, 'check': 'C1.axe', 'app': 'fig', 'state': st, 'viewport': '1280x900', 'scheme': 'light',
                'status': 'fail' if viol else ('incomplete' if inc else 'pass'), 'setup': {'status': 'ready'},
                'violations': [{'rule': r, 'impact': 'serious', 'nodes': 1, 'sc_tags': []} for r in viol],
                'incomplete': [{'rule': r, 'nodes': 2} for r in inc]}
    checks = [axe('fig__load__1280x900__light', 'load', ['nested-interactive'], ['color-contrast']),
              axe('fig__load__1280x900__dark', 'load', [], ['color-contrast']),
              axe('fig__all-sections-open__1280x900__light', 'all-sections-open', [], []),
              axe('fig__all-sections-open__1280x900__dark', 'all-sections-open', ['nested-interactive'], []),
              {'id': 'fig__tab-walk__1280x900', 'check': 'C2.tab-walk', 'app': 'fig', 'state': 'load', 'viewport': '1280x900',
               'status': 'pass', 'triage': [], 'unique_stops': 30, 'cycle_closed': True, 'repeat5': False},
              {'id': 'fig__focus-style__1280x900', 'check': 'C2.focus-style', 'app': 'fig', 'state': 'load', 'viewport': '1280x900',
               'status': 'incomplete', 'unstyled': ['div#x@1']}]
    ev = {'schema': 'aras-a11y-evidence/0.3', 'source': {'commit': 'FIXTURE'}, 'tools': {'python': '-'},
          'harness': {'status': 'completed', 'script_sha256': 'fixture'}, 'apps': {'fig': {'sha256': 'fixture'}},
          'generated': 'fixture', 'checks': checks}
    summarise(ev, [c['id'] for c in checks])
    return ev


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--evidence', required=True, help='this run\'s evidence folder (run-a, run-b, determinism.json, controls/)')
    ap.add_argument('--baseline', required=True, help='the real house-rules baseline JSON for this commit')
    ap.add_argument('--commit', required=True, help='the commit both the baseline and the scan came from')
    ap.add_argument('--out', required=True)
    a = ap.parse_args()
    src, out = Path(a.evidence), Path(a.out)
    shutil.rmtree(out, ignore_errors=True); out.mkdir(parents=True)
    ev_a = src / 'run-a' / 'evidence.json'
    base = json.loads(Path(a.baseline).read_text()) if Path(a.baseline).is_file() else None
    results = []

    def record(cid, expectation, ok, observed):
        results.append({'control': cid, 'expectation': expectation, 'ok': bool(ok), 'observed': observed})
        print(('ok   ' if ok else 'FAIL ') + cid + ': ' + json.dumps(observed)[:300])

    def case(cid, baseline_obj, commit, expect_ok, expectation, reason_has=None):
        d = out / cid; d.mkdir(); sim(d, src)
        bpath = d / 'baseline-house-rules.json'
        if baseline_obj is not None:
            bpath.write_text(json.dumps(baseline_obj))
        cc, cmp_, sc, sout, err = compare_and_summarise(d, bpath, commit, ev_a)
        reasons = (cmp_ or {}).get('reasons', [])
        if expect_ok:
            ok = cc == 0 and cmp_ and cmp_['health'] == 'ok' and sc == 0 and '**OK.**' in sout
        else:
            ok = (cc == 1 and cmp_ and cmp_['health'] == 'not_ok' and sc == 1 and '**NOT OK.**' in sout
                  and (reason_has is None or any(reason_has in r for r in reasons)))
        (d / 'receipt.json').write_text(json.dumps({'compare_exit': cc, 'summary_exit': sc, 'stderr': err[-800:]}, indent=1))
        record(cid, expectation, ok, {'compare_exit': cc, 'compare_health': cmp_ and cmp_['health'], 'reasons': reasons[:3],
                                      'same_commit': cmp_ and cmp_['same_commit'], 'summary_exit': sc})

    if base is None:
        record('R0-valid', 'a real baseline file is needed for the controls', False, {'baseline': a.baseline})
    else:
        case('R0-valid', base, a.commit, True, 'comparison healthy; summary health OK')
        case('R1-absent', None, a.commit, False, 'missing-baseline reason; comparison not_ok; summary fails', 'baseline file absent')
        case('R2-empty-object', {}, a.commit, False, 'no house-rules structure; summary fails', 'structure')
        case('R3-empty-results', {**base, 'results': []}, a.commit, False, 'no records, every app incomplete; summary fails', 'no result records')
        drop = list(json.loads(ev_a.read_text())['apps'])[-1]
        part = {**base, 'results': [r for r in base['results'] if not r['id'].startswith(drop + '/')]}
        case('R4-partial-app', part, a.commit, False, f'completeness failure naming {drop}; summary fails', f'baseline incomplete for {drop}')
        case('R5-commit-not-stated', base, None, False, 'provenance unverifiable; same_commit false; summary fails', 'baseline commit not stated')
        case('R6-commit-mismatch', base, '0' * 40, False, 'explicit mismatch; summary fails', 'commit mismatch')

    # R7 mixed record
    fx = fixture(); d = out / 'R7-mixed-record'; d.mkdir(); sim(d, src, run_a=fx)
    fbase = {'date': 'fixture', 'apps': ['fig'], 'results': [{'id': f'fig/{c}', 'status': 'ok', 'count': 0, 'problems': []}
                                                              for c in __import__('compare_baseline').REQUIRED]}
    (d / 'baseline-house-rules.json').write_text(json.dumps(fbase))
    cc, cmp_, sc, sout, err = compare_and_summarise(d, d / 'baseline-house-rules.json', 'FIXTURE', d / 'run-a' / 'evidence.json')
    mixed = 'fig__load__1280x900__light'
    t = fx['summary']['triage']; item = next((x for x in t['items'] if x['id'] == mixed), None)
    ok = (fx['harness']['health'] == 'ok' and item and item['status'] == 'fail' and item['confirmed_violations'] == ['nested-interactive']
          and item['axe_incomplete'] == ['color-contrast:2'] and fx['summary']['findings'].get('fig:nested-interactive') == 2
          and t['checks'] == 3 and len({x['id'] for x in t['items']}) == t['checks'] and t['mixed_fail_and_incomplete'] == 1
          and sc == 0 and '**OK.**' in sout and f'`{mixed}` | fail' in sout and '3 checks need human review' in sout)
    record('R7-mixed-record', 'fail check with incomplete results: status fail, in findings and in triage (3 deduplicated); health OK',
           ok, {'health': fx['harness']['health'], 'item': item, 'triage_checks': t['checks'], 'summary_exit': sc, 'compare_exit': cc})

    # R8 retained evidence
    ev = json.loads(ev_a.read_text())
    want = sorted(c['id'] for c in ev['checks'] if c['status'] in ('pass', 'fail', 'incomplete')
                  and (c.get('incomplete') or (c.get('check', '').startswith('C2') and c['status'] == 'incomplete')))
    tq = triage_queue(ev['checks'])
    got = [x['id'] for x in tq['items']]
    record('R8-retained-evidence', 'stored triage count = recount; every check with unresolved evidence is queued once',
           ev['summary']['triage']['checks'] == tq['checks'] and got == want,
           {'stored': ev['summary']['triage']['checks'], 'recount': tq['checks'], 'expected_ids': len(want),
            'mixed_fail_and_incomplete': tq['mixed_fail_and_incomplete']})

    ok = all(r['ok'] for r in results)
    (out / 'report-controls.json').write_text(json.dumps({'schema': 'aras-a11y-report-controls/0.1', 'all_ok': ok,
                                                         'commit': a.commit, 'controls': results}, indent=1))
    print('All reporting controls behaved as expected.' if ok else 'Some reporting controls did NOT behave as expected.')
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
