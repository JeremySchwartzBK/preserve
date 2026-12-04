#!/bin/bash
# Rebuilds one copy from a saved capture, without visiting the live site: build, export, own stylesheet, fonts, scrub,
# steady (the same steps as make-copy.mjs after capture). Usage: rebuild-copy.sh <harnessDir> <savedSiteDir> <outStageDir>
# Files are copied with their dates kept: the build stamps the copy with the moment of capture, read from the saved
# page's date, so two builds of one capture come out as the same files.
set -e
H=$1; SRC=$2; OUT=$3
W=$(mktemp -d); id=$(basename "$SRC")
mkdir -p "$W/$id"
( cd "$SRC" && find . -maxdepth 1 -mindepth 1 ! -name '*.png' ! -name variants ! -name 'pin-fix' -exec cp -rp {} "$W/$id/" \; )
mkdir -p "$(dirname "$OUT")"; cd "$H"
node rebuild.mjs "$W/$id" frozen-opt > "$OUT.log" 2>&1
rm -rf "$OUT"
node export-static.mjs "$W/$id" "$(basename "$OUT")" "$(dirname "$OUT")" >> "$OUT.log" 2>&1
node own-css.mjs "$OUT" >> "$OUT.log" 2>&1
python3 subset-fonts.py "$OUT" >> "$OUT.log" 2>&1
url=$(python3 -c "import json,sys;print(json.load(open(sys.argv[1])).get('url',''))" "$SRC/capture-info.json")
python3 scrub.py "$OUT" "$url" >> "$OUT.log" 2>&1
node steady.mjs "$OUT" "$W/$id" >> "$OUT.log" 2>&1
rm -rf "$W"
