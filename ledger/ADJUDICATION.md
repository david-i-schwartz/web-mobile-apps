# Fresh adjudication

Blind-spot move 5. Reviewers find things; someone has to decide which findings are real. That someone must not be the chat that built the work or briefed the round, because a builder judging outside findings about its own work shares its blind spots and has a stake in the answer.

## Who may adjudicate

- A session that **did not build, brief, freeze or coordinate** the round. A new Claude thread or session is the default. Another vendor's model is fine too.
- It may have worked elsewhere in the project, but it must say in its report what it had already seen of the round.
- The owner settles anything the adjudicator marks **unsure**, and every severity change on a Must item.

## What it reads, in this order

1. The round's manifest and rubric (what was asked).
2. **Every** review file in the round folder. Before reading any of them, list the folder and count the reviews by reviewer and save time. Two files can share a name. In Manifest round 1, the consolidation missed a whole second ChatGPT review that way.
3. The frozen candidate itself: the code at the frozen commit or the frozen files.
4. **Not** the consolidation, the owner's response or any fix, until its own verdicts are written down with a time stamp. After that, it reads them only to compare.

## What it does with each finding

- Re-check it against the frozen candidate: reproduce it when it can (a command, a fixture, a browser run), and otherwise read the cited code.
- Verdict: **confirmed**, **rejected** or **unsure**, each with one line of evidence. Severity is its own call. Say when it differs from the reviewer's.
- Scope: kit, app, or requirements (a conflict between written rules, for the owner).
- No new findings of its own. Anything it notices goes in a separate "Noticed" list, so that adjudicating never turns into a third review.

## Where the verdicts go

- One report per round in `ledger/adjudications/<round>.md`: the verdict table, then a comparison with the original consolidation when there was one.
- One row per reviewer in `ledger/reviews.csv`, with the reviewer's model, `findings`, `confirmed`, `rejected`, and `adjudicated_by`. The drift ledger (`ledger/drift.py`) picks these up, so each reviewer builds a running hit rate.
- Both go in a pull request that changes only `ledger/`. The owner merges it.

## The prompt for a fresh session

> You are the fresh adjudicator for <round> (rules: ledger/ADJUDICATION.md in david-i-schwartz/web-mobile-apps). You did not build or brief this round. List the round folder <link>, count the reviews by reviewer and time, read the manifest, rubric and every review, and check each finding against the frozen candidate <commit or files>. Write and time-stamp your verdicts before you open the consolidation or the owner's response. Then compare, write ledger/adjudications/<round>.md, add one row per reviewer to ledger/reviews.csv, and open a pull request that changes only ledger/. Don't fix anything, and don't merge.
