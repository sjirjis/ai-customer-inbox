// Request in, Response out. Storage, the AI and the daily budget are passed in, so this runs on Cloudflare and on this PC.
import * as engine from './engine.js';
import { FACTS, KINDS, URGENCY } from './shop.js';

const HEADERS = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const json = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { ...HEADERS, ...headers } });
export const cookieSid = (req) => /(?:^|;\s*)isid=([0-9a-f-]{36})/.exec(req.headers.get('Cookie') || '')?.[1];
export const isDynamic = (request) => new URL(request.url).pathname.startsWith('/api/');

const view = (box, env) => ({
  rows: box.rows, aiOff: box.aiOff, left: Math.max(0, engine.VISITOR_LIMIT - box.used), limit: engine.VISITOR_LIMIT, max: engine.MAX_TEXT,
  kinds: Object.fromEntries(Object.entries(KINDS).map(([k, { label, to }]) => [k, { label, to }])), urgency: URGENCY, statuses: engine.STATUS, facts: FACTS,
  standIn: !!env.AI_STAND_IN,
  links: { home: env.HOMEPAGE_URL || 'http://localhost:4370/', upwork: env.UPWORK_URL || 'https://www.upwork.com/freelancers/~01fefd062f114e8558' },
});

export async function handle(request, env, store, sort, newSid) {
  const url = new URL(request.url);
  const path = url.pathname;
  const post = request.method === 'POST';
  let sid = cookieSid(request);
  let box = sid ? await store.load(sid) : null;
  let cookie;
  if (!box) {
    if (post || path !== '/api/state') return json({ error: 'Your demo session ended. Reload the page.' }, 401);
    sid = newSid || crypto.randomUUID();
    box = engine.newBox();
    cookie = `isid=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400${url.protocol === 'https:' ? '; Secure' : ''}`;
  }
  if (!post) {
    if (path === '/api/sheet.csv') return new Response(engine.csv(box), { headers: { ...HEADERS, 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="pottering-lane-inbox.csv"' } });
    if (path !== '/api/state') return json({ error: 'Not found' }, 404);
    if (cookie) await store.save(sid, box);
    return json(view(box, env), 200, cookie ? { 'Set-Cookie': cookie } : {});
  }
  // Changes must come from this site's own pages.
  const origin = request.headers.get('Origin');
  if (origin && new URL(origin).host !== url.host) return json({ error: 'Not allowed' }, 403);
  const body = (await request.json().catch(() => null)) || {};
  const row = box.rows.find((r) => r.id === body.id);
  if (['/api/retry', '/api/move', '/api/approve'].includes(path) && !row) return json({ error: 'Message not found. Reload the page.' }, 404);
  let result;
  if (path === '/api/message') result = await engine.receive(box, body.text, sort);
  else if (path === '/api/retry') result = await engine.retry(box, row, sort);
  else if (path === '/api/move') result = engine.move(row, body.kind);
  else if (path === '/api/approve') result = engine.approve(row, body.reply);
  else if (path === '/api/ai') { box.aiOff = !!body.off; result = { kind: 'ai' }; }
  else if (path === '/api/reset') { const { used } = box; box = { ...engine.newBox(), used }; result = { kind: 'reset' }; }
  else return json({ error: 'Not found' }, 404);
  if (result.error) return json(result, 400);
  await store.save(sid, box);
  return json({ ...view(box, env), result });
}
