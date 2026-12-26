#!/bin/sh
# Builds the images of all languages and runs programs in them. Needs Docker.
set -e
cd "$(dirname "$0")/../.."

for image in c python java node; do
  docker build -q --target "$image" -t "tutly-code-$image" \
    -f Dockerfile.code ../..
done

CODE_IMAGES=all vitest run src/code --testTimeout 60000
