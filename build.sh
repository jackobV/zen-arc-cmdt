#!/bin/sh
# Packs extension/ into dist/arc-cmdt.xpi (an .xpi is a zip with
# manifest.json at its root).
set -eu
cd "$(dirname "$0")"
mkdir -p dist
rm -f dist/arc-cmdt.xpi
(cd extension && zip -q -X ../dist/arc-cmdt.xpi manifest.json schema.json parent.js)
echo "built dist/arc-cmdt.xpi"
