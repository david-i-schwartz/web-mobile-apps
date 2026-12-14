# Replayed playthroughs

The play layer's first pilot. An AI plays a game once in a real browser; its winning run is saved as a list of keys and the moments they were pressed; CI replays that list on every push with no AI at all. AI explores once, CI replays forever.

Why: checks on the page (axe, house rules, phones, anchors) and code review can't see whether a game can still be finished. Every function can pass while a level can't be won.

## What is here

- `turkey-forest1.json`: a winning run of **Turkey Gets Away**, Forest 1, at phone size. 51 keys over 42.6 seconds of game time: dodging trees, jumping logs and laying eggs so the hunters slip. It also records what the game looked like every 5 seconds and at the end.
- `replay.py`: plays every `play/*.json` back and checks that the game ends the same way (won, same forest, same slips and seeds), shows the same end screen ("Turkey got away!"), matches the recording at every 5-second checkpoint (it names the first moment it differs), and logs no console errors.
- `explore_turkey.py`: the one-off AI player that made the recording. It reads the game's state through its test hook (`window.__turkey`) and chooses keys. CI never runs it.

## How it stays repeatable

The game isn't changed. The replay page gets a fixed random seed (the same one `tools/tests/house_rules.py` and `anchors/check.py` use) and takes over the game's clock: animation frames run only when the replay asks, 60 per second of game time, each with an exact time stamp. Keys land between frames, at the recorded moment. Six replays in a row gave identical runs, checkpoint for checkpoint.

## Run it

After building the site (`node tools/cli.js site site.json .`):

```
python3 play/replay.py .
```

It ends with "All checks passed." or lists what changed and exits 1. On GitHub the "Site in step, phones, house rules" job runs it.

## Proof that it can fail

Planted bugs, reverted afterwards:
- Eggs take 20 seconds instead of 10: Turkey is caught at about 15 seconds, so all three game checks fail.
- Logs can't be jumped: the run diverges at 10 seconds and the win screen never comes.
- A cosmetic change (the colour of "Whoa!") still passes, because the replay checks play, not looks. Looks are the anchors' job.

## When the game changes on purpose

A change to how Turkey plays (speeds, timings, obstacles, randomness) will break the replay, as it should. Then:

1. Build the site and run `python3 play/explore_turkey.py .` to record a new winning run.
2. Put the new `turkey-forest1.json` in a pull request of its own, without app changes. The anchor guard enforces that recorded runs and the apps they judge never change together.
3. The owner merges it. An AI may prepare this pull request but never merges it.

## Next

- More forests, the thumbstick and buttons, and other games on Manifest's game core.
- A seeded clock, fixed-timestep step hook and state hash inside the game core itself (Kit request 16) would let any game do this without page tricks.
