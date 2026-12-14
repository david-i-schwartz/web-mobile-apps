# Anchors

Frozen, owner-approved references for a few apps. They tell the build loop what "still right" looks like, from outside the loop. The loop may read them but never change them.

Why: a model that keeps building on its own output can drift while every check it wrote still passes. Anchors are the counterweight: material the owner approved, which no builder can edit in the same change as the app it judges.

## What is anchored

`anchors.json` lists the apps (by folder) and, for each, one or more **states**: the app as it opens, or after a short list of steps (a click, a key press, time passing). For each state, `anchors/<app>/` holds:

- `inventory.json`: the title, language, headings and named controls the owner approved, per state. Every one must still be there. New ones are fine.
- `<state>-phone.png` and `<state>-desktop.png`: approved screenshots at 390 x 844 and 1280 x 800. Each must still match within the tolerance in `anchors.json` (by default, no more than 0.2% of pixels clearly different).

Runs are repeatable without changing the apps: `Math.random` uses a fixed seed, time moves only when the check moves it (Playwright's fake clock, which also drives timers and animation frames), and CSS animations are off. A screenshot that fails is retried once from scratch; a real change fails both times. A pass that needed the retry is marked `ok*`, which means the scene is not fully repeatable yet.

The pilot covers three apps that change rarely: Milspeak (a reference site), Hex Bead Cubes (a craft tool) and Turkey Gets Away (a game on Manifest's game core, including a short scripted playthrough).

## Run it

After building the site (`node tools/cli.js site site.json .`):

```
python3 anchors/check.py .
```

It ends with "All checks passed." or lists what changed and exits 1. What the site shows now is in `anchors/out/`, with a `-diff.png` for each screenshot that failed (changed pixels in red). On GitHub the "Site in step, phones, house rules" job runs it and keeps `anchors/out/` as the `anchors-out` artifact when it fails.

## The guard

The "Anchor guard" job in `.github/workflows/audit.yml` fails any pull request or push that changes approved references (anything in `anchors/` or `play/` except their READMEs) together with app files (anything outside `anchors/`, `.github/`, `.gitignore` and the instruction files `AGENTS.md`, `CLAUDE.md`, `GEMINI.md` and `HOUSE-RULES.md`). So an app change can never bring its own new references along. `check.py` counts as a reference, so weakening the judge also needs its own pull request.

## When an app changes on purpose

1. Build the site and run `python3 anchors/check.py . --candidates`. It writes what the site shows now to `anchors/out/candidates/<app>/`, in the same layout.
2. Open a pull request that changes only `anchors/`: copy the candidate files you want over the approved ones. The pull request shows the old and new pictures side by side.
3. The owner looks at the pictures and the inventory diff, and merges only if they are right. An AI may prepare this pull request but never merges it.

To add an app, add it to `anchors.json`, then do the same three steps.

## Known limits

- Screenshots from GitHub's runners can differ slightly from a laptop's because of fonts. The approved pictures are the ones GitHub's runner makes.
- Mid-play scenes are only as repeatable as the game's own timing. Manifest's game core steps the game on animation frames, which the fake clock controls; a seeded clock and fixed-timestep hook in the core itself would make this exact (requested on the Kit requests tab).
- Anchors check that nothing approved was lost or changed. They don't judge new features: that is still the owner's review.
