#!/bin/sh
set -eu
rm -f public/studio-v7.zip
zip -qr public/studio-v7.zip index.html src public tests package*.json server*.mjs tsconfig.json vite.config.ts *.md *-results.json pack.sh -x 'public/*.zip'
