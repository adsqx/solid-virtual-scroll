#!/bin/sh
# Every timing run behind the README tables, one short process at a time.
# Usage: CHROMIUM_PATH=... ./run-all.sh [output-directory] [lock-file]
set -e
cd "$(dirname "$0")"
out=${1:-results}
lock=${2:-/tmp/virtual-scroll-bench.lock}
run() { flock "$lock" node perf.mjs "$@"; }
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
