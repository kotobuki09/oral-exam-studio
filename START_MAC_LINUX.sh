#!/bin/sh
cd "$(dirname "$0")" || exit 1
if command -v python3 >/dev/null 2>&1; then
 exec python3 start_server.py
elif command -v node >/dev/null 2>&1; then
 exec node server.mjs
else
 echo "Install Python 3 or Node.js; see README_VI.md"
 exit 1
fi