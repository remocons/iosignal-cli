#!/bin/sh
# Starts io-server. With arguments they are passed on unchanged (docker run <image> -l 7777 ...).
# Without arguments:
#   -l 7777 -L 55488 --web                  WebSocket + device control page, CongSocket for Arduino
#   --site /data/www                        when the folder exists (the image has the starter pages)
#   --dashboard --dashboard-access token    when IOSIGNAL_DASHBOARD_TOKEN is set (8+ characters)
# Virtual devices are not run by io-server any more (2026-11-30); IOSIGNAL_DEVICES is ignored with a note.
set -eu

if [ "$#" -gt 0 ]; then
  exec io-server "$@"
fi

set -- -l 7777 -L 55488 --web

if [ -d /data/www ]; then
  set -- "$@" --site /data/www
fi

if [ -n "${IOSIGNAL_DEVICES:-}" ]; then
  echo "IOSIGNAL_DEVICES is ignored: io-server no longer runs virtual devices" >&2
fi

if [ -n "${IOSIGNAL_DASHBOARD_TOKEN:-}" ]; then
  set -- "$@" --dashboard --dashboard-access token
fi

echo "io-server $*"
exec io-server "$@"
