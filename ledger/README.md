# Drift ledger

One row per app release, so slow drift shows up as a trend instead of a feeling. The warning sign from the blind-spot review is **reviewer findings falling while bugs still escape**: the loop looks more certain while quality quietly drops.

## Files

- `drift-ledger.csv`: built by `drift.py` from the repository's history and GitHub's record of pull requests, reviews, and checks. A release is an app at one version. Columns: dates and commits, file size and its change, how it arrived (pull request or straight to main), review rounds and findings per reviewer, finding ids named in commit messages, reviewers and their models, the owner's interventions (merges and his own comments), the audit result, follow-up fixes within 7 days, and confirmed or rejected findings.
- `drift-summary.md`: review coverage per app, and the releases worth a look (size jumps over 15%, fix-up commits after an unreviewed release, red audits, follow-up fixes), plus the drift pattern once an app has 3 reviewed releases.
- `reviews.csv`: written by hand (or by a Claude thread) for reviews that happen off GitHub, such as blind rounds by ChatGPT, Gemini, or a fresh Claude relayed through Drive. One row per reviewer per release: `app,version,date,reviewer,model,blind,findings,confirmed,rejected,adjudicated_by,source`. The model column matters because reviewer models change without notice. `confirmed` and `rejected` come from someone who didn't build the release.

## Adjudicating findings

`ADJUDICATION.md` sets the rules for deciding which findings are real. The decider is a session that didn't build or brief the round, and it writes its verdicts down before reading the consolidation. Reports go in `adjudications/`. The first one, `adjudications/manifest-r1.md`, re-judged Manifest round 1 and found that the original consolidation had missed a whole second ChatGPT review.

## Human play sessions

`PLAYTESTS.md` is the one measure the loop can't optimize: three people play each game for about 15 minutes once per major version, while an observer notes where they get stuck and asks how hard and how fun it was. `playtest-sheet.md` is the printable sheet. `playtests.csv` holds one coded row per player (P1, P2, P3, never names, because this repository is public). The ledger adds `playtests` and `fun` columns, and the summary lists each game's latest major version and whether anyone has played it yet.

## Run it

```
python3 ledger/drift.py
```

It needs the full git history and the `gh` CLI signed in (or `--offline` for history only). The **Drift ledger** workflow (`.github/workflows/drift-ledger.yml`) runs it every Monday and on demand, with read-only access. It shows the summary on the run's page and keeps both files as the `drift-ledger` artifact. It never pushes: the copy here is refreshed by a pull request.

## What the first run says (Dec 13, 2026)

117 releases of 31 apps since Nov 14. Only 10 show any review on record, and 8 of those are BIG. Everything else went straight to main. So the ledger can't spot drift yet. That isn't a sign that nothing is drifting: there is almost nothing to compare. Reviews done off GitHub only count once they're written into `reviews.csv`.

## Known limits

- Follow-up fixes are a stand-in for escaped bugs. They count commits whose message says fix, bug, revert, restore, repair, or broken, so the next version of a kit counts when its title says "fixes".
- Interventions count merges and the owner's comments on GitHub. Work in chats doesn't show up here.
- Versions come from the app's own version field. Apps without one show `?`, and all their commits fold into one row.
