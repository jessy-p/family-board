#!/bin/sh
. /mnt/us/extensions/familyboard/bin/lib.sh
for f in lipc.pid daemon.pid; do
	[ -f "$DIR/$f" ] && kill "$(cat "$DIR/$f")" 2>/dev/null
	rm -f "$DIR/$f"
done
rm -f /tmp/familyboard.fifo
log "screensaver mode stopped by user"
eips 1 1 "Family Board screensaver mode OFF" >/dev/null 2>&1
