import { SYSTEM, checkAnswer } from '../../src/ai.js';
import * as ai from '../../src/ai.js';
export default { async fetch(req, env) {
  const { model, text } = await req.json(); const t = Date.now();
  try { const res = await env.AI.run(model, ai.request(text)); return Response.json({ ms: Date.now() - t, usage: res.usage, raw: res.response ?? res.choices?.[0]?.message?.content, checked: checkAnswer(res.response ?? res.choices?.[0]?.message?.content, text) }); }
  catch (e) { return Response.json({ ms: Date.now() - t, error: String(e.message || e) }); }
} };
