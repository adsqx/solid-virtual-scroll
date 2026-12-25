#!/bin/sh
# Every run behind the README tables, one short process at a time.
# Usage: CHROMIUM_PATH=... ./run-all.sh [output-directory]
# RUNNER prefixes each timing process, for example "flock /tmp/bench.lock" on a shared host.
set -e
cd "$(dirname "$0")"
out=${1:-results}
run() { $RUNNER node perf.mjs "$@"; }
node sizes.mjs
for framework in solid react angular; do
  for count in 10000 100000; do
    run mount --fw $framework --count $count --reps 5 --out "$out/mount-$framework-$count.json"
  done
  for round in 0 1 2; do
    run scroll --fw $framework --reps 1 --round $round --out "$out/scroll-$framework-$round.json"
    run scroll --fw $framework --fixed --reps 1 --round $round --out "$out/scroll-$framework-fixed-$round.json"
  done
  run behaviour --fw $framework --reps 1 --out "$out/behaviour-$framework.json"
  run behaviour --fw $framework --fixed --reps 1 --out "$out/behaviour-$framework-fixed.json"
done
node report.mjs "$out"
