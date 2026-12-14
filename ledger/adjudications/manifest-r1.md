# Manifest round 1: fresh adjudication (pilot)

- **Round:** ARL round 1 for Manifest, frozen candidate v0 = Manifest 1.10.3 (core 1.7, game core 0.4.1), web-mobile-apps commit `2d7b661`. Drive folder `round-1` (Claude Apps / Manifest).
- **Adjudicator:** a new Claude thread in META – AI to AI Orchestration, on 2026-12-13. It built nothing in this round and didn't brief, freeze or consolidate it. What it had already seen: a one-line project note that "round 1 F1 to F8 were fixed in 1.10.4", and nothing about the findings themselves.
- **Method:** it listed the folder first, then read the manifest, the rubric, the baseline and all three reviews. It checked every finding against `2d7b661`, reproducing four of them, and wrote its verdicts down (time-stamped) before opening the consolidation, the owner's response or Dave's decision.

## Reviews found

| File | Saved (UTC) | Reviewer, model | How it worked | Findings |
|---|---|---|---|---|
| MANIFEST-r1-review-chatgpt.md | Dec 9, 06:02 | ChatGPT, GPT-6.2 | Ran the CLI and Node; browser blocked | 7 (D1, D2, R1, R2, R3, I1, I2) |
| MANIFEST-r1-review-chatgpt.md (same name) | Dec 9, 06:33 | ChatGPT (Codex), model not stated | Ran the CLI, Node, and a browser (Edge) | 7 (D1 to D6, R1) |
| MANIFEST-r1-review-gemini.md | Dec 9, 06:09 | Gemini, model not stated | Read the two samples only | 6 (turn, bD, inp.x, version labels, hub URLs, plus a known-issues note) |

The consolidation (06:22) used only the 06:02 ChatGPT review. The 06:33 review arrived after it, with the same file name. Dave noticed, and the owner handled it in the response.

## Verdicts on the 06:33 ChatGPT review and Gemini (fresh)

| Finding | Verdict | Severity (reviewer → adjudicator) | Evidence |
|---|---|---|---|
| ChatGPT D1: damaged APP marker drops a section on upgrade | Confirmed | major → major | Reproduced: TIG with a custom APP PANELS paragraph and its end marker damaged; `cli.js upgrade` exited 0 and the paragraph was gone. |
| ChatGPT D2: the form loses commas in colour names and board ids | Confirmed | major → **minor** | Read: `palette.read` split on every comma; `boards.write` dropped ids. It only bites with unusual names or explicit ids. |
| ChatGPT D3: the spec name goes raw into a script comment | Confirmed | major → **minor** | Reproduced: the name `Evil */ window.__pwned=1; /* end` ran as code. But an app file can already carry any code in APP CODE, which upgrades keep on purpose, so the real harm is a name containing `*/` breaking the app. |
| ChatGPT D4: a damaged project overwrites saved work | Confirmed | major → **minor** | Read: `openProject` saves settings, edits and the name, and says "Opened", before the picture decodes. The bug is a half-applied failed open with a false success message. Replacing the current work is what opening does anyway. |
| ChatGPT D5: a `null` spec throws | Confirmed | minor → minor | Reproduced: `readApp` threw `Cannot read properties of null (reading 'core')`. |
| ChatGPT D6: sliders are 28 px tall | Confirmed | minor → minor | Read: `input[type=range]{min-height:28px}` against house rule 6's 44 px. |
| ChatGPT R1: G4 and the game checklist disagree | Confirmed (requirements, for Dave) | minor → minor | `HOUSE-RULES.md` G4 says end screens and Turn Your Phone have Back to DIS **and** Get the Newest Version. The README, brief and core have Back only. |
| Gemini: Pablo has no `#turn` | Rejected | — | `generate.js:358` leaves `#turn` out only for `"orientation": "both"`, and `checkTurn` guards null. Changing the orientation regenerates the file with it. |
| Gemini: `$('bD')` has no null check | Rejected | — | Pablo always generates `#bD`, so there is no failure path. |
| Gemini: the frozen input has no `x` | Rejected | — | No change in behaviour; the review says so itself. |
| Gemini: version labels disagree | Partly confirmed (trivial) | — | Pablo's own APP comment says "game core 0.2" (the app's code, not Manifest's). TIG's `1.10.2` stamp is accurate for a sample built by 1.10.2, so that part isn't a defect. |
| Gemini: hub URLs put into links | Not adjudicated | — | Raised only inside a rubric table. The consolidation rejected it (trusted values, escaped). |

The 06:02 review's D1, D2 and R1 are the same defects as the 06:33 review's D5, D1 and D4, and they're confirmed above. Its R2 (a ? button inside the fold-out headings) was confirmed later by the accessibility scan (G01) and fixed in Manifest 1.11.1. Its R3, I1 and I2 weren't re-checked here.

## Compared with the original consolidation and the owner's response

- **Same calls:** every defect the consolidation accepted that this adjudication checked (F1 = D5, F2 = D1, F3 = D4), and its rejections of Gemini's `#turn`, `bD` and `inp.x`.
- **Missed by the consolidation:** four real findings in the 06:33 review (D2, D3, D6, R1), because the review arrived later under the same file name. The consolidation also wrote that "escaping looked right to both reviewers". D3 shows the generator didn't escape a name in a script comment, and it ran as code on 1.10.3. The owner fixed D2, D3 and D6 in 1.10.4 only because Dave pointed to the later file.
- **Severity:** the consolidation raised F3 (D4) to a major defect. This adjudication calls it minor, because the failure is a misleading half-open, not loss of work the user meant to keep.
- **F8 (TIG's 1.10.2 stamp):** the consolidation accepted it as an improvement. This adjudication doesn't count it as a defect. The owner fixed it anyway, so it changes nothing.
- **Still open:** R1 has been waiting for Dave since Dec 9. The owner left the core as Dave decided on Dec 4 (Back only), so either the G4 wording changes, or the core adds Get the Newest Version to end screens and Turn Your Phone.

## What the pilot shows

1. A fresh adjudicator agreed with the briefed coordinator on every shared call. The difference was coverage and calibration, not judgement. It found the missed review because it listed the folder first, and it rated two "major" findings lower.
2. The cheapest fix is procedural: every review gets a unique file name (reviewer, model and time), and every adjudication starts by counting the reviews.
3. Recording the model matters. Two "ChatGPT" reviews of the same candidate on the same night disagreed on four findings, because one could run a browser and the other couldn't.
