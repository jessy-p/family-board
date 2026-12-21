#!/bin/sh
# Screensaver mode: listens for power events.
#  goingToScreenSaver → draw the board over the screensaver, then refresh it
#  readyToSuspend     → ask the clock to wake us in $INTERVAL seconds
#  wakeupFromSuspend  → (timer wake) download the latest board and redraw
#  outOfScreenSaver   → (power pressed) open the tickable board
. /mnt/us/extensions/familyboard/bin/lib.sh

FIFO=/tmp/familyboard.fifo
rm -f "$FIFO"
mkfifo "$FIFO"
lipc-wait-event -m com.lab126.powerd goingToScreenSaver,outOfScreenSaver,readyToSuspend,wakeupFromSuspend > "$FIFO" &
echo $! > "$DIR/lipc.pid"
echo $$ > "$DIR/daemon.pid"
log "screensaver mode started (every ${INTERVAL}s)"

while read -r ev rest; do
	case "$ev" in
		goingToScreenSaver)
			( sleep 3; draw; fetch && draw ) &
			;;
		readyToSuspend)
			lipc-set-prop -i com.lab126.powerd rtcWakeup "$INTERVAL" 2>/dev/null || log "rtcWakeup failed"
			;;
		wakeupFromSuspend)
			lipc-set-prop -i com.lab126.powerd deferSuspend 60 2>/dev/null
			( fetch && draw ) &
			;;
		outOfScreenSaver)
			[ "$OPEN_BOARD_ON_WAKE" = "1" ] && ( sleep 1; "$DIR/bin/open.sh" ) &
			;;
	esac
done < "$FIFO"
log "screensaver mode stopped"
