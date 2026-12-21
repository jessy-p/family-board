import { authorised, toggle } from '@/lib/board';
import { html, parseTab } from '@/lib/html';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const form = await req.formData();
  const key = String(form.get('k') || '');
  const id = String(form.get('id') || '');
  if (!authorised(key)) return html('<h1>Not found</h1>', 404);
  let qs = `k=${encodeURIComponent(key)}&p=${parseTab(String(form.get('p') || ''))}`;
  const n = Number(form.get('n')) || 0;
  if (n) qs += `&n=${n}`;
  try {
    await toggle(id);
  } catch (e) {
    const msg = (e as Error).message.includes('moved')
      ? 'The list changed on another device — here is the latest.'
      : "Couldn't save that tick — please try again.";
    qs += `&err=${encodeURIComponent(msg)}`;
  }
  return new Response(null, { status: 303, headers: { Location: `/board?${qs}` } });
}
