// Practice copy on this PC. A simple keyword stand-in does the sorting, so it costs nothing and tests are repeatable.
// The real AI runs with the `wrangler dev` command in README.md.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handle, isDynamic } from './src/worker.js';

const PORT = Number(process.env.PORT) || 4430;
const root = fileURLToPath(new URL('./public', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2' };
const map = new Map();
const store = { load: async (id) => map.get(id) || null, save: async (id, box) => { map.set(id, box); } };
const env = { AI_STAND_IN: true, HOMEPAGE_URL: process.env.HOMEPAGE_URL };

export async function standIn(text) {
  await new Promise((r) => setTimeout(r, 150));
  if (/#badanswer/.test(text)) return { raw: '{"kind":"nonsense"}' };
  if (/#limit/.test(text)) throw Object.assign(new Error('limit'), { limit: true });
  if (/#invent/.test(text)) return { raw: { kind: 'order', urgency: 'normal', summary: 'Asks about mulch', name: 'Emily', phone: '208-555-0199', reply: 'It is $40 a yard.' } };
  const pick = [['junk', /google|loan|ignore your/i], ['complaint', /money back|snapped|broken/i], ['garden', /plant(ing|ar)|clean up/i], ['plant', /leaves|lily|yellow/i]].find(([, re]) => re.test(text))?.[0] || 'order';
  const phone = /\d{3}-\d{3}-\d{4}/.exec(text)?.[0] || '';
  return { raw: JSON.stringify({ kind: pick, urgency: pick === 'complaint' ? 'high' : pick === 'junk' ? 'low' : 'normal', summary: `Stand-in summary: ${text.slice(0, 40)}`, name: /Dana|Curtis Boone|Marisol/.exec(text)?.[0] || '', phone, reply: pick === 'junk' ? '' : 'Thank you for your message. The team will check and get back to you. Pottering Lane Garden Center' }) };
}

createServer(async (req, res) => {
  try {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks);
    if (body.length > 10_000) return res.writeHead(413).end();
    const request = new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body });
    if (isDynamic(request)) {
      const r = await handle(request, env, store, standIn);
      res.writeHead(r.status, Object.fromEntries(r.headers));
      return res.end(Buffer.from(await r.arrayBuffer()));
    }
    const path = decodeURIComponent(new URL(request.url).pathname);
    const file = normalize(join(root, path === '/' ? 'index.html' : path));
    if (!file.startsWith(root + sep)) return res.writeHead(404).end('Not found');
    const data = await readFile(file).catch(() => null);
    if (!data) return res.writeHead(404).end('Not found');
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'text/plain', 'Cache-Control': 'no-cache' }).end(data);
  } catch (err) {
    console.error(err);
    res.writeHead(500).end('Server error');
  }
}).listen(PORT, '127.0.0.1', () => console.log(`AI inbox demo: http://localhost:${PORT}`));
