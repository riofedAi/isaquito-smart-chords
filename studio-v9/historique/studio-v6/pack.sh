#!/bin/sh
set -eu
rm -f public/studio-v6.zip
zip -qr public/studio-v6.zip public src tests reports index.html package.json package-lock.json tsconfig.json vite.config.ts server.mjs server-worker.mjs PASSATION-V6.md pack.sh -x public/studio-v6.zip
