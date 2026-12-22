#!/usr/bin/env bash
set -eu
node rapport.mjs
npm run build
zip -q -r /tmp/isaquito-rc-$$.zip README-V9.md *.mjs *.py *.sh index.html package*.json tsconfig.json vite.config.ts src public historique dist -x '*/.git/*' '*/node_modules/*' '*/ASTRA-V9.zip'
mv /tmp/isaquito-rc-$$.zip public/ASTRA-V9.zip
unzip -tq public/ASTRA-V9.zip
