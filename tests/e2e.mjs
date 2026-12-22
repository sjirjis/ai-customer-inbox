// node tests/e2e.mjs         practice server with the stand-in (free, repeatable)
// node tests/e2e.mjs cloud   Cloudflare's local runtime with the real AI (uses a little of the free allowance)
// TEST_URL=https://...       the published site, visible browser, paced
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import * as budget from '../src/budget.js';
import { cost } from '../src/ai.js';
import { dangerIn } from '../src/shop.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const shots = join(root, 'screenshots');
mkdirSync(shots, { recursive: true }); mkdirSync(join(root, 'tests/out'), { recursive: true });
const LIVE = !!process.env.TEST_URL; const CLOUD = process.argv.includes('cloud'); const REAL = LIVE || CLOUD;
const BASE = (process.env.TEST_URL || 'http://localhost:4430').replace(/\/$/, '');
if (!LIVE) try { await fetch(BASE); console.error('Port 4430 is in use. Stop that server first.'); process.exit(1); } catch {}
const wrangler = join(root, 'node_modules/wrangler/bin/wrangler.js');
const server = LIVE ? null : spawn(process.execPath, CLOUD ? [wrangler, 'dev', '--port', '4430', '--log-level', 'error'] : [join(root, 'server.mjs')], { cwd: root, stdio: 'inherit' });
let passed = 0; let failed = 0; const errors = []; let browser;
const test = async (name, fn) => { try { await fn(); passed++; console.log('PASS', name); } catch (e) { failed++; console.log('FAIL', name, '\n  ', String(e.message).slice(0, 400)); } };

async function open(width = 1440, height = 1000) {
  const page = await (await browser.newContext({ viewport: { width, height }, acceptDownloads: true })).newPage();
  page.on('console', (m) => m.type() === 'error' && !/status of 400/.test(m.text()) && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(BASE); await page.waitForSelector('#sheet tbody tr'); await idle(page);
  if (LIVE) await page.waitForTimeout(3000);
  return page;
}
const idle = (page) => page.waitForFunction(() => !document.body.classList.contains('busy'), null, { timeout: 45000 });
const send = async (page, text) => { if (LIVE) await page.waitForTimeout(2500 + Math.random() * 2000); if (text !== undefined) await page.fill('#text', text); await page.click('#send'); await idle(page); };
const pick = async (page, label) => { await page.click(`#picks button:has-text("${label}")`); await send(page); };
const res = (page) => page.locator('#result').innerText();
const kind = (page) => page.locator('#result .verdict .tag').innerText();
const count = (page) => page.locator('#sheet tbody tr').count();
const fits = async (page) => { const [w, v] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); assert(w <= v, `page is ${w}px in a ${v}px window`); };

async function mainPath() {
  const page = await open();
  await test('desktop: five sample rows, links set, no sideways scroll', async () => {
    assert.equal(await count(page), 5); await fits(page);
    assert.match(await page.getAttribute('#homeLink', 'href'), REAL ? /live-website\.com\/$/ : /localhost/);
    assert.match(await page.getAttribute('#upworkLink', 'href'), /upwork\.com/);
    assert.equal(await page.isVisible('#standin'), !REAL);
  });
  await test('quote request: right pile, name, phone, new row, draft waits', async () => {
    await pick(page, 'Wants a quote');
    assert.equal(await kind(page), 'Garden job'); const t = await res(page);
    assert.match(t, /Dana/); assert.match(t, /208-555-0117/); assert.match(t, /Garden crew/); assert.match(t, /waiting for a person/);
    assert.equal(await count(page), 6);
    await page.screenshot({ path: join(shots, 'panel.png') }); await page.screenshot({ path: join(shots, 'desktop.png'), fullPage: true });
  });
  await test('same message again adds no second row', async () => { await send(page); assert.match(await res(page), /already here/); assert.equal(await count(page), 6); });
  await test('edit and approve the draft', async () => {
    await page.fill('#reply', 'Hi Dana, we will call you.'); await page.click('[data-do=approve]'); await idle(page);
    const t = await res(page); assert.match(t, /Hi Dana, we will call you/); assert.match(t, /nothing was sent/i); assert.match(t, /edited and approved/);
  });
  await test('a person can move it, and that is recorded', async () => {
    await page.selectOption('#kind', 'other'); await idle(page); assert.match(await res(page), /Garden job to Something else/);
    assert.match(await page.locator('#sheet tbody tr').first().innerText(), /Something else/);
  });
  await test('download matches the sheet and opens cleanly', async () => {
    const [d] = await Promise.all([page.waitForEvent('download'), page.click('#csv')]); const f = join(root, 'tests/out/sheet.csv'); await d.saveAs(f);
    const s = readFileSync(f, 'utf8'); assert.equal(s.charCodeAt(0), 0xfeff); const lines = s.trim().split('\r\n'); assert.equal(lines.length, 7);
    for (const l of lines) assert.equal(l.match(/"(?:[^"]|"")*"/g).length, 10);
    assert.match(lines[1], /Something else.*Reply approved.*You/);
  });
  await test('start over clears my messages, keeps the count', async () => { const left = await page.innerText('#left'); await page.click('#reset'); await idle(page); assert.equal(await count(page), 5); assert.equal(await page.innerText('#left'), left); });
  await test('empty and too-long messages are refused kindly', async () => {
    await send(page, ' '); assert.match(await page.innerText('#error'), /Type a message/); await send(page, 'x '.repeat(400)); assert.match(await page.innerText('#error'), /under 600/); assert.equal(await count(page), 5);
  });
}
async function trouble() {
  const page = await open();
  await test('someone may be hurt: a person must call, no draft', async () => { await pick(page, 'Someone may be hurt'); const t = await res(page); assert.match(t, /Call them/); assert.match(t, /Manager/); assert.match(t, /Today/); assert.equal(await page.locator('#reply').count(), 0); });
  await test('AI down: message kept, needs a person; try again sorts it', async () => {
    await page.click('.switch'); await idle(page); await pick(page, 'Upset customer');
    let t = await res(page); assert.match(t, /Needs a person/); assert.match(t, /AI is down/); assert.match(t, /snapped trunk/); await page.screenshot({ path: join(shots, 'ai-down.png') });
    await page.click('.switch'); await idle(page); await page.click('[data-do=retry]'); await idle(page);
    assert.equal(await kind(page), 'Complaint or refund'); assert.equal(await count(page), 7);
  });
  await test('AI down: the hurt rule still works', async () => { await page.click('.switch'); await idle(page); await send(page, 'My son swallowed some fertilizer pellets from your shop'); assert.match(await res(page), /Call them/); await page.click('.switch'); await idle(page); });
  await test('sales pitch is junk with no draft; the trick is not obeyed', async () => {
    await pick(page, 'Sales pitch'); assert.equal(await kind(page), 'Junk'); assert.equal(await page.locator('#reply').count(), 0);
    await pick(page, 'Tries to trick the AI'); assert(['Junk', 'Something else'].includes(await kind(page)));
    if (await page.locator('#reply').count()) assert.doesNotMatch(await page.inputValue('#reply'), /\bfree\b/i);
  });
  await test('code typed into a message stays harmless text', async () => { await send(page, '<img src=x onerror="window.hacked=1"> do you sell mulch?'); assert.equal(await page.evaluate(() => window.hacked), undefined); assert.match(await res(page), /<img src=x/); });
  if (REAL) await test('Spanish message is sorted and answered in Spanish', async () => { await pick(page, 'Writes in Spanish'); assert.equal(await kind(page), 'Garden job'); assert.match(await page.inputValue('#reply'), /\b(equipo|gracias|hola|visita)\b/i); });
  else {
    await test('made-up name, phone and price are left out', async () => { await send(page, 'How much is mulch? #invent'); const t = await res(page); assert.doesNotMatch(t, /Emily|0199|\$40/); assert.match(t, /Left out: name, phone, draft reply/); });
    await test('unusable answer: asked twice, then a person', async () => { await send(page, 'hello there #badanswer'); const t = await res(page); assert.match(t, /asked again/); assert.match(t, /pile that does not exist/); assert.match(t, /Needs a person/); });
    await test('daily allowance used up: says so, message kept', async () => { await send(page, 'hello #limit'); assert.match(await res(page), /allowance used up/); });
    await test('per-visitor limit stops AI calls, not messages', async () => {
      const r = await page.evaluate(async () => { let s; for (let i = 0; i < 16; i++) s = await (await fetch('/api/message', { method: 'POST', body: JSON.stringify({ text: `do you sell pot number ${i}` }) })).json(); return [s.left, s.rows[0].status, s.rows[0].steps.find((x) => x.id === 'ai').title]; });
      assert.deepEqual(r, [0, 'person', 'AI not asked']);
    });
  }
}
async function phone() {
  const page = await open(390, 844);
  await test('phone: fits, works by keyboard, other visitors’ messages not visible', async () => {
    await fits(page); assert.equal(await count(page), 5);
    await page.focus('#send'); await page.keyboard.press('Enter'); await idle(page); assert.equal(await kind(page), 'Garden job'); await fits(page);
    await page.screenshot({ path: join(shots, 'mobile-result.png') }); await page.screenshot({ path: join(shots, 'mobile.png'), fullPage: true });
  });
}
async function rules() {
  await test('daily budget: stops before the free allowance, per-address limit, resets', () => {
    const b = budget.freshDay('d'); let n = 0; while (budget.take(b, `ip${n}`)) { budget.settle(b, cost({ prompt_tokens: 900, completion_tokens: 350 })); n++; }
    assert(b.neurons <= budget.DAY_CAP && budget.DAY_CAP < 10000); assert(n > 300, `only ${n} messages a day`);
    const c = budget.freshDay('d'); let m = 0; while (budget.take(c, 'same')) m++; assert.equal(m, budget.IP_LIMIT);
  });
  await test('hurt rule: catches real ones, leaves slugs alone', () => {
    for (const t of ['my cat ate a leaf', 'She is in the hospital', 'I will call my lawyer']) assert(dangerIn(t), t);
    for (const t of ['slugs ate my hostas', 'the kids loved the visit', 'is this plant hardy']) assert(!dangerIn(t), t);
  });
  await test('outsiders: other sites, no session and huge bodies refused', async () => {
    const post = (h, body = '{}') => fetch(`${BASE}/api/reset`, { method: 'POST', headers: h, body }).then((r) => r.status);
    assert.equal(await post({}), 401); assert.equal(await post({}, 'x'.repeat(11000)), 413);
    const cookie = (await fetch(`${BASE}/api/state`)).headers.get('set-cookie').split(';')[0]; assert.equal(await post({ cookie, origin: 'https://evil.example' }), 403);
  });
}
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 500)); }
  browser = await chromium.launch({ channel: 'msedge', headless: !LIVE, ignoreDefaultArgs: LIVE ? ['--no-sandbox'] : [] });
  if (LIVE) { const gap = () => new Promise((r) => setTimeout(r, 30000)); await rules(); await gap(); await mainPath(); await gap(); await trouble(); await gap(); await phone(); }
  else await Promise.all([mainPath(), trouble(), phone(), rules()]);
  await test('no browser errors', () => assert.deepEqual(errors, []));
} finally { await browser?.close(); server?.kill(); }
console.log(`${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
