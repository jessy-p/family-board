# Family Board — an old Kindle as a family dashboard

Turn an old Kindle into an always-on family board: today's checklist, the next
week's calendar, reminders and the shopping list — fed from a Google Sheet and
Google Calendar, editable from any phone.

<p align="center"><img src="docs/screensaver.png" width="380" alt="Family Board screensaver"></p>

- **Asleep:** the board is the Kindle's screensaver. E-ink holds the image with
  no power, and the Kindle wakes every 30 minutes to fetch a fresh one.
- **Awake:** pressing power opens a tickable board (Today · 2 Weeks · Reminders
  · Shopping) in the Kindle's browser. Ticks save straight to the Sheet.
- **Reading still works:** the browser's own Home icon takes you back to the normal Kindle.

Tested on a **Kindle Paperwhite 2 (firmware 5.12.2.2)**.

## How it works

```
 Phone / Sheets app ──► Google Sheet + Calendar
                               │
                        Google Apps Script  (JSON API, ticks, nightly reset)
                               │  secret key
                         Next.js on Vercel
                       ├─ /api/screen  → 758×1024 greyscale PNG (screensaver)
                       └─ /board       → plain-HTML tickable board
                               │  board key
                     Kindle KUAL extension (fetch, draw with eips, open browser)
```

| Folder | What it is |
|---|---|
| `apps-script/` | `Code.gs` — creates the Sheet tabs, reads the calendar, saves ticks, resets daily items at midnight |
| `web/` | Next.js app: the screensaver image (`next/og` + `sharp`) and a no-framework HTML board that works in a 2013 browser |
| `kindle/familyboard/` | KUAL extension: *Show board now*, *Open tickable board*, *Start/Stop screensaver mode* |

## The Sheet

`setup()` creates four tabs with a few example rows:

| Tab | Columns | Notes |
|---|---|---|
| **Checklist** | Item · Days · Done | Days: `Daily`, `Weekdays`, `Weekends`, or `Mon, Thu`. Ticks clear at midnight. |
| **Reminders** | Item · Due · Done | Stay until ticked; shown as overdue after their date. |
| **Shopping** | Item · Done | Ticked items are removed overnight. |
| **Notes** | Note | First note shows in a box; empty tab = no box. |

Calendar events come from the Google account's default calendar.

## Setup

### 1. Google Sheet + Apps Script
1. Create a Google Sheet, then **Extensions → Apps Script**. Paste `apps-script/Code.gs`.
   - Signed in to several Google accounts? Apps Script often opens the wrong one.
     Use a private window with only the right account (and allow third-party
     cookies there), or create the script at script.google.com and fill in `SHEET_URL`.
2. Run **`setup`** once and grant access. The log prints the time zone and a `SCRIPT_SECRET`.
3. **Deploy → New deployment → Web app**, *Execute as: Me*, *Who has access: Anyone*.
   Requests without the secret get `{"error":"unauthorised"}`.

### 2. Vercel
```bash
cd web
npm install
npm run dev            # with no env vars it runs on sample data: /board and /api/screen
```
Set these in your Vercel project (see `.env.example`):
`APPS_SCRIPT_URL`, `SCRIPT_SECRET`, `BOARD_KEY` (any long random string) and
`BOARD_TIME_ZONE` (same as the Apps Script project). Then `vercel deploy --prod`.

Your phone link is `https://<your-app>/board?k=<BOARD_KEY>`.

### 3. Kindle
1. **Jailbreak** the Kindle with the community method for your model and firmware
   (see the [Kindle Modding guide](https://kindlemodding.gitbook.io/kindlemodding/)).
   This project does not include jailbreak files.
2. Install **KUAL + MRPI**, and block OTA updates (e.g. *renameotabin*) before
   turning Wi-Fi on, so an update can't undo it.
3. Copy `kindle/familyboard/` to `extensions/familyboard/` on the Kindle and create
   `config.sh` from `config.sh.example`. Use the `/b/<BOARD_KEY>` form for
   `BOARD_URL` — the Kindle's app launcher drops query strings.
4. In KUAL: **Family Board → Show board now**, then **Start screensaver mode**.

Everything on the Kindle lives in that one folder; delete it to uninstall.

## Gotchas we hit

- **macOS writes hidden `._*` files** to the Kindle's FAT drive. Copy with `cp -X`
  and delete `._*` — they can confuse tools that scan folders.
- **Demo mode turns USB storage off again after every eject** — type `;uzb` and replug.
- The jailbreak's **"secret gesture"** is a two-finger tap on the *right side of the
  white message box*, then a one-finger swipe left. Watch a video; it's all timing.
- The Kindle's browser is from 2013: no frameworks, plain forms, tiny inline JS.
- Satori (`next/og`) can't draw every glyph — draw ticks and icons with boxes.

## Safety notes

- The Kindle never signs in to Google; it only holds a board key you can rotate.
- The Apps Script only reads the calendar and only touches its own Sheet.
- Screensaver mode stops after a full reboot — start it again from KUAL.

## License

MIT
