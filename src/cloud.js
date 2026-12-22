// Entry point on Cloudflare. Each visitor gets a private Durable Object that erases itself after a day.
// One shared Durable Object counts the day's AI use for everyone.
import { tourVideo } from './tour-video.js';
import { DurableObject } from 'cloudflare:workers';
import { cookieSid, handle, isDynamic } from './worker.js';
import { askAI, cost } from './ai.js';
import { freshDay, settle, take, today } from './budget.js';

const DAY = 86_400_000;

export class Budget extends DurableObject {
  async book() {
    const saved = await this.ctx.storage.get('book');
    return saved?.day === today() ? saved : freshDay(today());
  }
  async take(who) {
    const book = await this.book();
    const ok = take(book, who);
    if (ok) await this.ctx.storage.put('book', book);
    return ok;
  }
  async settle(neurons) {
    const book = await this.book();
    settle(book, neurons);
    await this.ctx.storage.put('book', book);
  }
}

export class VisitorBox extends DurableObject {
  queue = Promise.resolve();

  fetch(request) {
    const run = this.queue.then(() => this.answer(request));
    this.queue = run.catch(() => {});
    return run;
  }

  async answer(request) {
    const { storage } = this.ctx;
    const store = {
      load: async () => (await storage.get('box')) || null,
      save: async (id, box) => {
        if ((await storage.getAlarm()) === null) await storage.setAlarm(Date.now() + DAY);
        await storage.put('box', box);
      },
    };
    const budget = this.env.BUDGET.get(this.env.BUDGET.idFromName('all'));
    const sort = async (text) => {
      if (!(await budget.take(request.headers.get('X-Who') || 'unknown'))) throw Object.assign(new Error('allowance used'), { limit: true });
      // If the AI fails, the reserved amount stays counted: better to stop early than go over.
      const answer = await askAI(this.env.AI, text).catch((err) => { console.error('AI call failed:', err?.message); throw err; });
      await budget.settle(cost(answer.usage));
      return answer;
    };
    return handle(request, this.env, store, sort, request.headers.get('X-New-Visitor'));
  }

  async alarm() {
    await this.ctx.storage.deleteAll();
  }
}

// The visitor's address is only kept as a one-day fingerprint, to count messages.
async function fingerprint(request) {
  const data = new TextEncoder().encode(`${today()}|${request.headers.get('CF-Connecting-IP') || 'local'}`);
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname === '/tour.mp4') return tourVideo(request, env.ASSETS);
    if (!isDynamic(request)) return env.ASSETS.fetch(request);
    let body;
    if (!['GET', 'HEAD'].includes(request.method)) {
      if (Number(request.headers.get('Content-Length')) > 10_000) return new Response(null, { status: 413 });
      body = await request.arrayBuffer();
      if (body.byteLength > 10_000) return new Response(null, { status: 413 });
    }
    const sid = cookieSid(request) || crypto.randomUUID();
    const headers = new Headers(request.headers);
    headers.set('X-New-Visitor', sid);
    headers.set('X-Who', await fingerprint(request));
    try {
      return await env.VISITORS.get(env.VISITORS.idFromName(sid)).fetch(new Request(request.url, { method: request.method, headers, body }));
    } catch (err) {
      console.error(err);
      return Response.json({ error: 'Something went wrong in the demo. Try again.' }, { status: 500 });
    }
  },
};
