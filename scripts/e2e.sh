#!/usr/bin/env bash
# Build the web app, serve it, and run the browser suites three at a time.
#   scripts/e2e.sh              every suite
#   scripts/e2e.sh one piano    just these
# (pages needs the GitHub Pages sub-folder build, so it only runs by name)
#   E2E_DIST=dir SKIP_BUILD=1   use a build that is already there
set -uo pipefail
cd "$(dirname "$0")/.."
OUT="${E2E_DIST:-dist-e2e}"
PORT="${E2E_PORT:-8081}"
LOGS="${E2E_LOGS:-$(mktemp -d)}"
[ -n "${SKIP_BUILD:-}" ] || EXPO_OFFLINE=1 CI=1 npx expo export --platform web --output-dir "$OUT" >/dev/null || exit 1
node e2e/serve.mjs "$OUT" "$PORT" >/dev/null 2>&1 &
SERVE=$!
trap 'kill $SERVE' EXIT
sleep 1
export LOGS BASE_URL="http://localhost:$PORT"
if [ $# -gt 0 ]; then SUITES=("$@"); else mapfile -t SUITES < <(ls e2e/*.e2e.cjs | xargs -n1 basename | sed 's/\.e2e\.cjs$//' | grep -vx pages); fi
run() { if timeout "${E2E_TIMEOUT:-240}" node "e2e/$1.e2e.cjs" >"$LOGS/$1.log" 2>&1; then echo "ok    $1"; else echo "FAIL  $1  ($LOGS/$1.log)"; touch "$LOGS/failed"; fi; }
export -f run
rm -f "$LOGS/failed"
printf '%s\n' "${SUITES[@]}" | xargs -P "${E2E_JOBS:-3}" -I{} bash -c 'run {}'
[ ! -e "$LOGS/failed" ]
