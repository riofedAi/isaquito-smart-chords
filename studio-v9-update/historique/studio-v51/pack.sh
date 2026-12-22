#!/bin/sh
set -eu
rm -f public/studio-v51.zip
zip -q -r public/studio-v51.zip public src tests reports index.html package.json package-lock.json tsconfig.json vite.config.ts server.mjs server-worker.mjs PASSATION-V51.md pack.sh .gitignore -x public/studio-v51.zip
