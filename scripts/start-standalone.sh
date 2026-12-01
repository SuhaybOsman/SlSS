#!/usr/bin/env bash
# Serve the production build produced by `next build` (output: "standalone").
# Usage: PORT=3000 scripts/start-standalone.sh   (env vars must already be set)
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf .next/standalone/.next/static .next/standalone/public
cp -r .next/static .next/standalone/.next/static
cp -r public .next/standalone/public
exec node .next/standalone/server.js
