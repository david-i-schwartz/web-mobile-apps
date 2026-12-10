# Accessibility scan (report only)

ARAS-A11Y-001 B1. Runs axe-core and two keyboard heuristics on FIG, BIG and ISO-LAB in the states declared in `matrix.json`, and writes evidence a reviewer can check. It lives here, outside `tools/` (Manifest's kit), and changes no app, no kit file and no existing check. `.github/workflows/a11y-report.yml` runs it on every push and pull request.

**Report only.** Accessibility findings never fail the workflow. The workflow fails only when the harness did not produce complete, healthy evidence, so a green run means the scan really ran, not that the apps are accessible. Turning findings into a gate is a separate, later decision.

## Run it locally

From the repository's top folder, after building the site (`node tools/cli.js site site.json .`):

    python -m pip install --require-hashes -r tests/a11y/requirements.txt   # Linux x86_64, CPython 3.13
    python -m playwright install --with-deps chromium
    npm ci --ignore-scripts --prefix tests/a11y                              # axe-core 4.14.1, integrity in package-lock.json
    python3 -I tests/a11y/a11y_scan.py --site . --out a11y-out/run-a fig big iso-lab

On another platform, drop `--require-hashes` and install `playwright==1.63.0`; the evidence records the versions actually used.

## Files

| File | What it does |
|---|---|
| `matrix.json` | The declared inventory: apps, the states each supports (with readiness postconditions), states each does not have (with reasons), viewports, colour schemes, axe tags. |
| `a11y_scan.py` | The scan. Writes `evidence.json` and the full axe result for every check under `raw/`. |
| `run_controls.py` | Nine control runs (K1 to K9) that show the scan sees what it should and fails loudly when it should. |
| `run_report_controls.py` | Reporting controls R0 to R8: absent, empty, partial and unprovenanced baselines must make the comparison and the summary unhealthy; a check with both a violation and incomplete results stays `fail` and is also queued for triage. |
| `determinism.py` | Compares two separately kept runs on their stable fields. |
| `compare_baseline.py` | Same-commit comparison with `tools/tests/house_rules.py`. Healthy only if the baseline is present, well formed, complete for every scanned app (8 house-rules checks each) and from the same, stated commit. |
| `verify_help_fix.py` | Checks a rebuilt app's fix for G01 (Help ? inside a summary): none left, ? after the summary, title still folds, ? works on its own and by keyboard, fold remembered. Run by hand per app; not part of the workflow. |
| `ci_summary.py` | The workflow summary: health, findings and triage as three separate sections. |
| `fixture-64.png` | The 64 x 64 test image for image-loaded states. |

## Statuses

Each expected check ends in exactly one status:

- `pass`, `fail`, `incomplete`: axe ran in the requested state after its readiness postconditions held. `incomplete` (axe "needs review", and both keyboard heuristics) is for triage, never a confirmed defect.
- `error`: the state was not reached or verified, the app threw an uncaught exception, or axe failed. `setup.failed.prerequisite` names what failed. If axe still ran, its result is kept with `axe_scope` saying it describes the page as found, not the requested state.
- `unsupported`: the app has no such state (reason from `matrix.json`). Not expected, so not missing.
- `missing`: expected, never produced (crash, interruption, browser failure).
- `not_run`: reserved. The scan no longer uses it for a state whose setup "found nothing to do"; that case is now checked by postcondition.

`harness.health` is `ok` only when every expected check was produced and assessed.

`summary.triage` is the manual-review queue, one entry per check: every validly assessed check with axe incomplete results or a flagged keyboard heuristic. A `fail` check keeps its status and findings and also appears in the queue when it has incomplete results. A terminal receipt (`harness.status` = `terminal_error` or `interrupted`, with the error) is written even when the browser fails to start or the run is stopped.

## Controls (run_controls.py)

| Control | Expected behaviour |
|---|---|
| K1 known-positive | Frozen pre-fix FIG (c2601ab) still shows `nested-interactive`. |
| K2 mutation | Emptying FIG's "Start with an empty board" button adds `button-name`. |
| K3 restoration | The unmutated copy has no `button-name`. |
| K4 missing app | Every expected axe and keyboard check is `error` or `missing`; health not ok. |
| K5 image fails | A corrupt image makes image-loaded states `error` (prerequisite `image-ready`). |
| K6 already open | With every section already open, `all-sections-open` is still assessed. |
| K7 app error | An injected uncaught exception makes the state `error` (kind `app-runtime`). |
| K8 browser start | Exit 2, evidence written, every expected check `missing`. |
| K9 interrupted | SIGTERM mid-run: exit 2, evidence written, unfinished checks `missing`. |
