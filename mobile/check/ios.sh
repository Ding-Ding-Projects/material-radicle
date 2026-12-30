#!/bin/bash
# Runs the check build in a simulator: three starts of the app, ended once in the middle of a file.
set -u
P=dev.dingding.materialradicle.phone
D=$(cd "$(dirname "$0")" && pwd)
node "$D/server.mjs" & SERVER=$!
trap 'kill $SERVER' EXIT
xcrun simctl install booted "$1" || exit 1
box() { echo "$(xcrun simctl get_app_container booted $P data)/Library/Application Support/storage"; }
wait_for() { local i=0; until [ -s "$(box)/$1" ]; do i=$((i+1)); if [ $i -gt "$2" ]; then echo "FAIL $1 never came"; ls -l "$(box)"; xcrun simctl spawn booted log show --last 4m --predicate 'process == "App"' --style compact | tail -60; exit 1; fi; sleep 1; done; }
go() { xcrun simctl launch booted $P >/dev/null; }
go; wait_for check-kill 240
xcrun simctl terminate booted $P; echo "Ended the app in the middle of a file."
ls -l "$(box)" | grep part
go; wait_for check-2 90; sleep 1; xcrun simctl terminate booted $P
go
for i in $(seq 1 1200); do
  [ -s "$(box)/check-3" ] && break
  if [ -s "$(box)/check-shot" ]; then
    NAME=$(cat "$(box)/check-shot"); xcrun simctl io booted screenshot s.png >/dev/null 2>&1
    sips -Z 780 -s format jpeg -s formatOptions 60 s.png --out s.jpg >/dev/null; echo "SHOT $NAME $(base64 -i s.jpg | tr -d '\n')"
    rm -f "$(box)/check-shot"
  fi
  sleep 0.2
done
wait_for check-3 30
for n in 1 2 3; do echo "--- start $n"; cat "$(box)/check-$n"; done | tee result.txt
[ "$(grep -c 'RESULT passed' result.txt)" = 3 ]
