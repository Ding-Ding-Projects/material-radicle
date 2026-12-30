#!/bin/sh
# Runs the check build on the emulator: three starts of the app, ended once in the middle of a file.
set -u
P=dev.dingding.materialradicle.phone
D=$(dirname "$0")
node "$D/server.mjs" & SERVER=$!
trap 'kill $SERVER' EXIT
adb install -r "$1"
has() { adb shell "run-as $P ls files/storage/$1" 2>/dev/null | grep -q "$1"; }
wait_for() { i=0; until has "$1"; do i=$((i+1)); if [ $i -gt "$2" ]; then echo "FAIL $1 never came"; adb logcat -d | grep -iE "capacitor|chromium|AndroidRuntime|$P" | tail -60; exit 1; fi; sleep 1; done; }
go() { adb shell am start -W -n $P/.MainActivity >/dev/null; }
adb logcat -c
go; wait_for check-kill 240
adb shell am force-stop $P; echo "Ended the app in the middle of a file."
adb shell "run-as $P ls -l files/storage" | grep part
go; wait_for check-2 90; adb shell am force-stop $P
go; wait_for check-3 240
for n in 1 2 3; do echo "--- start $n"; adb shell "run-as $P cat files/storage/check-$n"; done | tee result.txt
[ "$(grep -c 'RESULT passed' result.txt)" = 3 ]
