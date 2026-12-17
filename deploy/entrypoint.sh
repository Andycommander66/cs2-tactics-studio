#!/bin/sh
set -eu

MKDOCS_ROOT="/app/mkdocs-material/data"
SEED_DIR="/app/seed/mkdocs-data"

# Initialize mounted directories if empty on first run
mkdir -p "$MKDOCS_ROOT/docs/cs2" "$MKDOCS_ROOT/docs/assets/strats" "$MKDOCS_ROOT/docs/assets/uploads"
if [ ! -f "$MKDOCS_ROOT/mkdocs.yml" ] && [ -f "$SEED_DIR/mkdocs.yml" ]; then
  cp "$SEED_DIR/mkdocs.yml" "$MKDOCS_ROOT/mkdocs.yml"
fi
if [ -z "$(ls -A "$MKDOCS_ROOT/docs/cs2" 2>/dev/null)" ] && [ -d "$SEED_DIR/docs/cs2" ]; then
  cp -r "$SEED_DIR/docs/cs2/." "$MKDOCS_ROOT/docs/cs2/"
fi

# Refresh notes manifest and build MkDocs static site atomically on container start
cd /app
ENABLE_NOTES_SYNC_API=1 SYNC_MANIFEST_ONLY=1 node /app/tools/sync-mkdocs.mjs
cd "$MKDOCS_ROOT"
rm -rf site.staging site.prev
mkdocs build -d site.staging
if [ -d site ]; then mv site site.prev; fi
mv site.staging site
rm -rf site.prev

# Start Markdown Notes Sync Server in background
export PORT=3001
export HOST=127.0.0.1
export MKDOCS_ROOT="$MKDOCS_ROOT"
export MKDOCS_BIN="mkdocs"
node /app/server/notes-sync-server.mjs &
SYNC_PID=$!

# Graceful shutdown helper
trap 'kill -TERM "$SYNC_PID" 2>/dev/null || true; exit 0' INT TERM

# Wait briefly for Node sync API
i=0
while [ "$i" -lt 20 ]; do
  if curl -fsS http://127.0.0.1:3001/api/notes/health >/dev/null 2>&1; then
    break
  fi
  i=$((i + 1))
  sleep 0.25
done

echo "[entrypoint] Starting Nginx on port 80 (Notes Sync API PID=$SYNC_PID)"
exec nginx -g "daemon off;"
