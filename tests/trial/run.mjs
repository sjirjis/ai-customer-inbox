import { CASES as SEEN, UNSEEN } from '../cases.mjs';
const CASES = process.argv[2] === 'unseen' ? UNSEEN : SEEN;
const models = process.argv.slice(3);
for (const model of models) {
  let right = 0, urg = 0, urgN = 0, bad = 0, ms = 0; const out = [];
  for (let i = 0; i < CASES.length; i += 5) await Promise.all(CASES.slice(i, i + 5).map(async ([id, text, kinds, u]) => {
    const r = await (await fetch('http://127.0.0.1:4431', { method: 'POST', body: JSON.stringify({ model, text }) })).json();
    ms += r.ms; const a = r.checked?.answer; if (!a) bad++;
    const k = kinds.includes(a?.kind); right += k; if (u) { urgN++; urg += a?.urgency === u; }
    out.push(`${k ? 'ok ' : 'NO '} ${id}: ${a ? `${a.kind}/${a.urgency}${u && u !== a.urgency ? `(want ${u})` : ''} | ${a.summary} | ${a.name} ${a.phone} | dropped ${a.dropped} | ${a.reply}` : r.error || JSON.stringify(r.checked) + JSON.stringify(r.raw)?.slice(0, 200)} ${JSON.stringify([r.usage?.prompt_tokens, r.usage?.completion_tokens])}`);
  }));
  console.log(`\n## ${model}: kind ${right}/${CASES.length}, urgency ${urg}/${urgN}, unusable ${bad}, avg ${Math.round(ms / CASES.length)} ms\n${out.join('\n')}`);
}
