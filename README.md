# FormCraft

Forms and guided intakes. A guided intake checks whether a visitor qualifies, takes the payment, asks for the details, and fills in PDF and Word documents.

## What a guided intake does

1. **Gate.** One question at a time, with branching. A green answer continues. A yellow answer pauses with a warning and needs a ticked acknowledgment, or a booking link. A red answer stops the visitor.
2. **Checkout.** Document packages and services, paid through Stripe Checkout into the form owner's own Stripe account. A price of 0 skips Stripe.
3. **Interview.** A step by step form with conditional questions. Each answer has a key, such as `case_number`.
4. **Documents.** Answers fill the fields of a PDF or the placeholders of a Word file. The buyer downloads one packet with the filing instructions and every form.

Owners set all of this in the dashboard, and see every start, stop, order and refused checkout attempt.

The "Waiver of service" starter turns Rule 4(d) of the Federal Rules of Civil Procedure into an intake, with the notice and waiver forms appended to that rule.

## Why a red answer cannot be bypassed

- The server is the only judge. `evaluateGate` in `src/lib/flow/gate.ts` walks the recorded answers from the first question on every request. There is no "passed" flag to forge.
- The checkout page and the order route both ask it before they read a single package. A stopped visitor gets a redirect or a 403.
- The browser receives the current question and its choices. It never receives rules, outcomes, later questions or packages.
- A stopped intake is locked. It cannot go back, change an answer or continue, even if the owner edits the rules later.
- An order unlocks only when Stripe reports it paid, for the right order, amount and currency.

`tests/flow.test.mjs` tries each of these over HTTP.

## Stack

Next.js 16, React 19, TypeScript, Tailwind CSS, Drizzle ORM, NextAuth, Stripe, pdf-lib and docxtemplater. It runs on Cloudflare Workers with a D1 database, through OpenNext. Password hashing and document building run in a Durable Object (`worker.ts`), which has its own processor time.

## Run it

```bash
npm install
cp .env.example .dev.vars        # then fill in both values
npm run db:migrate:local
npm run preview                  # http://localhost:8787
```

## Test it

Add `STRIPE_API_BASE=http://127.0.0.1:12111` to `.dev.vars` and keep these two running:

```bash
node tests/stripe-double.mjs
npm run preview
```

Then run `npm run test:flow`. Stripe is replaced by a local stand-in in these tests.
`tests/stripe-real.mjs` checks the payment part against real Stripe in test mode, on a deployed copy that is not the live one.

## Where things are

| Path | What it holds |
| --- | --- |
| `src/lib/flow` | The gate, interview, orders and documents |
| `src/components/flow` | What a visitor sees |
| `src/components/guided` | The owner's builder |
| `src/starters` | Ready-made intakes |
| `src/db/schema.ts` | The database |
| `scripts/build-templates.mjs` | Draws the starter's PDF and Word templates |
