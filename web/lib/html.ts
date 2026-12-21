// Server-rendered HTML for the tickable board, built for the Kindle's
// 2013-era browser. All four tabs (and their pages) are sent at once and
// switched with a tiny script, so changing tab needs no network trip.
// Without JavaScript the tab links still work (each reloads the page).

import { groupByDay, type Board, type Item } from './board';

export type Tab = 'today' | 'week' | 'reminders' | 'shopping';
export const TABS: Tab[] = ['today', 'week', 'reminders', 'shopping'];
const PER_PAGE = 8;

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function parseTab(v: string | null | undefined): Tab {
  return TABS.includes(v as Tab) ? (v as Tab) : 'today';
}

export function renderBoard(b: Board, key: string, opts: { tab?: Tab; page?: number; error?: string } = {}): string {
  const k = esc(key);
  const startTab = opts.tab || 'today';
  const startPage = Math.max(0, opts.page || 0);

  const tick = (tab: Tab, n: number, i: Item, extra = '') => `
    <form method="post" action="/board/toggle" onsubmit="busy('Saving…')">
      <input type="hidden" name="k" value="${k}">
      <input type="hidden" name="p" value="${tab}">
      <input type="hidden" name="n" value="${n}">
      <input type="hidden" name="id" value="${esc(i.id)}">
      <button type="submit" class="item${i.done ? ' done' : ''}">
        <span class="box">${i.done ? '&#10003;' : ''}</span><span class="text">${esc(i.text)}</span>${extra}
      </button>
    </form>`;

  // A tab's content split into screen-sized pages; each page is its own panel.
  const pagedPanels = (tab: Tab, items: ((n: number) => string)[], empty: string, tail = ''): string => {
    if (!items.length) return panel(tab, 0, `<p class="muted">${empty}</p>${tail}`, tab === startTab);
    const pages = Math.ceil(items.length / PER_PAGE);
    const visible = tab === startTab ? Math.min(startPage, pages - 1) : -1;
    let out = '';
    for (let n = 0; n < pages; n++) {
      const body = items.slice(n * PER_PAGE, (n + 1) * PER_PAGE).map((f) => f(n)).join('');
      const pager =
        pages > 1
          ? `<div class="pager">${n > 0 ? nav(tab, n - 1, '&lsaquo; Prev') : '<span></span>'}<span class="muted">Page ${n + 1} of ${pages}</span>${
              n < pages - 1 ? nav(tab, n + 1, 'Next &rsaquo;') : '<span></span>'
            }</div>`
          : '';
      out += panel(tab, n, body + pager + (n === 0 ? tail : ''), n === visible);
    }
    return out;
  };
  const panel = (tab: Tab, n: number, body: string, visible: boolean) =>
    `<div class="panel" id="${tab}-${n}"${visible ? '' : ' style="display:none"'}>${body}</div>`;
  const nav = (tab: Tab, n: number, text: string) =>
    `<a class="btn" href="/board?k=${k}&amp;p=${tab}&amp;n=${n}" onclick="return show('${tab}',${n})">${text}</a>`;

  const todo = [...b.checklist.filter((i) => !i.done), ...b.checklist.filter((i) => i.done)];
  const notes = b.notes.length ? `<div class="notes">${b.notes.map((n) => `<p>${esc(n)}</p>`).join('')}</div>` : '';
  const shopping = [...b.shopping.filter((i) => !i.done), ...b.shopping.filter((i) => i.done)];

  const panels =
    pagedPanels('today', todo.map((i) => (n: number) => tick('today', n, i)), 'Nothing on the list today', notes) +
    panel(
      'week',
      0,
      b.events.length
        ? groupByDay(b.events)
            .map(
              (g) =>
                `<div class="day"><div class="dayname">${esc(g.day)}</div>${g.events
                  .map((e) => `<div class="ev"><span class="time">${e.time || 'all day'}</span>${esc(e.title)}</div>`)
                  .join('')}</div>`,
            )
            .join('')
        : '<p class="muted">Nothing in the next 2 weeks</p>',
      startTab === 'week',
    ) +
    pagedPanels(
      'reminders',
      b.reminders.map((r) => (n: number) =>
        tick(
          'reminders',
          n,
          r,
          r.due ? `<span class="due${r.overdue || r.due === 'Today' ? ' urgent' : ''}">${r.overdue ? 'overdue · ' : ''}${esc(r.due)}</span>` : '',
        ),
      ),
      'No reminders',
    ) +
    pagedPanels('shopping', shopping.map((i) => (n: number) => tick('shopping', n, i)), 'Nothing needed');

  const count = {
    today: b.checklist.filter((i) => !i.done).length,
    week: b.events.length,
    reminders: b.reminders.length,
    shopping: b.shopping.filter((i) => !i.done).length,
  };
  const label = { today: 'Today', week: '2 Weeks', reminders: 'Reminders', shopping: 'Shopping' };
  const tabs = TABS.map(
    (t) =>
      `<a class="tab${t === startTab ? ' on' : ''}" id="tab-${t}" href="/board?k=${k}&amp;p=${t}" onclick="return show('${t}',0)">${label[t]}${
        count[t] ? ` (${count[t]})` : ''
      }</a>`,
  ).join('');

  return `<!DOCTYPE html>
<html><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Family Board</title>
<style>
  body { margin: 0; padding: 10px 14px; font-family: sans-serif; background: #fff; color: #000; font-size: 24px; }
  .top { display: table; width: 100%; margin-bottom: 8px; }
  .top h1 { display: table-cell; font-size: 28px; margin: 0; vertical-align: middle; }
  .top .actions { display: table-cell; text-align: right; white-space: nowrap; }
  .btn { display: inline-block; border: 2px solid #000; padding: 8px 14px; margin-left: 6px; color: #000; text-decoration: none; font-size: 20px; }
  .tabs { display: table; width: 100%; table-layout: fixed; border-collapse: collapse; margin-bottom: 10px; }
  .tab { display: table-cell; text-align: center; border: 3px solid #000; padding: 14px 2px; color: #000;
         text-decoration: none; font-size: 20px; font-weight: bold; }
  .tab.on { background: #000; color: #fff; }
  form { margin: 0; }
  .item { display: block; width: 100%; text-align: left; background: #fff; border: 0; border-bottom: 1px solid #bbb;
          padding: 16px 0; font-size: 26px; font-family: inherit; color: #000; }
  .box { display: inline-block; width: 26px; height: 26px; border: 3px solid #000; margin-right: 14px; vertical-align: middle;
         text-align: center; line-height: 26px; font-size: 20px; }
  .done .box { background: #000; color: #fff; }
  .done .text { text-decoration: line-through; color: #666; }
  .due { float: right; color: #555; font-size: 22px; padding-top: 3px; }
  .due.urgent { color: #000; font-weight: bold; }
  .day { border-bottom: 1px solid #bbb; padding: 10px 0; }
  .dayname { font-weight: bold; font-size: 24px; margin-bottom: 4px; }
  .ev { padding: 4px 0; font-size: 24px; }
  .time { color: #555; display: inline-block; width: 100px; }
  .pager { display: table; width: 100%; margin-top: 14px; }
  .pager > * { display: table-cell; text-align: center; }
  .pager .btn { margin: 0; }
  .muted { color: #666; margin: 10px 0; }
  .notes { border: 3px solid #000; padding: 4px 12px; margin-top: 18px; }
  .error { border: 3px solid #000; padding: 8px; margin-bottom: 10px; font-weight: bold; }
  #busy { display: none; position: fixed; left: 0; right: 0; top: 40%; text-align: center; }
  #busy span { display: inline-block; background: #000; color: #fff; font-size: 30px; font-weight: bold; padding: 20px 40px; border: 4px solid #fff; }
  footer { color: #666; font-size: 16px; margin-top: 16px; }
</style>
<script>
  function show(tab, n) {
    var panels = document.getElementsByTagName('div');
    var target = document.getElementById(tab + '-' + n);
    if (!target) return true; // fall back to a normal page load
    for (var i = 0; i < panels.length; i++) {
      if (panels[i].className === 'panel') panels[i].style.display = 'none';
    }
    target.style.display = 'block';
    var names = ${JSON.stringify(TABS)};
    for (var j = 0; j < names.length; j++) {
      document.getElementById('tab-' + names[j]).className = 'tab' + (names[j] === tab ? ' on' : '');
    }
    window.scrollTo(0, 0);
    return false;
  }
  function busy(msg) {
    var el = document.getElementById('busy');
    el.firstChild.innerHTML = msg;
    el.style.display = 'block';
    return true;
  }
</script>
</head><body>
<div id="busy"><span>Loading…</span></div>
<div class="top">
  <h1>${esc(b.today)}</h1>
</div>
<div class="tabs">${tabs}</div>
${opts.error ? `<div class="error">${esc(opts.error)}</div>` : ''}
${panels}
<footer>Updated ${esc(b.updated)}</footer>
</body></html>`;
}

export function html(body: string, status = 200): Response {
  return new Response(body, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}
