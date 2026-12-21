// Screensaver image for the Kindle: 758x1024 8-bit greyscale PNG.
// GET /api/screen?k=<BOARD_KEY>

import { ImageResponse } from 'next/og';
import sharp from 'sharp';
import { authorised, getBoard, type Board } from '@/lib/board';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const W = 758;
const H = 1024;

export async function GET(req: Request) {
  const key = new URL(req.url).searchParams.get('k');
  if (!authorised(key)) return new Response('Not found', { status: 404 });

  let board: Board;
  try {
    board = await getBoard();
  } catch (e) {
    return png(<ErrorScreen message={(e as Error).message} />);
  }
  return png(<Screen b={board} />);
}

async function png(node: React.ReactElement) {
  const rgba = Buffer.from(await new ImageResponse(node, { width: W, height: H }).arrayBuffer());
  const grey = await sharp(rgba).flatten({ background: '#ffffff' }).grayscale().toColourspace('b-w').png().toBuffer();
  return new Response(new Uint8Array(grey), {
    headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' },
  });
}

const S = {
  section: { display: 'flex', flexDirection: 'column' as const, marginTop: 14 },
  heading: {
    fontSize: 22,
    fontWeight: 700,
    letterSpacing: 2,
    borderBottom: '3px solid #000',
    paddingBottom: 4,
    marginBottom: 8,
  },
  row: { display: 'flex', alignItems: 'center', fontSize: 26, lineHeight: 1.2, marginBottom: 5 },
  muted: { color: '#555' },
};

function Box({ done }: { done: boolean }) {
  return (
    <div
      style={{
        width: 24,
        height: 24,
        border: '3px solid #000',
        marginRight: 12,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: done ? '#000' : '#fff',
        color: '#fff',
        fontSize: 18,
        flexShrink: 0,
      }}
    >
      {done ? <div style={{ width: 10, height: 10, background: '#fff' }} /> : null}
    </div>
  );
}

function more(n: number) {
  return n > 0 ? <div style={{ ...S.row, ...S.muted, fontSize: 22 }}>+{n} more</div> : null;
}

const one = { display: 'block' as const, overflow: 'hidden', whiteSpace: 'nowrap' as const, textOverflow: 'ellipsis' as const };

function Screen({ b }: { b: Board }) {
  const MAX_EVENTS = 5;
  const MAX_REMINDERS = 4;

  const todo = [...b.checklist.filter((i) => !i.done), ...b.checklist.filter((i) => i.done)];
  const allDone = b.checklist.length > 0 && todo.every((i) => i.done);
  const twoCols = todo.length > 5;
  const maxCheck = twoCols ? 12 : 5;
  const events = b.events.slice(0, MAX_EVENTS);
  const reminders = b.reminders.slice(0, MAX_REMINDERS);
  const shopping = b.shopping.filter((i) => !i.done).map((i) => i.text);

  // Pick the biggest text that fits: estimate how many rows the content needs.
  const rows =
    (allDone || todo.length === 0 ? 1 : twoCols ? Math.ceil(Math.min(todo.length, maxCheck) / 2) : todo.length) +
    Math.max(events.length, 1) +
    Math.max(reminders.length, 1) +
    3 + // shopping (up to three lines)
    (b.notes.length ? 1.5 : 0);
  const z = rows <= 9 ? 1.3 : rows <= 12 ? 1.18 : rows <= 15 ? 1.08 : 1;
  const f = (n: number) => Math.round(n * z * 1.08); // one size up

  const shopChars = Math.round(130 / (z * 1.08));
  const shopShown: string[] = [];
  let chars = 0;
  for (const t of shopping) {
    if (shopShown.length && chars + t.length + 3 > shopChars) break;
    shopShown.push(t);
    chars += t.length + 3;
  }

  const section = { display: 'flex', flexDirection: 'column' as const, marginTop: f(14) };
  const heading = { ...S.heading, fontSize: f(20), marginBottom: f(8) };
  const row = { display: 'flex', alignItems: 'center', lineHeight: 1.2, marginBottom: f(4) };

  return (
    <div
      style={{
        width: W,
        height: H,
        display: 'flex',
        flexDirection: 'column',
        background: '#fff',
        color: '#000',
        padding: '26px 34px 20px',
        fontFamily: 'sans-serif',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', flexGrow: 1, overflow: 'hidden' }}>
        <div style={{ fontSize: f(36), fontWeight: 700 }}>{b.today}</div>

        <div style={section}>
          <div style={heading}>TODAY</div>
          {b.checklist.length === 0 && <div style={{ ...row, ...S.muted, fontSize: f(26) }}>Nothing on the list today</div>}
          {allDone && <div style={{ ...row, fontWeight: 700, fontSize: f(26) }}>All done for today!</div>}
          {!allDone && (
            <div style={{ display: 'flex', flexWrap: 'wrap' }}>
              {todo.slice(0, maxCheck).map((i) => (
                <div
                  key={i.id}
                  style={{
                    ...row,
                    fontSize: f(twoCols ? 24 : 28),
                    width: twoCols ? '50%' : '100%',
                    paddingRight: twoCols ? 10 : 0,
                    ...(i.done ? S.muted : {}),
                  }}
                >
                  <Box done={i.done} />
                  <span style={{ ...one, flex: 1, ...(i.done ? { textDecoration: 'line-through' } : {}) }}>{i.text}</span>
                </div>
              ))}
            </div>
          )}
          {!allDone && more(todo.length - maxCheck)}
        </div>

        <div style={section}>
          <div style={heading}>NEXT 7 DAYS</div>
          {events.length === 0 && <div style={{ ...row, ...S.muted, fontSize: f(26) }}>Nothing in the calendar</div>}
          {events.map((ev, n) => {
            const firstOfDay = n === 0 || events[n - 1].day !== ev.day;
            return (
              <div key={n} style={{ ...row, fontSize: f(26) }}>
                <span style={{ width: f(150), flexShrink: 0, fontWeight: 700 }}>{firstOfDay ? ev.day : ''}</span>
                <span style={{ width: f(92), flexShrink: 0, ...S.muted }}>{ev.time || 'all day'}</span>
                <span style={{ ...one, flex: 1 }}>{ev.title}</span>
              </div>
            );
          })}
          {more(b.events.length - MAX_EVENTS)}
        </div>

        <div style={section}>
          <div style={heading}>REMINDERS</div>
          {reminders.length === 0 && <div style={{ ...row, ...S.muted, fontSize: f(26) }}>None</div>}
          {reminders.map((r) => {
            const urgent = r.overdue || r.due === 'Today';
            return (
              <div key={r.id} style={{ ...row, fontSize: f(26) }}>
                <span style={{ width: f(22), flexShrink: 0, fontWeight: 700 }}>{r.overdue ? '!' : '•'}</span>
                <span style={{ ...one, flex: 1, fontWeight: r.overdue ? 700 : 400 }}>{r.text}</span>
                {r.due && (
                  <span style={{ flexShrink: 0, marginLeft: 12, fontWeight: urgent ? 700 : 400, color: urgent ? '#000' : '#555' }}>
                    {r.overdue ? `overdue · ${r.due}` : r.due}
                  </span>
                )}
              </div>
            );
          })}
          {more(b.reminders.length - MAX_REMINDERS)}
        </div>

        <div style={section}>
          <div style={heading}>SHOPPING</div>
          {shopping.length === 0 ? (
            <div style={{ ...row, ...S.muted, fontSize: f(26) }}>Nothing needed</div>
          ) : (
            <div style={{ fontSize: f(26), lineHeight: 1.35, display: 'flex', flexWrap: 'wrap' }}>
              {shopShown.join('  ·  ')}
              {shopping.length > shopShown.length ? `   +${shopping.length - shopShown.length} more` : ''}
            </div>
          )}
        </div>

        {b.notes.length > 0 && (
          <div style={{ display: 'flex', marginTop: f(16), border: '3px solid #000', padding: '8px 14px', fontSize: f(24) }}>
            <span style={{ ...one, flex: 1 }}>{b.notes[0]}</span>
          </div>
        )}
      </div>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: 20,
          color: '#555',
          borderTop: '2px solid #999',
          paddingTop: 8,
          marginTop: 8,
          flexShrink: 0,
        }}
      >
        <span>Press power to tick items</span>
        <span>Updated {b.updated}</span>
      </div>
    </div>
  );
}

function ErrorScreen({ message }: { message: string }) {
  return (
    <div
      style={{
        width: W,
        height: H,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        background: '#fff',
        color: '#000',
        padding: 60,
        textAlign: 'center',
      }}
    >
      <div style={{ fontSize: 40, fontWeight: 700, marginBottom: 20 }}>Family Board</div>
      <div style={{ fontSize: 26 }}>Couldn't load the board right now.</div>
      <div style={{ fontSize: 20, color: '#555', marginTop: 16 }}>{message}</div>
    </div>
  );
}
