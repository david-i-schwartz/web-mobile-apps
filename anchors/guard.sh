#!/usr/bin/env bash
# Anchor guard: the approved references and the apps they judge never change in the same pull request or push.
# Usage: anchors/guard.sh BASE_SHA HEAD_SHA
# Approved references = anything in anchors/ or play/ (recorded playthroughs) but their READMEs. The apps = anything outside anchors/, play/, .github/,
# .gitignore and the instruction files (AGENTS.md, CLAUDE.md, GEMINI.md, HOUSE-RULES.md)
# (src/, site.json, tools/ and the built folders). The check script (anchors/check.py) counts as a reference too,
# so a change that weakens the judge has to go through its own review as well.
set -euo pipefail
base="$1"; head="$2"
if [ -z "$base" ] || [ "$base" = "0000000000000000000000000000000000000000" ]; then
  echo "No earlier commit to compare with; nothing to guard."; exit 0
fi
changed=$(git diff --name-only "$base" "$head")
refs=$(printf '%s\n' "$changed" | grep -E '^(anchors|play)/' | grep -vE '^(anchors|play)/README\.md$' || true)
apps=$(printf '%s\n' "$changed" | grep -vE '^(anchors/|play/|\.github/|\.gitignore$|AGENTS\.md$|CLAUDE\.md$|GEMINI\.md$|HOUSE-RULES\.md$)' | grep -v '^$' || true)
if [ -n "$refs" ] && [ -n "$apps" ]; then
  echo "::error::Approved anchors or recorded playthroughs changed together with the apps they judge. Put them in a pull request of their own, for the owner to review."
  echo "Anchor files changed:"; printf '  %s\n' $refs
  echo "App files changed:"; printf '  %s\n' $apps | head -20
  exit 1
fi
echo "Anchor guard ok: $( [ -n "$refs" ] && echo 'anchors changed on their own' || echo 'no anchor changes')."
