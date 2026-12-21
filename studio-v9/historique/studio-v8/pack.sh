#!/bin/bash
set -eu
rm -f public/studio-v8.zip
zip -qr public/studio-v8.zip index.html package*.json src tests public server*.mjs *.md *.ts pack.sh -x 'public/audio/*' '*.zip'
