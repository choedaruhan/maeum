#!/bin/sh
# Back up the maeum mind (state dir + the harness AGENTS.md) to iCloud Drive.
# Keeps the newest MAEUM_BACKUP_KEEP archives (default 14). The volatile work/ dir is excluded.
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
name="maeum-state-$ts.tar.gz"
tmp="$DEST/.$name.tmp"

stage=$(mktemp -d "${TMPDIR:-/tmp}/maeum-backup.XXXXXX")
trap 'rm -rf "$stage"' EXIT
cp -R "$STATE" "$stage/maeum"
rm -rf "$stage/maeum/work"
harness=$(sed -n 's/.*"harness"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$STATE/policy.json" 2>/dev/null || true)
if [ -n "${harness:-}" ] && [ -f "$harness/AGENTS.md" ]; then
  mkdir -p "$stage/harness"
  cp "$harness/AGENTS.md" "$stage/harness/AGENTS.md"
fi
if [ -d "$stage/harness" ]; then
  tar -czf "$tmp" -C "$stage" maeum harness
else
  tar -czf "$tmp" -C "$stage" maeum
fi
mv "$tmp" "$DEST/$name"
ls -1t "$DEST"/maeum-state-*.tar.gz 2>/dev/null | awk -v k="$KEEP" 'NR>k' | while IFS= read -r f; do rm -f "$f"; done
echo "maeum backup: $DEST/$name"
