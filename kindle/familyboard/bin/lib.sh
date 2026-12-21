#!/bin/sh
# Shared helpers for the Family Board KUAL extension. Everything lives in
# /mnt/us/extensions/familyboard — nothing outside this folder is changed.

DIR="/mnt/us/extensions/familyboard"
. "$DIR/config.sh"

LOG="$DIR/log.txt"
IMG="$DIR/board.png"
TMP="$DIR/board.tmp"

log() {
	echo "$(date '+%Y-%m-%d %H:%M:%S') $*" >> "$LOG"
	# keep the log small
	if [ "$(wc -l < "$LOG")" -gt 400 ]; then
		tail -n 200 "$LOG" > "$LOG.tmp" && mv "$LOG.tmp" "$LOG"
	fi
}

wifi_up() {
	st="$(lipc-get-prop com.lab126.wifid cmState 2>/dev/null)"
	[ "$st" = "CONNECTED" ] && return 0
	lipc-set-prop com.lab126.cmd wirelessEnable 1 2>/dev/null
	i=0
	while [ $i -lt 40 ]; do
		st="$(lipc-get-prop com.lab126.wifid cmState 2>/dev/null)"
		if [ "$st" = "CONNECTED" ]; then sleep 2; return 0; fi
		sleep 1
		i=$((i + 1))
	done
	log "wifi not connected (state: $st)"
	return 1
}

fetch() {
	wifi_up || return 1
	if command -v curl >/dev/null 2>&1; then
		if curl -sf --max-time 45 -o "$TMP" "$SCREEN_URL" \
			|| { log "verified https failed, retrying without cert check"; curl -skf --max-time 45 -o "$TMP" "$SCREEN_URL"; }; then
			mv "$TMP" "$IMG"
			log "fetched board"
			return 0
		fi
	else
		log "curl not found"
	fi
	rm -f "$TMP"
	log "fetch failed"
	return 1
}

draw() {
	[ -f "$IMG" ] || { log "no image to draw"; return 1; }
	eips -f -g "$IMG" >/dev/null 2>&1 || log "eips failed"
}
