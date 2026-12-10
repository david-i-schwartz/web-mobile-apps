#!/usr/bin/env python3
"""Compare two separately retained B1 runs on the stable fields only.

    python3 -I tests/a11y/determinism.py run-a/evidence.json run-b/evidence.json --out determinism.json

Stable fields (must agree): check id, check type, status, setup status, axe violation and incomplete rule ids with node
counts, Tab-walk stop count / closure / repeat flag, unstyled focus list, app artifact hashes, status counts.
Excluded on purpose (they vary run to run): generated time, harness seconds, server port and site path, console and
network diagnostics, tracebacks, the command line, the output folder.
Exit 0 if the runs agree, 1 if not, 2 if either run is unhealthy or from different inputs.
"""
import argparse, hashlib, json, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from a11y_scan import stable_view  # noqa: E402

EXCLUDED = ['generated', 'harness.seconds', 'source.site', 'command', 'checks[].setup.diagnostics',
            'checks[].setup.assertions (text kept in evidence; status compared)', 'harness.terminal_error.traceback']


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('a'); ap.add_argument('b'); ap.add_argument('--out', required=True)
    x = ap.parse_args()
    ea, eb = (json.loads(Path(p).read_text()) for p in (x.a, x.b))
    sa, sb = stable_view(ea), stable_view(eb)
    da = {c['id']: c for c in sa['checks']}; db = {c['id']: c for c in sb['checks']}
    diffs = [{'id': k, 'a': da.get(k), 'b': db.get(k)} for k in sorted(set(da) | set(db)) if da.get(k) != db.get(k)]
    same_inputs = (ea['source'].get('commit') == eb['source'].get('commit') and ea['apps'] == eb['apps']
                   and ea['harness'].get('script_sha256') == eb['harness'].get('script_sha256'))
    healthy = ea['harness']['health'] == 'ok' and eb['harness']['health'] == 'ok'
    res = {'schema': 'aras-a11y-determinism/0.1', 'run_a': x.a, 'run_b': x.b,
           'generated_a': ea['generated'], 'generated_b': eb['generated'],
           'stable_sha256_a': hashlib.sha256(json.dumps(sa, sort_keys=True).encode()).hexdigest(),
           'stable_sha256_b': hashlib.sha256(json.dumps(sb, sort_keys=True).encode()).hexdigest(),
           'same_inputs': same_inputs, 'both_healthy': healthy, 'checks_compared': len(set(da) | set(db)),
           'differences': diffs, 'agree': not diffs, 'excluded_fields': EXCLUDED}
    Path(x.out).write_text(json.dumps(res, indent=1))
    print(json.dumps({k: res[k] for k in ('agree', 'checks_compared', 'same_inputs', 'both_healthy')}))
    sys.exit(0 if (not diffs and same_inputs and healthy) else (2 if not (same_inputs and healthy) else 1))


if __name__ == '__main__':
    main()
