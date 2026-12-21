import { authorised, getBoard } from '@/lib/board';
import { html, parseTab, renderBoard } from '@/lib/html';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const key = url.searchParams.get('k') || '';
  if (!authorised(key)) return html('<h1>Not found</h1>', 404);
  try {
    const board = await getBoard(14);
    return html(
      renderBoard(board, key, {
        tab: parseTab(url.searchParams.get('p')),
        page: Number(url.searchParams.get('n')) || 0,
        error: url.searchParams.get('err') || undefined,
      }),
    );
  } catch (e) {
    return html(`<p style="font-size:24px">Couldn't load the board: ${String((e as Error).message).replace(/</g, '&lt;')}</p><p><a href="/board?k=${encodeURIComponent(key)}">Try again</a></p>`, 502);
  }
}
