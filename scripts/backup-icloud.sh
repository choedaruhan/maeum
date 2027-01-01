#!/bin/sh
# Mirror the maeum mind and skeleton into one plain-source folder in iCloud Drive.
# Local (~/.maeum, ~/Code/maeum) is the source of truth; iCloud is a periodic backup
# (no snapshots; git keeps the code history on GitHub; personal memory never goes to git):
#   <DEST>/state/...            <- mirror of the state dir (~/.maeum, work/ excluded)
#   <DEST>/src/...              <- mirror of the repo working tree (.git, build artifacts excluded)
#   <DEST>/harness/AGENTS.md
set -eu
STATE="${MAEUM_STATE:-$HOME/.maeum}"
REPO="${MAEUM_REPO:-$(cd "$(dirname "$0")/.." && pwd)}"
DEST="${MAEUM_BACKUP_DIR:-$HOME/Library/Mobile Documents/com~apple~CloudDocs/beoreut}"

if [ ! -d "$STATE" ]; then
  echo "maeum backup: no state at $STATE" >&2
  exit 1
fi
mkdir -p "$DEST"

mirror() {
  # mirror <src> <dst> <exclude-name>... : plain-file copy, then swap in place
  src=$1; dst=$2; shift 2
  tmp="$DEST/.$(basename "$dst").tmp"
  rm -rf "$tmp"
  mkdir -p "$tmp"
  prune=""
  for x in "$@"; do prune="$prune -name $x -o"; done
  (cd "$src" && find . \( ${prune% -o} \) -prune -o -type f -print) | while IFS= read -r f; do
    rel=${f#./}
    mkdir -p "$tmp/$(dirname "$rel")"
    cp -p "$src/$rel" "$tmp/$rel"
  done
  rm -rf "$dst"
  mv "$tmp" "$dst"
  echo "$(find "$dst" -type f | wc -l | tr -d ' ')"
}

n=$(mirror "$STATE" "$DEST/state" work snapshots telemetry staging logs)
echo "maeum backup: state $n files"
if [ -d "$REPO" ]; then
  n=$(mirror "$REPO" "$DEST/src" .git .blood target .superpowers maeum)
  echo "maeum backup: src $n files"
fi

harness=$(sed -n 's/.*"harness"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$STATE/policy.json" 2>/dev/null || true)
if [ -n "${harness:-}" ] && [ -f "$harness/AGENTS.md" ]; then
  mkdir -p "$DEST/harness"
  cp -p "$harness/AGENTS.md" "$DEST/harness/AGENTS.md"
fi

echo "maeum backup: $DEST"
