#!/usr/bin/env bash
set -euo pipefail
SITE_DIR="$(cd "$(dirname "$0")/.." && pwd)"
AUDIT="$SITE_DIR/.venv/bin/pip-audit"
if [ ! -x "$AUDIT" ]; then
  AUDIT="pip-audit"
fi
echo "Scanning runtime dependencies in $SITE_DIR/requirements.txt for known CVEs..."
"$AUDIT" -r "$SITE_DIR/requirements.txt" --progress-spinner off
