#!/bin/sh
# Runs the check build on the emulator: three starts of the app, ended once in the middle of a file.
set -u
P=dev.dingding.materialradicle.phone
D=$(dirname "$0")
node "$D/server.mjs" & SERVER=$!
trap 'kill $SERVER' EXIT
adb shell settings put global hide_error_dialogs 1
# What a person does: the newest published version is on the phone, and this one goes over it.
URL=https://github.com/Ding-Ding-Projects/material-radicle/releases/download/phone-latest/Material-Radicle-android.apk
if curl -fsSL --retry 3 -o before.apk "$URL" && adb install -r before.apk; then
  adb install -r out/*-android.apk || { echo "FAIL the new version does not install over the published one"; exit 1; }
  echo "ok   the new version installs over the published one: $(adb shell dumpsys package $P | grep -m1 versionName | tr -d ' ')"
  adb uninstall $P
fi
adb install -r "$1"
has() { adb shell "run-as $P ls files/storage/$1" 2>/dev/null | grep -q "$1"; }
wait_for() { i=0; until has "$1"; do i=$((i+1)); if [ $i -gt "$2" ]; then echo "FAIL $1 never came"; adb logcat -d | grep -iE "capacitor|chromium|AndroidRuntime|$P" | tail -60; exit 1; fi; sleep 1; done; }
go() { adb shell am start -W -n $P/.MainActivity >/dev/null; }
adb logcat -c
rm -f result.txt
# Each report is read before the next start, because the last one deletes Storage.
report() { echo "--- start $1"; adb shell "run-as $P cat files/storage/check-$1" | tee -a result.txt; }
go; wait_for check-kill 240; report 1
adb shell am force-stop $P; echo "Ended the app in the middle of a file."
adb shell "run-as $P ls -l files/storage" | grep part
go; wait_for check-2 90; report 2; adb shell am force-stop $P
go; wait_for check-3 240; report 3
[ "$(grep -c 'RESULT passed' result.txt)" = 3 ]
