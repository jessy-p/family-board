#!/bin/sh
. /mnt/us/extensions/familyboard/bin/lib.sh
if [ -f "$DIR/daemon.pid" ] && kill -0 "$(cat "$DIR/daemon.pid")" 2>/dev/null; then
	eips 1 1 "Family Board screensaver mode is already on" >/dev/null 2>&1
	exit 0
fi
nohup sh "$DIR/bin/daemon.sh" >/dev/null 2>&1 &
eips 1 1 "Family Board screensaver mode ON" >/dev/null 2>&1
