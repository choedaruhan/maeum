#!/bin/sh
# Restore ~/.maeum from the iCloud mirror <DEST>/state.
# Refuses to overwrite an existing state dir unless given --force.
set -eu
STATE="${MAEUM_STATE:-$HOME/.maeum}"
SRC="${MAEUM_BACKUP_DIR:-$HOME/Library/Mobile Documents/com~apple~CloudDocs/beoreut}/state"

if [ ! -d "$SRC" ]; then
  echo "maeum restore: no backup at $SRC" >&2
  exit 1
fi
if [ -e "$STATE" ] && [ "${1:-}" != "--force" ]; then
  echo "maeum restore: $STATE exists; pass --force to replace it" >&2
  exit 1
fi
rm -rf "$STATE"
mkdir -p "$STATE"
(cd "$SRC" && find . -type f -print) | while IFS= read -r f; do
  rel=${f#./}
  mkdir -p "$STATE/$(dirname "$rel")"
  cp -p "$SRC/$rel" "$STATE/$rel"
done
echo "maeum restore: $STATE ($(find "$STATE" -type f | wc -l | tr -d ' ') files) from $SRC"
