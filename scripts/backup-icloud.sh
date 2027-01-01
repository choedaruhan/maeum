#!/bin/sh
# Back up the maeum mind as plain, readable source files (no archive):
#   <DEST>/maeum-state-<ts>/maeum/...   <- copy of the state dir (work/ excluded)
#   <DEST>/maeum-state-<ts>/harness/AGENTS.md
# Keeps the newest MAEUM_BACKUP_KEEP snapshots (default 14).
set -eu
STATE="${MAEUM_STATE:-$HOME/.maeum}"
DEST="${MAEUM_BACKUP_DIR:-$HOME/Library/Mobile Documents/com~apple~CloudDocs/maeum-backups}"
KEEP="${MAEUM_BACKUP_KEEP:-14}"

if [ ! -d "$STATE" ]; then
  echo "maeum backup: no state at $STATE" >&2
  exit 1
fi
mkdir -p "$DEST"
ts=$(date +%Y%m%d-%H%M%S)
snap="$DEST/maeum-state-$ts"
tmp="$DEST/.maeum-state-$ts.tmp"
rm -rf "$tmp"
mkdir -p "$tmp/maeum"

# Plain file copy of the state, skipping the volatile work/ dir.
(cd "$STATE" && find . -path ./work -prune -o -type f -print | while IFS= read -r f; do
  rel=${f#./}
  mkdir -p "$tmp/maeum/$(dirname "$rel")"
  cp -p "$STATE/$rel" "$tmp/maeum/$rel"
done)

harness=$(sed -n 's/.*"harness"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$STATE/policy.json" 2>/dev/null || true)
if [ -n "${harness:-}" ] && [ -f "$harness/AGENTS.md" ]; then
  mkdir -p "$tmp/harness"
  cp -p "$harness/AGENTS.md" "$tmp/harness/AGENTS.md"
fi

mv "$tmp" "$snap"

# Keep only the newest KEEP snapshots; drop older snapshots and legacy tar.gz archives.
ls -1dt "$DEST"/maeum-state-*/ 2>/dev/null | awk -v k="$KEEP" 'NR>k' | while IFS= read -r d; do rm -rf "$d"; done
rm -f "$DEST"/maeum-state-*.tar.gz
echo "maeum backup: $snap"
