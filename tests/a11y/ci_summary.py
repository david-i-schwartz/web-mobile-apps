#!/usr/bin/env python3
"""Write the report-only accessibility summary and decide harness health.

    python3 -I tests/a11y/ci_summary.py a11y-out   >> "$GITHUB_STEP_SUMMARY"

Reads a11y-out/{run-a,run-b}/evidence.json, determinism.json, compare.json, controls/controls.json and the raw step
outcomes passed in the environment (OUTCOME_*). Prints three separate sections: findings, triage, harness health.
Exit 1 only when harness health is not ok (missing evidence, a failed or skipped step, a check that was expected and not
assessed, a control that misbehaved, runs that disagree, or a baseline comparison that is unhealthy: absent, empty,
partial or unprovenanced baseline evidence). Accessibility findings never change the exit code.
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
rctl = load('report-controls/report-controls.json') if os.environ.get('REQUIRE_REPORT_CONTROLS') else None
steps = {k[8:].lower(): v for k, v in os.environ.items() if k.startswith('OUTCOME_')}
for k, v in sorted(steps.items()):
    if v != 'success':
        problems.append(f'step `{k}` outcome was **{v or "not run"}**')
for name, e in (('run-a', ev), ('run-b', evb)):
    if e and e['harness']['health'] != 'ok':
        h = e['harness']
        problems.append(f"{name}: harness {h['status']}, {h['produced']}/{h['expected']} expected checks produced, "
                        f"not assessed: {', '.join(h['not_assessed'][:8]) or 'none'}")
if rctl and not rctl['all_ok']:
    problems.append('reporting controls misbehaved: ' + ', '.join(c['control'] for c in rctl['controls'] if not c['ok']))
if det and not det['agree']:
    problems.append(f"run-a and run-b disagree on {len(det['differences'])} checks (determinism.json)")
if ctl and not ctl['all_ok']:
    problems.append('controls misbehaved: ' + ', '.join(c['control'] for c in ctl['controls'] if not c['ok']))
if cmp_:
    if cmp_.get('health') != 'ok':
        problems.append('baseline comparison unhealthy: ' + '; '.join(cmp_.get('reasons') or ['no reason given']))
    if not (cmp_.get('baseline') or {}).get('present'):
        problems.append('baseline evidence absent')
    incomplete_apps = [a for a, v in (cmp_.get('per_app') or {}).items() if not v.get('complete')]
    if incomplete_apps or not cmp_.get('per_app'):
        problems.append('baseline incomplete for: ' + (', '.join(incomplete_apps) or 'every app (no per-app record)'))
    if not cmp_.get('same_commit'):
        problems.append('baseline and B1 are not verified as the same commit')
if ev:
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from a11y_scan import triage_queue
    recount = triage_queue(ev['checks'])['checks']
    stored = (ev['summary'].get('triage') or {}).get('checks')
    if stored != recount:
        problems.append(f'triage count in evidence ({stored}) disagrees with the checks ({recount})')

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
            f"two runs agree on {det['checks_compared']} checks; baseline complete for {len(cmp_['per_app'])} apps at the same commit"
            + (f"; reporting controls {len(rctl['controls'])}/{len(rctl['controls'])} as expected" if rctl else '') + '.']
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
    t = triage_queue(ev['checks'])
    if t['checks']:
        out += [f"**{t['checks']} checks need human review** ({t['with_axe_incomplete']} with axe incomplete results, "
                f"{t['with_heuristic']} with keyboard heuristics; {t['mixed_fail_and_incomplete']} of them also have confirmed "
                f"findings and keep status fail).", '', '| Check | Status | axe incomplete (rule:nodes) | Heuristic |', '|---|---|---|---|']
        for x in t['items']:
            out.append(f"| `{x['id']}` | {x['status']} | {', '.join(x['axe_incomplete']) or '-'} | {'; '.join(x['heuristic']) or '-'} |")
    else:
        out.append('None.')
out += ['', 'Report only: findings and triage never fail this job; only section 1 can. Evidence is in the `a11y-evidence` artifact.']
print('\n'.join(out))
sys.exit(1 if problems else 0)
