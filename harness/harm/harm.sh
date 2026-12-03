#!/bin/bash
# Faster harm check: rebuild saved captures under two code versions and compare what visitors would see, without
# visiting any live site. Covers build, export, own stylesheet, fonts, scrub and steady; NOT capture or the quality check
# (for those, a full 58-site run is still needed). About 75 minutes for 55 sites at 3 at a time on a 4-core machine.
#
# Usage: HARM_WORK=<saved captures> harness/harm/harm.sh <baseRef> <newRef> [jobs=3]
#   HARM_WORK  a run's work folder (one folder per site with manifest.json, raw/, rendered-*.html ...), e.g. a 58-site
#              run's <run>/work. Captures are not in the repo (about 45 MB each).
#   HARM_DIR   cache and results (default /tmp/preserve-harm): out/<sha>/<site> holds the copies built by each code
#              version, so the base is built once per main; cmp-<base>-<new>/results.json holds the comparison.
# Output: one line per site, e.g. `site ["1024:0.00","1440:0.40","390:0.00"]`, with CHANGED where a width differs by
# more than 0.5% and by more than twice what the base copy differs from itself between two loads.
# Under a site whose files differ, a "rules:" line names our scripts and markers that the two versions apply differently.
set -u
HERE=$(cd "$(dirname "$0")" && pwd); REPO=$(git -C "$HERE" rev-parse --show-toplevel)
WORK=${HARM_WORK:?set HARM_WORK to a run\'s saved work folder}; J=${3:-3}; H=${HARM_DIR:-/tmp/preserve-harm}
mkdir -p "$H/out"
git -C "$REPO" fetch -q origin main 2>/dev/null
build() {
  local sha=$(git -C "$REPO" rev-parse --short=12 "$1"); local wt=$H/wt-$sha out=$H/out/$sha
  [ -d "$wt" ] || { git -C "$REPO" worktree add -q --detach "$wt" "$sha"; ln -sfn "$REPO/harness/node_modules" "$wt/harness/node_modules"; }
  mkdir -p "$out"
  ls "$WORK" | while read s; do [ -f "$WORK/$s/manifest.json" ] && [ ! -f "$out/$s/desktop.html" ] && echo "$s"; done |
    xargs -P "$J" -I{} bash -c "'$HERE/rebuild-copy.sh' '$wt/harness' '$WORK/{}' '$out/{}' || echo FAILED {}" >&2
  echo "$sha"
}
A=$(build "$1"); B=$(build "$2")
node "$HERE/compare.mjs" "$H/wt-$B/harness" "$H/out/$A" "$H/out/$B" "$H/cmp-$A-$B"
