#!/bin/bash
cd "$(dirname "$0")/web" || exit 1
port=8765
while lsof -iTCP:$port -sTCP:LISTEN >/dev/null 2>&1; do port=$((port+1)); done
(sleep 1; open "http://127.0.0.1:$port/#/tour") &
python3 -m http.server "$port" --bind 127.0.0.1
