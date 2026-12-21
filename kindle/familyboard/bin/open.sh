#!/bin/sh
. /mnt/us/extensions/familyboard/bin/lib.sh
log "open tickable board"
wifi_up
lipc-set-prop com.lab126.appmgrd start "app://com.lab126.browser?view=$BOARD_URL" 2>>"$LOG" \
	|| log "could not start browser"
