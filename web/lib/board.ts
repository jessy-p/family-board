// Talks to the Google Apps Script backend. With no APPS_SCRIPT_URL set it
// returns sample data, so the screens can be previewed locally.

export type Item = { id: string; text: string; done: boolean };
export type Reminder = Item & { due: string; overdue: boolean };
export type CalEvent = { title: string; day: string; dayKey: string; time: string; allDay: boolean };
export type Board = {
  today: string;
  updated: string;
  checklist: Item[];
  reminders: Reminder[];
  shopping: Item[];
  notes: string[];
  events: CalEvent[];
  error?: string;
};

const SCRIPT_URL = process.env.APPS_SCRIPT_URL || '';
const SCRIPT_SECRET = process.env.SCRIPT_SECRET || '';

export function authorised(key: string | null | undefined): boolean {
  const expected = process.env.BOARD_KEY;
  if (!expected) return !SCRIPT_URL; // sample mode is open; real mode needs a key
  return key === expected;
}

const TIME_ZONE = process.env.BOARD_TIME_ZONE || 'UTC'; // set to the Apps Script time zone

function dayKey(offsetDays: number): string {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

// Only show events in the next `days` days (today included).
function withinWindow(b: Board, days: number): Board {
  const last = dayKey(days - 1);
  return { ...b, events: b.events.filter((e) => e.dayKey <= last) };
}

export async function getBoard(days = 7): Promise<Board> {
  if (!SCRIPT_URL) return sample();
  const res = await fetch(`${SCRIPT_URL}?key=${encodeURIComponent(SCRIPT_SECRET)}`, { cache: 'no-store' });
  return withinWindow(await parse(res), days);
}

export async function toggle(id: string): Promise<Board> {
  if (!SCRIPT_URL) return sample();
  const res = await fetch(SCRIPT_URL, {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'text/plain' },
    body: JSON.stringify({ key: SCRIPT_SECRET, action: 'toggle', id }),
  });
  return parse(res);
}

async function parse(res: Response): Promise<Board> {
  const text = await res.text();
  let data: Board;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`Apps Script returned non-JSON (HTTP ${res.status})`);
  }
  if (data.error) throw new Error(`Apps Script: ${data.error}`);
  return data;
}

function sample(): Board {
  return {
    today: 'Monday 7 September',
    updated: '07:30',
    checklist: [
      { id: 'Checklist:2:Feed the cat', text: 'Feed the cat', done: true },
      { id: 'Checklist:3:Water the plants', text: 'Water the plants', done: false },
      { id: 'Checklist:4:Pack school bags', text: 'Pack school bags', done: false },
      { id: 'Checklist:5:Take the bins out', text: 'Take the bins out', done: false },
    ],
    reminders: [
      { id: 'Reminders:2:Return library books', text: 'Return library books', due: 'Fri 4 Sep', overdue: true, done: false },
      { id: 'Reminders:3:Book a dentist appointment', text: 'Book a dentist appointment', due: 'Today', overdue: false, done: false },
      { id: 'Reminders:4:Renew car insurance', text: 'Renew car insurance', due: 'Thu 10 Sep', overdue: false, done: false },
    ],
    shopping: [
      { id: 'Shopping:2:Milk', text: 'Milk', done: false },
      { id: 'Shopping:3:Bread', text: 'Bread', done: true },
      { id: 'Shopping:4:Eggs', text: 'Eggs', done: false },
      { id: 'Shopping:5:Bananas', text: 'Bananas', done: false },
      { id: 'Shopping:6:Light bulbs', text: 'Light bulbs', done: false },
      { id: 'Shopping:7:Dish soap', text: 'Dish soap', done: false },
    ],
    notes: ['Parents evening moved to Thursday'],
    events: [
      { title: 'Swim lesson', day: 'Today', dayKey: '2026-09-07', time: '16:00', allDay: false },
      { title: 'Football practice', day: 'Tomorrow', dayKey: '2026-09-08', time: '17:30', allDay: false },
      { title: 'School trip', day: 'Wed 9 Sep', dayKey: '2026-09-09', time: '', allDay: true },
      { title: 'Book club', day: 'Thu 10 Sep', dayKey: '2026-09-10', time: '19:00', allDay: false },
      { title: 'Birthday party', day: 'Sat 12 Sep', dayKey: '2026-09-12', time: '14:00', allDay: false },
    ],
  };
}

export function groupByDay(events: CalEvent[]): { day: string; events: CalEvent[] }[] {
  const out: { day: string; events: CalEvent[] }[] = [];
  for (const ev of events) {
    const last = out[out.length - 1];
    if (last && last.day === ev.day) last.events.push(ev);
    else out.push({ day: ev.day, events: [ev] });
  }
  return out;
}
