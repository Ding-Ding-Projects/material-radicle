#!/bin/bash
# getboards.sh <run> <dir> <secs>
cd /home/claude/look; for i in $(seq 1 $(($3/8))); do git fetch -q origin +look-boards:refs/remotes/origin/look-boards 2>/dev/null; [ "$(git show origin/look-boards:RUN 2>/dev/null)" = "$1" ] && break; sleep 8; done
[ "$(git show origin/look-boards:RUN 2>/dev/null)" = "$1" ] || { echo not yet; exit; }
rm -rf ../frames/$2; mkdir -p ../frames/$2; git archive origin/look-boards | tar -x -C ../frames/$2; for d in design deploy github-mode; do echo $d $(ls ../frames/$2/$d | wc -l); done
