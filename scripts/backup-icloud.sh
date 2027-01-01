#!/bin/sh
# Mirror the maeum mind into one plain-source folder in iCloud Drive (no snapshots;
# git already keeps history of the code repo, so the state is just kept current):
#   <DEST>/state/...            <- mirror of the state dir (~/.maeum, work/ excluded)
#   <DEST>/harness/AGENTS.md
set -eu
STATE="${MAEUM_STATE:-$HOME/.maeum}"
DEST="${MAEUM_BACKUP_DIR:-$HOME/Library/Mobile Documents/com~apple~CloudDocs/maeum-backup}"

if [ ! -d "$STATE" ]; then
  echo "maeum backup: no state at $STATE" >&2
  exit 1
fi
mkdir -p "$DEST"

# One-way mirror: deletes files removed from the state, never touches work/.
rsync -a --delete --exclude '/work/' "$STATE/" "$DEST/state/"

harness=$(sed -n 's/.*"harness"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$STATE/policy.json" 2>/dev/null || true)
if [ -n "${harness:-}" ] && [ -f "$harness/AGENTS.md" ]; then
  mkdir -p "$DEST/harness"
  cp -p "$harness/AGENTS.md" "$DEST/harness/AGENTS.md"
fi

echo "maeum backup: $DEST"
