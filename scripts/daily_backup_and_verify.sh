#!/usr/bin/env bash
set -euo pipefail
SITE_DIR="$(cd "$(dirname "$0")/.." && pwd)"
PY="$SITE_DIR/.venv/bin/python"
if [ ! -x "$PY" ]; then
  PY="$(command -v python3)"
fi
echo "Running daily DB + source backup and non-destructive restoration test for $SITE_DIR..."
"$PY" "$SITE_DIR/backup_and_restore.py" daily
