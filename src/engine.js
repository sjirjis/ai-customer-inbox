// One visitor's inbox. No network here except the `sort` function passed in, so it is easy to test.
import { dangerIn, KINDS, URGENCY } from './shop.js';
import { checkAnswer } from './ai.js';
import { samples } from './sample.js';

export const MAX_TEXT = 600;
export const VISITOR_LIMIT = 15;
const MAX_ROWS = 40;

export function newBox(now = Date.now()) {
  return { createdAt: now, seq: 0, used: 0, aiOff: false, rows: samples(now) };
}
const norm = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function finish(row, step) {
  row.to = row.status === 'person' && !row.kind ? 'Shop desk' : KINDS[row.kind].to;
  step('sheet', 'done', 'Row added to the spreadsheet', `Goes to: ${row.to}`);
  if (row.reply) step('draft', 'wait', 'Draft reply is waiting for a person', 'Nothing is sent until someone approves it');
}

// `sort(text)` asks the AI and returns { raw, usage }. It throws { limit: true } when the free allowance is used up.
export async function receive(box, rawText, sort, now = () => Date.now()) {
  const text = String(rawText ?? '').replace(/\r/g, '').trim();
  if (text.length < 3) return { error: 'Type a message first.' };
  if (text.length > MAX_TEXT) return { error: `Keep it under ${MAX_TEXT} characters.` };
  const same = box.rows.find((r) => norm(r.text) === norm(text) && norm(text));
  if (same) return { kind: 'repeat', id: same.id };
  const row = { id: `m${++box.seq}`, at: now(), text, status: 'new', steps: [] };
  box.rows.unshift(row);
  if (box.rows.length > MAX_ROWS) box.rows.pop();
  const step = (id, s, title, note = '') => row.steps.push({ id, s, title, note, at: now() });
  step('saved', 'done', 'Message saved', 'Saved first, so it can’t be lost if the AI fails');
  step('repeat', 'done', 'Checked for repeats', 'Not seen before');
  await sortRow(box, row, sort, step, now);
  return { kind: 'sorted', id: row.id };
}

export async function retry(box, row, sort, now = () => Date.now()) {
  if (row.sample || row.kind || row.status !== 'person') return { error: 'This message is already sorted.' };
  row.steps = row.steps.filter((x) => ['saved', 'repeat'].includes(x.id));
  await sortRow(box, row, sort, (id, s, title, note = '') => row.steps.push({ id, s, title, note, at: now() }), now);
  return { kind: 'sorted', id: row.id };
}

async function sortRow(box, row, sort, step, now) {
  let checked = { ok: false, why: '' };
  const danger = dangerIn(row.text);
  if (box.used >= VISITOR_LIMIT) {
    step('ai', 'fail', 'AI not asked', `This demo sorts ${VISITOR_LIMIT} messages per visitor`);
  } else {
    // A bad answer gets one more try; a failed connection does not.
    for (let turn = 1; turn <= 2 && !checked.ok; turn++) {
      const from = now();
      try {
        if (box.aiOff) throw new Error('switched off');
        box.used++;
        const { raw } = await sort(row.text);
        const took = `${((now() - from) / 1000).toFixed(1)} seconds`;
        step('ai', 'done', turn === 1 ? 'AI read the message' : 'AI asked again', took);
        checked = checkAnswer(raw, row.text);
        const dropped = checked.answer?.dropped;
        step('check', checked.ok ? 'done' : 'fail', checked.ok ? 'Answer checked' : 'Answer refused',
          !checked.ok ? checked.why : dropped.length ? `Left out: ${dropped.join(', ')} (couldn’t be confirmed)` : 'A pile we have, and no made-up name, phone number or price');
      } catch (err) {
        if (err?.limit) box.used--;
        step('ai', 'fail', box.aiOff ? 'AI is down' : err?.limit ? 'AI allowance used up' : 'AI didn’t answer', err?.limit ? 'This demo uses a free daily allowance. It resets overnight' : 'The message is safe and waiting');
        break;
      }
    }
  }
  if (checked.ok) {
    const { dropped, ...a } = checked.answer;
    Object.assign(row, a, { status: 'sorted', by: 'AI' });
  } else {
    Object.assign(row, { status: 'person', by: 'Not sorted', kind: '', urgency: 'normal', summary: '', name: '', phone: '', reply: '' });
  }
  if (danger) {
    Object.assign(row, { status: 'person', by: 'House rule', kind: 'complaint', urgency: 'high', reply: '', rule: danger });
    row.summary ||= 'Read this one now';
    step('rule', 'warn', 'House rule: a person must call', `Possible reason: ${danger}. The AI can’t overrule this`);
  }
  finish(row, step);
}

export function move(row, kind, now = Date.now()) {
  if (!Object.hasOwn(KINDS, kind)) return { error: 'Pick one of the piles.' };
  if (row.kind === kind) return { kind: 'moved', id: row.id };
  const from = row.kind ? KINDS[row.kind].label : 'Not sorted';
  Object.assign(row, { kind, to: KINDS[kind].to, by: 'You', status: row.status === 'replied' ? 'replied' : 'sorted' });
  if (kind === 'junk') row.reply = '';
  row.steps.push({ id: 'moved', s: 'done', title: 'Moved by a person', note: `${from} to ${KINDS[kind].label}`, at: now });
  return { kind: 'moved', id: row.id };
}

export function approve(row, reply, now = Date.now()) {
  const text = String(reply ?? '').trim().slice(0, 800);
  if (!row.reply || row.status === 'replied') return { error: 'There is no draft waiting on this message.' };
  if (!text) return { error: 'The reply is empty.' };
  const edited = text !== row.reply;
  Object.assign(row, { reply: text, status: 'replied' });
  row.steps = row.steps.filter((x) => x.id !== 'draft');
  row.steps.push({ id: 'sent', s: 'done', title: edited ? 'Reply edited and approved' : 'Reply approved', note: 'Simulated: nothing was sent', at: now });
  return { kind: 'approved', id: row.id };
}

export const STATUS = { sorted: 'Sorted', person: 'Needs a person', replied: 'Reply approved' };

// Cells that start like a formula are quoted, so opening the file can't run anything.
const cell = (v) => { let s = String(v ?? '').replace(/\n+/g, ' '); if (/^[=+\-@\t]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
export function csv(box) {
  const head = ['Received (UTC)', 'From', 'Phone', 'Kind', 'Goes to', 'When', 'Summary', 'Status', 'Sorted by', 'Message'];
  const lines = box.rows.map((r) => [new Date(r.at).toISOString().slice(0, 16).replace('T', ' '), r.name, r.phone, r.kind ? KINDS[r.kind].label : '', r.to, URGENCY[r.urgency], r.summary, STATUS[r.status], r.by, r.text]);
  return '\ufeff' + [head, ...lines].map((l) => l.map(cell).join(',')).join('\r\n') + '\r\n';
}
