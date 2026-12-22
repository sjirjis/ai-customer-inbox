# AI customer inbox

AI sorts customer messages, fills in a spreadsheet row and drafts a reply that a person approves.

**[Try the live demo](https://ai-inbox-demo.steven-cc4.workers.dev)** (a two-minute narrated video is at the top of the page)

[![The demo's main screen](screenshots/desktop.png)](https://ai-inbox-demo.steven-cc4.workers.dev)

## The problem

A busy shop gets quotes, complaints and sales pitches in one pile, and someone has to read every message to work out who it is for.

## What it does

- Reads each message and picks who should deal with it, and how soon
- Pulls out the name, phone number and a one-line summary
- Drafts a reply using only facts the shop has approved. A person approves every reply
- Sends anything about someone being hurt straight to a person, with no draft
- If the AI fails or runs out of allowance, the message is still saved and marked for a person

## What is real and what is simulated

The business is made up. Each visitor gets a private copy of the data, erased after about a day.

| Part | State |
|---|---|
| Sorting, summary and draft reply | Real AI (Google Gemma 4, run by Cloudflare Workers AI) |
| Checks, repeat detection, corrections, CSV download | Real |
| Mailbox and sending | Simulated. Messages are typed on the page |
| Google Sheets | Not connected. The sheet is on the page, with a download |

## How it is built

- `src/ai.js`: the instructions, and the checks on every answer the AI gives
- `src/shop.js`: the categories, the facts a reply may use, and the safety rule
- `src/budget.js`: daily and per-visitor limits, so the AI stays inside the free allowance
- `src/cloud.js`: one Cloudflare Durable Object per visitor
- `tests/trial`: the small, made-up message sets used to choose and check the AI model

`npm start` uses a simple stand-in instead of the AI, and the page says so. `npm run dev:ai` uses the real AI on your own Cloudflare account.

The safety rule matches words. It is a demo, not a safety system.

## Run it

Needs [Node.js](https://nodejs.org) 22 or newer.

```
npm install
npm start
```

Then open http://localhost:4430.

## Test it

The browser tests use Microsoft Edge. Stop the running copy first.

```
npm test
```

## More

[See my other demos](https://stevenjirjisportfolio-d30rdy6d3p.live-website.com/) or [find me on Upwork](https://www.upwork.com/freelancers/~01fefd062f114e8558).
