/**
 * Family Board — Google Apps Script backend.
 *
 * Lives in the family Google account, bound to the "Family Board" Sheet.
 * - doGet  → JSON for the board (checklist, reminders, shopping, notes, calendar)
 * - doPost → tick / untick an item
 * - resetDaily (nightly trigger) → clears checklist ticks, removes bought shopping
 *
 * One-time setup: paste this file into Extensions → Apps Script, run `setup`,
 * then Deploy → New deployment → Web app (Execute as: Me, Access: Anyone).
 */

// If this script was created at script.google.com (not from the Sheet's
// Extensions menu), paste the Family Board Sheet's address here:
const SHEET_URL = '';

const TABS = {
  Checklist: ['Item', 'Days', 'Done'],
  Reminders: ['Item', 'Due', 'Done'],
  Shopping: ['Item', 'Done'],
  Notes: ['Note'],
};
const TICKABLE = ['Checklist', 'Reminders', 'Shopping'];
const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const CALENDAR_DAYS_AHEAD = 60;
const MAX_EVENTS = 100;

function ss_() {
  if (SHEET_URL) return SpreadsheetApp.openByUrl(SHEET_URL);
  const active = SpreadsheetApp.getActive();
  if (!active) throw new Error('Paste the Sheet address into SHEET_URL at the top of the script.');
  return active;
}

/* ---------- setup ---------- */

function setup() {
  const ss = ss_();
  const samples = {
    Checklist: [['Feed the cat', 'Daily', false], ['Bins out', 'Tue', false], ['Swim kit', 'Mon, Thu', false]],
    Reminders: [['Dentist forms', addDays_(new Date(), 3), false]],
    Shopping: [['Milk', false], ['Bread', false]],
    Notes: [['Welcome to the Family Board!']],
  };

  Object.keys(TABS).forEach(function (name) {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    const headers = TABS[name];
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
    if (sh.getLastRow() < 2) {
      sh.getRange(2, 1, samples[name].length, headers.length).setValues(samples[name]);
    }
    const doneCol = headers.indexOf('Done') + 1;
    if (doneCol > 0) sh.getRange(2, doneCol, 499, 1).insertCheckboxes();
    const dueCol = headers.indexOf('Due') + 1;
    if (dueCol > 0) {
      sh.getRange(2, dueCol, 499, 1)
        .setNumberFormat('ddd d mmm')
        .setDataValidation(SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).build());
    }
    if (name === 'Checklist') {
      sh.getRange(1, 2).setNote('Daily, Weekdays, Weekends, or days like: Mon, Thu');
    }
  });

  const def = ss.getSheetByName('Sheet1');
  if (def && ss.getSheets().length > 1 && def.getLastRow() === 0) ss.deleteSheet(def);

  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('SECRET')) props.setProperty('SECRET', Utilities.getUuid().replace(/-/g, ''));

  ScriptApp.getProjectTriggers()
    .filter(function (t) { return t.getHandlerFunction() === 'resetDaily'; })
    .forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('resetDaily').timeBased().atHour(0).nearMinute(5).everyDays(1).create();

  Logger.log('Setup done. Time zone: ' + Session.getScriptTimeZone());
  Logger.log('SCRIPT_SECRET for Vercel: ' + props.getProperty('SECRET'));
}

/* ---------- nightly reset ---------- */

function resetDaily() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = ss_();
    const check = ss.getSheetByName('Checklist');
    const n = check.getLastRow() - 1;
    if (n > 0) check.getRange(2, 3, n, 1).setValue(false);
    deleteDoneRows_(ss.getSheetByName('Shopping'), 2);
    deleteDoneRows_(ss.getSheetByName('Reminders'), 3);
  } finally {
    lock.releaseLock();
  }
}

function deleteDoneRows_(sh, doneCol) {
  const last = sh.getLastRow();
  if (last < 2) return;
  const vals = sh.getRange(2, doneCol, last - 1, 1).getValues();
  for (let i = vals.length - 1; i >= 0; i--) {
    if (vals[i][0] === true) sh.deleteRow(i + 2);
  }
}

/* ---------- web endpoints ---------- */

function doGet(e) {
  if (!authorised_(e.parameter.key)) return json_({ error: 'unauthorised' });
  return json_(getBoard_());
}

function doPost(e) {
  let body = {};
  try { body = JSON.parse(e.postData.contents); } catch (err) { return json_({ error: 'bad request' }); }
  if (!authorised_(body.key)) return json_({ error: 'unauthorised' });
  if (body.action === 'toggle') {
    const res = toggle_(body.id);
    if (res) return json_({ error: res });
  }
  return json_(getBoard_());
}

function authorised_(key) {
  const secret = PropertiesService.getScriptProperties().getProperty('SECRET');
  return !!secret && key === secret;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- ticking ---------- */

// id = "<Tab>:<row>:<item text>" — the text guards against rows having moved.
function toggle_(id) {
  const m = /^(\w+):(\d+):(.*)$/.exec(String(id || ''));
  if (!m || TICKABLE.indexOf(m[1]) < 0) return 'bad id';
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = ss_().getSheetByName(m[1]);
    const row = Number(m[2]);
    if (row < 2 || row > sh.getLastRow()) return 'item moved';
    if (String(sh.getRange(row, 1).getValue()).trim() !== m[3]) return 'item moved';
    const doneCol = TABS[m[1]].indexOf('Done') + 1;
    const cell = sh.getRange(row, doneCol);
    cell.setValue(cell.getValue() !== true);
    return null;
  } finally {
    lock.releaseLock();
  }
}

/* ---------- reading ---------- */

function getBoard_() {
  const tz = Session.getScriptTimeZone();
  const now = new Date();
  const todayKey = fmt_(now, tz, 'yyyy-MM-dd');
  const tomorrowKey = fmt_(addDays_(now, 1), tz, 'yyyy-MM-dd');
  const ss = ss_();

  const rows = function (name) {
    const sh = ss.getSheetByName(name);
    const last = sh ? sh.getLastRow() : 0;
    if (last < 2) return [];
    return sh.getRange(2, 1, last - 1, TABS[name].length).getValues().map(function (r, i) {
      return { row: i + 2, cells: r, text: String(r[0]).trim() };
    }).filter(function (r) { return r.text; });
  };
  const idOf = function (tab, r) { return tab + ':' + r.row + ':' + r.text; };

  const weekday = DAY_KEYS[Number(fmt_(now, tz, 'u')) % 7];
  const checklist = rows('Checklist')
    .filter(function (r) { return dayMatches_(r.cells[1], weekday); })
    .map(function (r) { return { id: idOf('Checklist', r), text: r.text, done: r.cells[2] === true }; });

  const reminders = rows('Reminders')
    .filter(function (r) { return r.cells[2] !== true; })
    .map(function (r) {
      const due = r.cells[1] instanceof Date ? r.cells[1] : null;
      const dueKey = due ? fmt_(due, tz, 'yyyy-MM-dd') : '';
      return {
        id: idOf('Reminders', r),
        text: r.text,
        dueKey: dueKey,
        due: !due ? '' : dueKey === todayKey ? 'Today' : dueKey === tomorrowKey ? 'Tomorrow' : fmt_(due, tz, 'EEE d MMM'),
        overdue: !!dueKey && dueKey < todayKey,
        done: false,
      };
    })
    .sort(function (a, b) { return (a.dueKey || '9999') < (b.dueKey || '9999') ? -1 : 1; });

  const shopping = rows('Shopping')
    .map(function (r) { return { id: idOf('Shopping', r), text: r.text, done: r.cells[1] === true }; });

  const notes = rows('Notes').map(function (r) { return r.text; });

  const events = CalendarApp.getDefaultCalendar()
    .getEvents(now, addDays_(now, CALENDAR_DAYS_AHEAD))
    .slice(0, MAX_EVENTS)
    .map(function (ev) {
      const allDay = ev.isAllDayEvent();
      const start = allDay ? ev.getAllDayStartDate() : ev.getStartTime();
      let key = fmt_(start, tz, 'yyyy-MM-dd');
      if (key < todayKey) key = todayKey; // multi-day event that started earlier
      return {
        title: ev.getTitle() || '(no title)',
        dayKey: key,
        day: key === todayKey ? 'Today' : key === tomorrowKey ? 'Tomorrow' : fmt_(parseKey_(key), tz, 'EEE d MMM'),
        time: allDay ? '' : fmt_(start, tz, 'HH:mm'),
        allDay: allDay,
      };
    })
    .sort(function (a, b) {
      if (a.dayKey !== b.dayKey) return a.dayKey < b.dayKey ? -1 : 1;
      if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
      return a.time < b.time ? -1 : 1;
    });

  return {
    today: fmt_(now, tz, 'EEEE d MMMM'),
    updated: fmt_(now, tz, 'HH:mm'),
    checklist: checklist,
    reminders: reminders,
    shopping: shopping,
    notes: notes,
    events: events,
  };
}

function dayMatches_(days, weekday) {
  const s = String(days || '').toLowerCase().trim();
  if (!s || s === 'daily' || s === 'every day' || s === 'everyday') return true;
  if (s === 'weekdays') return ['mon', 'tue', 'wed', 'thu', 'fri'].indexOf(weekday) >= 0;
  if (s === 'weekends') return weekday === 'sat' || weekday === 'sun';
  return s.split(/[\s,\/&+]+/).some(function (d) { return d.slice(0, 3) === weekday; });
}

/* ---------- helpers ---------- */

function fmt_(d, tz, pattern) { return Utilities.formatDate(d, tz, pattern); }
function addDays_(d, n) { return new Date(d.getTime() + n * 86400000); }
function parseKey_(key) { const p = key.split('-'); return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]), 12); }
