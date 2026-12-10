#!/usr/bin/env python3
"""Write the report-only accessibility summary and decide harness health.

    python3 -I tests/a11y/ci_summary.py a11y-out   >> "$GITHUB_STEP_SUMMARY"

Reads a11y-out/{run-a,run-b}/evidence.json, determinism.json, compare.json, controls/controls.json and the raw step
outcomes passed in the environment (OUTCOME_SCAN_A, OUTCOME_SCAN_B, OUTCOME_DETERMINISM, OUTCOME_CONTROLS,
OUTCOME_COMPARE, OUTCOME_BASELINE). Prints three separate sections: findings, triage, harness health.
Exit 1 only when harness health is not ok (missing evidence, a failed or skipped step, a check that was expected and not
assessed, a control that misbehaved, runs that disagree). Accessibility findings never change the exit code.
"""
import json, os, sys
from pathlib import Path

root = Path(sys.argv[1] if len(sys.argv) > 1 else 'a11y-out')
problems = []


def load(rel):
    p = root / rel
    if not p.is_file():
        problems.append(f'`{rel}` was not produced')
        return None
    try:
        return json.loads(p.read_text())
    except Exception as e:
        problems.append(f'`{rel}` is not valid JSON ({e})')
        return None


ev, evb = load('run-a/evidence.json'), load('run-b/evidence.json')
det, cmp_, ctl = load('determinism.json'), load('compare.json'), load('controls/controls.json')
steps = {k[8:].lower(): v for k, v in os.environ.items() if k.startswith('OUTCOME_')}
for k, v in sorted(steps.items()):
    if v != 'success':
        problems.append(f'step `{k}` outcome was **{v or "not run"}**')
for name, e in (('run-a', ev), ('run-b', evb)):
    if e and e['harness']['health'] != 'ok':
        h = e['harness']
        problems.append(f"{name}: harness {h['status']}, {h['produced']}/{h['expected']} expected checks produced, "
                        f"not assessed: {', '.join(h['not_assessed'][:8]) or 'none'}")
if det and not det['agree']:
    problems.append(f"run-a and run-b disagree on {len(det['differences'])} checks (determinism.json)")
if ctl and not ctl['all_ok']:
    problems.append('controls misbehaved: ' + ', '.join(c['control'] for c in ctl['controls'] if not c['ok']))
if cmp_ and not cmp_['same_commit']:
    problems.append('baseline and B1 are from different commits')

out = ['# Accessibility scan (ARAS-A11Y-001 B1, report only)', '']
if ev:
    out += [f"Commit `{ev['source']['commit'][:12]}` · axe-core {next((c.get('axe_version') for c in ev['checks'] if c.get('axe_version')), '?')} · "
            f"Playwright {ev['tools'].get('playwright')} · Chromium {(ev['tools'].get('browser') or {}).get('version')} · "
            f"Python {ev['tools']['python']} · {ev['harness'].get('seconds')} s", '']
out += ['## 1. Harness and coverage health', '']
if problems:
    out += ['**NOT OK.** The scan cannot be read as a complete report. A green workflow would not mean the apps were scanned.', '']
    out += [f'- {p}' for p in problems]
else:
    h = ev['harness']
    out += [f"**OK.** {h['produced']}/{h['expected']} expected checks produced and assessed; "
            f"{ev['summary']['by_status'].get('unsupported', 0)} declared unsupported; controls {len(ctl['controls'])}/{len(ctl['controls'])} as expected; "
            f"two runs agree on {det['checks_compared']} checks."]
out += ['', '## 2. Findings (axe violations in verified states)', '']
if ev and ev['summary']['findings']:
    out += ['| App : rule | Checks | Baseline (house rules) |', '|---|---|---|']
    cls = {f"{r['app']}:{r['rule']}": r['classification'] for r in (cmp_ or {}).get('b1_findings_vs_baseline', [])}
    for k, n in ev['summary']['findings'].items():
        out.append(f'| `{k}` | {n} | {cls.get(k, "not compared")} |')
else:
    out.append('None recorded.' if ev else 'No evidence.')
out += ['', '## 3. Triage (axe incomplete and keyboard heuristics; not confirmed defects)', '']
if ev:
    tri = [c for c in ev['checks'] if c['status'] == 'incomplete']
    out.append(f'{len(tri)} checks need human review: ' + ', '.join(sorted({c["check"] for c in tri})) if tri else 'None.')
out += ['', 'Report only: findings and triage never fail this job; only section 1 can. Evidence is in the `a11y-evidence` artifact.']
print('\n'.join(out))
sys.exit(1 if problems else 0)
