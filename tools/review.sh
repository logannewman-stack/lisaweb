#!/usr/bin/env bash
# Independent review of the site: shoot every page (section ids discovered from the HTML),
# run the interaction checks, tile a contact sheet, and print a one-line verdict.
#   tools/review.sh <siteRoot> <outDir>
set -u
ROOT="$1"; OUT="$2"; T="$(cd "$(dirname "$0")" && pwd)"
rm -rf "$OUT"; mkdir -p "$OUT"
LOG="$OUT/review.log"; : > "$LOG"
for PAGE in index.html about.html story.html philosophy.html explore.html connect.html coming-soon.html 404.html; do
  [ -f "$ROOT/$PAGE" ] || { [ "$PAGE" = coming-soon.html ] && continue; echo "## $PAGE MISSING" | tee -a "$LOG"; continue; }
  IDS=$(grep -o '<section[^>]*id="[^"]*"' "$ROOT/$PAGE" | sed 's/.*id="\([^"]*\)".*/\1/' | grep -v '^top$' | paste -sd, -)
  echo "## $PAGE ids=$IDS" | tee -a "$LOG"
  EXTRA=""; [ "$PAGE" = index.html ] && EXTRA="--reduced"
  node "$T/shoot.mjs" "$ROOT" "$OUT" "$IDS" --page="$PAGE" $EXTRA 2>&1 | grep -v '^screenshots in' | tee -a "$LOG"
done
echo "## interact" | tee -a "$LOG"
node "$T/interact.mjs" "$ROOT" 2>&1 | tee -a "$LOG" | grep -E 'FAIL|failed of|NOTE'
python3.12 -I "$T/contact_sheet.py" "$OUT" "$OUT/contact.png" | tee -a "$LOG"
echo "## verdict"
echo "problems: $(grep -cE 'console.error|pageerror|failed:|HTTP [45]|no element with id|font .* failed|MISSING' "$LOG") ; overflow>0: $(grep -oE 'overflow=[0-9]+px' "$LOG" | grep -vc 'overflow=0px') ; broken links: $(grep -oE 'brokenLocalLinks=\[[^]]+\]' "$LOG" | wc -l) ; brokenImages: $(grep -oE 'brokenImages=\[[^]]+\]' "$LOG" | wc -l) ; missingAnchors: $(grep -oE 'missingAnchors=\[[^]]+\]' "$LOG" | wc -l) ; duplicateIds: $(grep -oE 'duplicateIds=\[[^]]+\]' "$LOG" | wc -l) ; noAlt: $(grep -oE 'imagesWithoutAlt=\[[^]]+\]' "$LOG" | wc -l) ; interact: $(grep -oE '[0-9]+ failed of [0-9]+' "$LOG")"
