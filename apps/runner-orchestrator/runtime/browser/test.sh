#!/bin/sh
# Runs the real bundler in Chrome, with code that tries to fake its results, and
# checks that a container loses its network. Needs Chrome and Docker.
set -e
cd "$(dirname "$0")"

if [ -z "$BROWSER_RUNTIME_DIR" ]; then
  BROWSER_RUNTIME_DIR=$(mktemp -d)
  export BROWSER_RUNTIME_DIR
  git clone -q --depth 1 --branch prebuilt-bundler \
    https://github.com/TutlyLabs/sandbox.git "$BROWSER_RUNTIME_DIR/source"
  mv "$BROWSER_RUNTIME_DIR/source/www" "$BROWSER_RUNTIME_DIR/sandpack"
  esbuild @codesandbox/sandpack-client --bundle --format=esm --platform=browser \
    --log-level=warning --outfile="$BROWSER_RUNTIME_DIR/sandpack-client.bundle.mjs"
fi

cd ../..
vitest run --testTimeout 90000 --maxConcurrency 3
