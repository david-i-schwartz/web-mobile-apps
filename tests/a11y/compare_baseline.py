#!/usr/bin/env python3
"""Same-commit comparison: the existing house-rules suite versus the B1 scan.

    python3 tools/tests/house_rules.py . fig big iso-lab        # writes tools/tests/out/house-rules.json
    python3 -I tests/a11y/compare_baseline.py --baseline tools/tests/out/house-rules.json --b1 a11y-out/evidence.json --out a11y-out/compare.json

Both inputs must come from the same source commit (pass --commit to record it; the B1 evidence carries its own).
For every B1 finding (app, axe rule) it reports the house-rules check that covers the same thing, if any, and that check's
result. Missing baseline evidence is "baseline_not_run", never a pass. House-rules failures with no B1 counterpart are
listed too, so the comparison runs both ways.
"""
import argparse, json, sys
from pathlib import Path

# axe rule -> house-rules check (suffix after "<app>/") that tests the same property. Rules not listed: no baseline check.
COVER = {
    'button-name': 'r7-names', 'link-name': 'r7-names', 'image-alt': 'r7-names', 'input-image-alt': 'r7-names',
    'label': 'r7-names', 'select-name': 'r7-names', 'svg-img-alt': 'r7-names', 'role-img-alt': 'r7-names',
    'aria-command-name': 'r7-names', 'aria-input-field-name': 'r7-names', 'aria-toggle-field-name': 'r7-names',
    'html-has-lang': 'r7-lang', 'html-lang-valid': 'r7-lang', 'target-size': 'r6-touch-44',
}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--baseline', required=True)
    ap.add_argument('--b1', required=True)
    ap.add_argument('--commit', default=None)
    ap.add_argument('--out', required=True)
    a = ap.parse_args()
    ev = json.loads(Path(a.b1).read_text())
    bp = Path(a.baseline)
    braw = json.loads(bp.read_text()) if bp.exists() else {}
    base = {r['id']: r for r in (braw.get('results', []) if isinstance(braw, dict) else braw)}
    apps = list(ev['apps'])
    rows, seen = [], set()
    for c in ev['checks']:
        if c['status'] != 'fail':
            continue
        for v in c['violations']:
            key = (c['app'], v['rule'])
            if key in seen:
                continue
            seen.add(key)
            states = sorted({x['state'] for x in ev['checks'] if x['app'] == c['app'] and x['status'] == 'fail'
                             and any(y['rule'] == v['rule'] for y in x['violations'])})
            cat = COVER.get(v['rule'])
            if cat is None:
                b, cls = None, 'incremental: no house-rules check covers this rule'
            else:
                b = base.get(f"{c['app']}/{cat}")
                if b is None:
                    cls = 'baseline_not_run: cannot compare (not a pass)'
                elif b['status'] == 'ok':
                    cls = 'incremental: house-rules check of the same property passed'
                else:
                    cls = f"both: house-rules {b['status']}"
            rows.append({'app': c['app'], 'rule': v['rule'], 'impact': v['impact'], 'b1_states': states,
                         'baseline_check': cat and f"{c['app']}/{cat}", 'baseline_status': b['status'] if b else ('no counterpart' if cat is None else 'not_run'),
                         'classification': cls})
    reverse = []
    for app in apps:
        app_base = {k: r for k, r in base.items() if k.startswith(app + '/')}
        if not app_base:
            reverse.append({'app': app, 'baseline_status': 'not_run', 'note': 'no house-rules evidence for this app: nothing compared, not a pass'})
        for k, r in sorted(app_base.items()):
            if r['status'] != 'ok':
                covered = [rule for rule, cat in COVER.items() if k.endswith('/' + cat) and (app, rule) in seen]
                reverse.append({'app': app, 'baseline_check': k, 'baseline_status': r['status'], 'count': r['count'],
                                'b1_counterpart': covered or None, 'problems': r['problems'][:4]})
    res = {'schema': 'aras-a11y-compare/0.1', 'commit_b1': ev['source'].get('commit'), 'commit_baseline': a.commit,
           'same_commit': a.commit is None or a.commit == ev['source'].get('commit'),
           'baseline_file': str(bp), 'baseline_present': bp.exists(), 'apps': apps,
           'b1_findings_vs_baseline': rows, 'baseline_failures_and_gaps': reverse,
           'incremental_rules': sorted({f"{r['app']}:{r['rule']}" for r in rows if r['classification'].startswith('incremental')})}
    Path(a.out).write_text(json.dumps(res, indent=1))
    print(json.dumps({'same_commit': res['same_commit'], 'incremental': res['incremental_rules'],
                      'baseline_failures_and_gaps': len(reverse)}))
    if not res['same_commit']:
        sys.exit(1)


if __name__ == '__main__':
    main()
