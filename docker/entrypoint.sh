#!/bin/sh
# Starts a real Radicle node, radicle-httpd and Material Radicle in one container.
set -eu
export RAD_HOME=${RAD_HOME:-/radicle}
export RAD_PASSPHRASE=${RAD_PASSPHRASE:-}
ALIAS=${RAD_ALIAS:-material-radicle}
mkdir -p "$RAD_HOME"

if [ ! -f "$RAD_HOME/keys/radicle" ]; then
  echo "First start: creating the Radicle identity '$ALIAS'"
  rad auth --alias "$ALIAS" --stdin </dev/null || printf '%s\n' "$RAD_PASSPHRASE" | rad auth --alias "$ALIAS" --stdin
fi
rad self || true

echo "Starting radicle-node on 0.0.0.0:${RAD_NODE_PORT:-8776}"
radicle-node --listen "0.0.0.0:${RAD_NODE_PORT:-8776}" &
NODE=$!
echo "Starting radicle-httpd on 127.0.0.1:8081"
radicle-httpd --listen 127.0.0.1:8081 &
HTTPD=$!

trap 'kill $NODE $HTTPD 2>/dev/null; exit 0' INT TERM
echo "Material Radicle on http://0.0.0.0:${PORT:-8080}"
APP_DIR=${APP_DIR:-$(dirname "$0")}
[ -d "$APP_DIR/ui" ] || APP_DIR=/app
RADICLE_HTTPD=http://127.0.0.1:8081 STATIC_DIR="$APP_DIR/ui" node "$APP_DIR/server/src/server.mjs" &
APP=$!
# Exit if any part stops, so the container restarts cleanly.
while kill -0 $NODE 2>/dev/null && kill -0 $HTTPD 2>/dev/null && kill -0 $APP 2>/dev/null; do sleep 5; done
echo "A service stopped; exiting."
kill $NODE $HTTPD $APP 2>/dev/null || true
exit 1
