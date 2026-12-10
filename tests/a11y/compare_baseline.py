#!/usr/bin/env python3
"""Same-commit comparison: the existing house-rules suite versus the B1 scan.

    python3 tools/tests/house_rules.py . fig big iso-lab        # writes tools/tests/out/house-rules.json
    python3 -I tests/a11y/compare_baseline.py --baseline tools/tests/out/house-rules.json \
        --baseline-commit "$(git rev-parse HEAD)" --baseline-command "python3 tools/tests/house_rules.py . fig big iso-lab" \
        --b1 a11y-out/run-a/evidence.json --out a11y-out/compare.json

The comparison is healthy only when the baseline evidence is present, parses, has the house-rules structure, covers every
B1 app with the full house-rules inventory (REQUIRED below), and comes from the same, explicitly stated commit as the B1
evidence. Anything else is recorded with its reasons and health "not_ok", and the script exits 1. An unhealthy comparison
makes no incremental-coverage claim: unverifiable rows are classified "baseline_unavailable".
For every B1 finding (app, axe rule) it reports the house-rules check that covers the same property, if any, and that
check's result. House-rules failures with no B1 counterpart are listed too, so the comparison runs both ways.
"""
import argparse, hashlib, json, sys
from pathlib import Path

# The house-rules checks house_rules.py writes for every app it is asked to check (all unconditional).
REQUIRED = ['r6-fits-380', 'r6-touch-44', 'r7-names', 'r7-lang', 'errors-while-pressing', 'r1-no-network',
            'r4-storage-prefix', 'errors-on-load']
STATUSES = {'ok', 'FAIL', 'WAIVED'}
# axe rule -> house-rules check that tests the same property. Rules not listed: no baseline check.
COVER = {
    'button-name': 'r7-names', 'link-name': 'r7-names', 'image-alt': 'r7-names', 'input-image-alt': 'r7-names',
    'label': 'r7-names', 'select-name': 'r7-names', 'svg-img-alt': 'r7-names', 'role-img-alt': 'r7-names',
    'aria-command-name': 'r7-names', 'aria-input-field-name': 'r7-names', 'aria-toggle-field-name': 'r7-names',
    'html-has-lang': 'r7-lang', 'html-lang-valid': 'r7-lang', 'target-size': 'r6-touch-44',
}
UNKNOWN = {None, '', 'unknown'}


def load_baseline(path, apps, reasons):
    """Return ({check id: record}, per-app completeness, sha256) after validating; append reasons for any defect."""
    p = Path(path)
    per_app = {a: {'complete': False, 'present': 0, 'missing': list(REQUIRED)} for a in apps}
    if not p.is_file():
        reasons.append(f'baseline file absent: {path}')
        return {}, per_app, None
    raw = p.read_bytes()
    sha = hashlib.sha256(raw).hexdigest()
    try:
        data = json.loads(raw)
    except Exception as e:
        reasons.append(f'baseline file is not valid JSON ({e})')
        return {}, per_app, sha
    if not isinstance(data, dict) or not isinstance(data.get('results'), list):
        reasons.append('baseline file lacks the house-rules structure (an object with a "results" list)')
        return {}, per_app, sha
    res = [r for r in data['results'] if isinstance(r, dict) and isinstance(r.get('id'), str) and r.get('status') in STATUSES]
    if len(res) != len(data['results']):
        reasons.append(f"baseline has {len(data['results']) - len(res)} malformed result records")
    if not res:
        reasons.append('baseline has no result records')
    base = {r['id']: r for r in res}
    for a in apps:
        missing = [c for c in REQUIRED if f'{a}/{c}' not in base]
        per_app[a] = {'complete': not missing, 'present': len(REQUIRED) - len(missing), 'missing': missing}
        if missing:
            reasons.append(f"baseline incomplete for {a}: missing {', '.join(missing)}")
    listed = data.get('apps')
    if isinstance(listed, list):
        absent = [a for a in apps if a not in listed]
        if absent:
            reasons.append(f"baseline run did not target: {', '.join(absent)}")
    return base, per_app, sha


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--baseline', required=True)
    ap.add_argument('--baseline-commit', '--commit', dest='baseline_commit', default=None,
                    help='commit the baseline was produced from (required for a healthy comparison)')
    ap.add_argument('--baseline-command', default=None, help='how the baseline was produced (recorded)')
    ap.add_argument('--b1', required=True)
    ap.add_argument('--out', required=True)
    a = ap.parse_args()
    reasons = []
    ev = json.loads(Path(a.b1).read_text())
    apps = list(ev['apps'])
    b1_commit = ev['source'].get('commit')
    base, per_app, base_sha = load_baseline(a.baseline, apps, reasons)
    if a.baseline_commit in UNKNOWN:
        reasons.append('baseline commit not stated: same-commit comparison cannot be verified')
    if b1_commit in UNKNOWN:
        reasons.append('B1 evidence has no source commit')
    same = a.baseline_commit not in UNKNOWN and b1_commit not in UNKNOWN and a.baseline_commit == b1_commit
    if a.baseline_commit not in UNKNOWN and b1_commit not in UNKNOWN and not same:
        reasons.append(f'commit mismatch: baseline {a.baseline_commit} vs B1 {b1_commit}')
    healthy = not reasons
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
            b = base.get(f"{c['app']}/{cat}") if cat else None
            if not healthy:
                cls = 'baseline_unavailable: comparison unhealthy, no incremental claim'
            elif cat is None:
                cls = 'incremental: no house-rules check covers this rule'
            elif b['status'] == 'ok':
                cls = 'incremental: house-rules check of the same property passed'
            else:
                cls = f"both: house-rules {b['status']}"
            rows.append({'app': c['app'], 'rule': v['rule'], 'impact': v['impact'], 'b1_states': states,
                         'baseline_check': cat and f"{c['app']}/{cat}",
                         'baseline_status': b['status'] if b else ('no counterpart' if cat is None else 'missing'),
                         'classification': cls})
    reverse = []
    for app in apps:
        for k, r in sorted((k, r) for k, r in base.items() if k.startswith(app + '/')):
            if r['status'] != 'ok':
                covered = [rule for rule, cat in COVER.items() if k.endswith('/' + cat) and (app, rule) in seen]
                reverse.append({'app': app, 'baseline_check': k, 'baseline_status': r['status'], 'count': r.get('count'),
                                'b1_counterpart': covered or None, 'problems': (r.get('problems') or [])[:4]})
    res = {'schema': 'aras-a11y-compare/0.2', 'health': 'ok' if healthy else 'not_ok', 'reasons': reasons,
           'commit_b1': b1_commit, 'commit_baseline': a.baseline_commit, 'same_commit': same,
           'baseline': {'file': str(a.baseline), 'present': Path(a.baseline).is_file(), 'sha256': base_sha,
                        'command': a.baseline_command, 'records': len(base), 'required_per_app': REQUIRED},
           'b1_evidence_sha256': hashlib.sha256(Path(a.b1).read_bytes()).hexdigest(),
           'per_app': per_app, 'apps': apps,
           'b1_findings_vs_baseline': rows, 'baseline_failures': reverse,
           'incremental_rules': sorted({f"{r['app']}:{r['rule']}" for r in rows if r['classification'].startswith('incremental')})}
    Path(a.out).write_text(json.dumps(res, indent=1))
    print(json.dumps({'health': res['health'], 'reasons': reasons, 'incremental': res['incremental_rules']}))
    sys.exit(0 if healthy else 1)


if __name__ == '__main__':
    main()
