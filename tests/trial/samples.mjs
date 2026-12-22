// Sorts the sample messages with the real AI and writes src/sample.js.
import { writeFileSync } from 'node:fs';
import { MODEL } from '../../src/ai.js';
const S = [
  [22, 'Good morning, is the Japanese maple by the front gate still for sale? I would like to pick it up this week. Harriet, 208-555-0126'],
  [51, 'Two of the four boxwoods from my order came with broken pots and dry roots. I am pretty disappointed. - Neil Acheson'],
  [95, 'Our front beds need a full redo before my daughter’s graduation party in June. Could somebody come out and take a look? Tomas 208-555-0171'],
  [140, 'Invoice 5518 for November bagged soil is attached. Same terms as always. Thanks, Cutler Bark and Soil'],
  [190, 'CONGRATULATIONS! Your shop qualifies for a $250,000 loan with no credit check. Reply YES now!'],
];
const rows = await Promise.all(S.map(async ([ago, text], i) => {
  const r = await (await fetch('http://127.0.0.1:4431', { method: 'POST', body: JSON.stringify({ model: MODEL, text }) })).json();
  const { dropped, ...a } = r.checked.answer; console.log(a, dropped);
  return { id: `s${i + 1}`, ago, text, ...a, secs: (r.ms / 1000).toFixed(1) };
}));
writeFileSync(new URL('../../src/sample.js', import.meta.url), `// Sample messages, sorted once by the real AI (${MODEL}, ${new Date().toISOString().slice(0, 10)}). Made by tests/trial/samples.mjs.
import { KINDS } from './shop.js';

const ROWS = ${JSON.stringify(rows, null, 2)};

export const samples = (now) => ROWS.map(({ ago, secs, ...r }) => {
  const at = now - ago * 60_000;
  const step = (id, s, title, note, plus) => ({ id, s, title, note, at: at + plus });
  return {
    ...r, at, to: KINDS[r.kind].to, status: 'sorted', by: 'AI', sample: true,
    steps: [
      step('saved', 'done', 'Message saved', 'Sample message', 0),
      step('ai', 'done', 'AI read the message', \`\${secs} seconds\`, secs * 1000),
      step('sheet', 'done', 'Row added to the spreadsheet', \`Goes to: \${KINDS[r.kind].to}\`, secs * 1000),
      ...(r.reply ? [step('draft', 'wait', 'Draft reply is waiting for a person', 'Nothing is sent until someone approves it', secs * 1000)] : []),
    ],
  };
});
`);
