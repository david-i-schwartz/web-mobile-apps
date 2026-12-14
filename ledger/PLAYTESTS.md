# Human play sessions

The checks in this repository measure what the loop is built to pass: accessibility scans, house rules, phone tests, frozen screenshots, and replays. None of them can say whether a game is confusing, too hard, or fun. A short session with real people is the only ground truth for those, so it is the one measure the loop can't game.

## When

Once per **major version** of a game, after it ships and before the next big round of changes. A major version is one whose first number changes (1.x to 2.0). While a game is still at 0.x, each change of the second number counts (0.6 to 0.7). The owner can also call a session for any release that changed how the game plays.

## Who

- **Three players, about 15 minutes each.** Three is enough to catch most of the confusion: if two of three get stuck in the same place, it's real.
- Players who didn't build, brief, or review the game. Family, friends, or colleagues are fine. Anyone who has watched it being made is not.
- **One observer**, usually the owner, who watches and writes. The observer doesn't explain, hint, or help unless the player is stuck for more than 2 minutes. Write down each time you help, because that's the finding.

## How

1. Open the live game on the player's own phone or computer, in a fresh browser tab with no saved progress.
2. Say only this: "Please play this game for about 15 minutes. Say out loud what you're thinking, including when something is confusing. I can't help you, but you can't do anything wrong. I'm testing the game, not you."
3. Start a timer. Fill in the [session sheet](playtest-sheet.md) as they play: when they first succeed at something, every place they get stuck or confused, and anything they say that sums it up.
4. At 15 minutes (or when they stop), ask the four questions on the sheet: how hard it was (1 to 5), how fun it was (1 to 5), whether they'd play again, and what one thing they'd change.
5. Write one row per player into `playtests.csv` (or hand the sheets to a Claude thread to write the rows).

## What goes in the repository

This repository is public, so `playtests.csv` holds **no names, ages, photos, recordings, or other personal details**. Players are P1, P2, and P3 for each session. Keep paper sheets or anything with names off GitHub.

Columns: `app,version,date,player,device,minutes,first_success_s,helped,stuck,difficulty,fun,again,change,quote,observer`

- `first_success_s`: seconds until the player first did something the game rewarded (blank if never).
- `helped`: how many times the observer had to step in.
- `stuck`: short notes on where they got stuck or confused, separated by ` | `.
- `difficulty` and `fun`: the player's own 1 to 5 answers. `again`: yes, maybe, or no.
- `change`: the one thing they'd change. `quote`: one line they said, word for word, if it sums up the session.

`drift.py` counts these rows for each release and lists, in `drift-summary.md`, the games whose latest major version has no play session yet.

## What to do with the results

Stuck points two or more players share go to the game's own chat as fixes for the next version. A finding that comes from Manifest itself (for example, every game's help screen confuses people) goes on the Kit requests tab of the Apps Registry, not into the game. A fun score that falls between major versions while the checks stay green is the drift the blind-spot review warned about.

## A note on research use

These sessions are for making the games better. If the results might go into a paper or talk, or the players are students, check with your institution's research ethics office (IRB) before the first session, because that can make it human-subjects research.
