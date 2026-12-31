#!/bin/sh
# Starts a real Radicle node, radicle-httpd and Material Radicle in one container.
set -eu
export RAD_HOME=${RAD_HOME:-/radicle}
export RAD_PASSPHRASE=${RAD_PASSPHRASE:-}
ALIAS=${RAD_ALIAS:-material-radicle}
APP_DIR=${APP_DIR:-$(dirname "$0")}
[ -d "$APP_DIR/ui" ] || APP_DIR=/app
mkdir -p "$RAD_HOME"

if [ ! -f "$RAD_HOME/keys/radicle" ]; then
  echo "First start: creating the Radicle identity '$ALIAS'"
  rad auth --alias "$ALIAS" --stdin </dev/null || printf '%s\n' "$RAD_PASSPHRASE" | rad auth --alias "$ALIAS" --stdin
  # Set the initial default once. Existing profiles and explicit blocks are untouched.
  node "$APP_DIR/server/src/initial-seeding.mjs"
fi
rad self || true
# Commits made from the app need a Git author; use the node alias unless one is already set.
git config --global user.name >/dev/null 2>&1 || git config --global user.name "$ALIAS"
git config --global user.email >/dev/null 2>&1 || git config --global user.email "$ALIAS@radicle.local"

# A restore from a backup is put in place here, before the node starts, so nothing is in use.
node "$APP_DIR/server/src/apply-restore.mjs" || true
export MR_ENTRYPOINT=1

echo "Starting radicle-node on 0.0.0.0:${RAD_NODE_PORT:-8776}"
# The node writes to node/node.log, where `rad node logs` reads it; the log is also shown here.
mkdir -p "$RAD_HOME/node"
# A node that was stopped hard leaves its socket behind, and the next one then refuses to start.
rm -f "$RAD_HOME/node/control.sock"
start_node() {
radicle-node --listen "0.0.0.0:${RAD_NODE_PORT:-8776}" >>"$RAD_HOME/node/node.log" 2>&1 &
NODE=$!
}
export MR_NODE_RESTART="$(mktemp -d)/restart"
start_node
tail -n 0 -F "$RAD_HOME/node/node.log" &
echo "Starting radicle-httpd on 127.0.0.1:8081"
radicle-httpd --listen 127.0.0.1:8081 &
HTTPD=$!

APP=
# The app is told first and waited for: it asks running game servers to save their worlds.
trap '[ -n "$APP" ] && kill $APP 2>/dev/null && wait $APP; kill $NODE $HTTPD 2>/dev/null; exit 0' INT TERM
echo "Material Radicle on http://0.0.0.0:${PORT:-8080}"
RADICLE_HTTPD=http://127.0.0.1:8081 STATIC_DIR="$APP_DIR/ui" node "$APP_DIR/server/src/server.mjs" &
APP=$!
# Exit if any part stops, so the container restarts cleanly.
while kill -0 "$HTTPD" 2>/dev/null && kill -0 "$APP" 2>/dev/null; do
  if ! kill -0 "$NODE" 2>/dev/null; then
    [ -f "$MR_NODE_RESTART" ] || break
    wait "$NODE" || true
    start_node
    rm -f "$MR_NODE_RESTART"
  fi
  sleep 1
done
echo "A service stopped; exiting."
kill $NODE $HTTPD $APP 2>/dev/null || true
wait $APP 2>/dev/null || true
exit 1
