#!/bin/sh
set -eu
export NEXT_TELEMETRY_DISABLED=1
export NODE_OPTIONS="${NODE_OPTIONS:-} --require=./services/demo/deny-egress.cjs"
DEMO_EGRESS_LOG=$(mktemp)
export DEMO_EGRESS_LOG
trap 'rm -f "$DEMO_EGRESS_LOG"' EXIT
node node_modules/next/dist/bin/next build
if [ -s "$DEMO_EGRESS_LOG" ]; then
  echo "ServeFlow build failed: blocked non-local Node connection." >&2
  exit 1
fi
node -e 'const assert = require("node:assert/strict"); const routes = require("./.next/routes-manifest.json"); assert.equal(Object.values(routes.rewrites).flat().length, 0)'
echo 'No non-local Node connection attempts. No Next rewrites.'
