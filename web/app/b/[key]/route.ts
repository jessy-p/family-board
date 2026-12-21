// Kindle-friendly board link: the key is in the path, because the Kindle's
// app launcher drops query strings when it opens the browser.
import { authorised } from '@/lib/board';
import { html } from '@/lib/html';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: { key: string } }) {
  if (!authorised(params.key)) return html('<h1>Not found</h1>', 404);
  return new Response(null, { status: 303, headers: { Location: `/board?k=${encodeURIComponent(params.key)}` } });
}
