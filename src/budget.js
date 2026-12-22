// Keeps the whole demo inside Cloudflare's free daily AI allowance (10,000 neurons, resets 00:00 UTC).
export const DAY_CAP = 7000;
export const RESERVE = 20; // more than one message can cost; the real cost replaces it afterwards
export const IP_LIMIT = 40;

export const freshDay = (day) => ({ day, neurons: 0, calls: 0, ips: {} });
export const today = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);

export function take(book, who) {
  if (book.neurons + RESERVE > DAY_CAP) return false;
  if ((book.ips[who] || 0) >= IP_LIMIT) return false;
  book.neurons += RESERVE;
  book.calls++;
  book.ips[who] = (book.ips[who] || 0) + 1;
  return true;
}
export const settle = (book, neurons) => { book.neurons = Math.max(0, book.neurons - RESERVE + Math.min(neurons, RESERVE * 5)); };
