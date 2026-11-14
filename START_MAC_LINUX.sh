#!/bin/sh
cd "$(dirname "$0")" || exit 1
if command -v node >/dev/null 2>&1; then
 exec node server.mjs
elif command -v python3 >/dev/null 2>&1; then
 exec python3 start_server.py
else
 echo "Install Node.js 18+ or Python 3; see README.md"
 exit 1
fi