#!/bin/bash
# waitboards.sh <dir> <secs>
cd /home/claude/look; H=$(git rev-parse HEAD); R=repos/Ding-Ding-Projects/material-radicle
for i in $(seq 1 $(($2/10))); do S=$(gh api "$R/actions/runs?head_sha=$H" -q '.workflow_runs[]|select(.name=="Look boards")|"\(.status) \(.conclusion) \(.id)"'); case "$S" in completed*) break;; esac; sleep 10; done
echo "$S"; ID=${S##* }; case "$S" in completed*) ;; *) gh api "$R/actions/runs/$ID/jobs" -q '.jobs[]|"\(.name) \(.status)"'; exit;; esac
rm -rf ../frames/$1; mkdir -p ../frames/$1; for a in $(gh api "$R/actions/runs/$ID/artifacts?per_page=20" -q '.artifacts[].id'); do gh api "$R/actions/artifacts/$a/zip" > /tmp/a.zip && unzip -qo /tmp/a.zip -d ../frames/$1; done; for d in design deploy github-mode; do echo $d $(ls ../frames/$1/$d | wc -l); done
