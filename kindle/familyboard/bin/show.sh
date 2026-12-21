#!/bin/sh
. /mnt/us/extensions/familyboard/bin/lib.sh
log "show now"
eips 1 1 "Loading Family Board..." >/dev/null 2>&1
fetch
draw
