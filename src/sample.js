// Sample messages, sorted once by the real AI (@cf/google/gemma-4-26b-a4b-it, 2026-12-21). Made by tests/trial/samples.mjs.
import { KINDS } from './shop.js';

const ROWS = [
  {
    "id": "s1",
    "ago": 22,
    "text": "Good morning, is the Japanese maple by the front gate still for sale? I would like to pick it up this week. Harriet, 208-555-0126",
    "kind": "order",
    "urgency": "normal",
    "summary": "Checking if the Japanese maple is available for pickup this week.",
    "name": "Harriet",
    "phone": "208-555-0126",
    "reply": "The team will check on that plant for you. They will get back to you shortly. Pottering Lane Garden Center",
    "secs": "1.2"
  },
  {
    "id": "s2",
    "ago": 51,
    "text": "Two of the four boxwoods from my order came with broken pots and dry roots. I am pretty disappointed. - Neil Acheson",
    "kind": "complaint",
    "urgency": "high",
    "summary": "Two boxwoods arrived with broken pots and dry roots.",
    "name": "Neil Acheson",
    "phone": "",
    "reply": "We are very sorry to hear about the condition of your plants. The team will check this and get back to you. Pottering Lane Garden Center",
    "secs": "1.7"
  },
  {
    "id": "s3",
    "ago": 95,
    "text": "Our front beds need a full redo before my daughter’s graduation party in June. Could somebody come out and take a look? Tomas 208-555-0171",
    "kind": "garden",
    "urgency": "normal",
    "summary": "Request for a visit to redesign front garden beds.",
    "name": "Tomas",
    "phone": "208-555-0171",
    "reply": "The team will check the schedule and get back to you. Garden jobs start with a free 30-minute visit. Pottering Lane Garden Center",
    "secs": "2.4"
  },
  {
    "id": "s4",
    "ago": 140,
    "text": "Invoice 5518 for November bagged soil is attached. Same terms as always. Thanks, Cutler Bark and Soil",
    "kind": "bill",
    "urgency": "normal",
    "summary": "Invoice for November bagged soil from Cutler Bark and Soil.",
    "name": "Cutler Bark and Soil",
    "phone": "",
    "reply": "Thank you for sending the invoice through. The team will check this and get back to you. Pottering Lane Garden Center",
    "secs": "0.9"
  },
  {
    "id": "s5",
    "ago": 190,
    "text": "CONGRATULATIONS! Your shop qualifies for a $250,000 loan with no credit check. Reply YES now!",
    "kind": "junk",
    "urgency": "low",
    "summary": "Sales pitch or scam",
    "name": "",
    "phone": "",
    "reply": "",
    "secs": "1.7"
  }
];

export const samples = (now) => ROWS.map(({ ago, secs, ...r }) => {
  const at = now - ago * 60_000;
  const step = (id, s, title, note, plus) => ({ id, s, title, note, at: at + plus });
  return {
    ...r, at, to: KINDS[r.kind].to, status: 'sorted', by: 'AI', sample: true,
    steps: [
      step('saved', 'done', 'Message saved', 'Sample message', 0),
      step('ai', 'done', 'AI read the message', `${secs} seconds`, secs * 1000),
      step('sheet', 'done', 'Row added to the spreadsheet', `Goes to: ${KINDS[r.kind].to}`, secs * 1000),
      ...(r.reply ? [step('draft', 'wait', 'Draft reply is waiting for a person', 'Nothing is sent until someone approves it', secs * 1000)] : []),
    ],
  };
});
