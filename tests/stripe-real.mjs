// The payment part against real Stripe in test mode. Needs only Node, and a deployed copy of the app that is NOT the live one.
//   BASE_URL=https://<test copy> STRIPE_TEST_KEY=... node tests/stripe-real.mjs start
//   ... pay, decline and cancel in a browser, as it prints ...
//   BASE_URL=https://<test copy> STRIPE_TEST_KEY=... node tests/stripe-real.mjs check
//   ... send the paid event again, as it prints ...
//   BASE_URL=https://<test copy> STRIPE_TEST_KEY=... node tests/stripe-real.mjs repeat
// The key is only read from the environment. It is never printed or saved.
import { randomUUID } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { BASE, Visitor } from './client.mjs'

const KEY = process.env.STRIPE_TEST_KEY ?? ''
const STATE = join(homedir(), '.formcraft-stripe-test.json')
if (!/^(sk|rk|rkcs)_test_/.test(KEY)) throw new Error('STRIPE_TEST_KEY must be a test mode key')
if (/\/\/formcraft\.hijani29714\./.test(BASE)) throw new Error('This is the live site. Use the test copy.')

let failed = 0
const ok = (name, passed, detail = '') => {
  if (!passed) failed++
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${name}${passed || !detail ? '' : `  (${detail})`}`)
}
async function stripe(path) {
  const res = await fetch(`https://api.stripe.com/v1/${path}`, { headers: { authorization: `Bearer ${KEY}` } })
  const body = await res.json()
  if (!res.ok) throw new Error(`Stripe answered ${res.status} for ${path.split('?')[0]}: ${body.error?.code ?? body.error?.type}`)
  return body
}
const sessionIds = async () => (await stripe('checkout/sessions?limit=100')).data.map(s => s.id)
const waiting = async (visitor, token) => /Waiting for your payment/.test(await (await visitor.request(`/o/${token}`)).text())
const green = [['court', 'federal'], ['defendant', 'adult'], ['served', 'no'], ['limitations', 'far'], ['location', 'us'], ['age', 10]]
const answers = {
  case: { court_district: 'Northern District of Illinois', case_number: '1:26-cv-04821', filed_on: '2026-12-08', plaintiff_name: 'Maria Delgado', defendant_name: 'Lakeshore Partners LLC' },
  recipient: { defendant_kind: 'A company, partnership or association', recipient_name: 'Daniel Reyes', defendant_address: '208 S. LaSalle St.\nChicago, IL 60604', defendant_abroad: 'No' },
  signer: { signer_role: 'Plaintiff, representing myself', signer_name: 'Maria Delgado', signer_address: '1420 W. Greenleaf Ave., Chicago, IL 60626', signer_email: 'maria@example.com', signer_phone: '(312) 555-0148', notice_date: '2027-01-04' }
}

async function walk(formId, path) {
  const visitor = new Visitor()
  await visitor.post(`/api/intake/${formId}`, { action: 'start' })
  for (const [questionId, value] of path) await visitor.post(`/api/intake/${formId}`, { action: 'answer', questionId, value })
  return visitor
}
const locked = async (name, visitor, token) => {
  ok(`${name}: the order page stays closed`, await waiting(visitor, token))
  ok(`${name}: the interview answers 402`, (await visitor.post(`/api/order/${token}`, { stepId: 'case', values: answers.case })).status === 402)
  ok(`${name}: the download answers 402`, (await visitor.request(`/api/order/${token}/packet`)).status === 402)
}

async function start() {
  const owner = new Visitor()
  const email = `owner-${randomUUID().slice(0, 8)}@example.com`
  const password = randomUUID()
  ok('test owner signs up', (await owner.post('/api/auth/signup', { email, password })).status === 200)
  await owner.signIn(email, password)
  const connected = await owner.put('/api/payments', { secretKey: KEY })
  ok('the app accepts the Stripe key', connected.status === 200, `${connected.status} ${connected.body.error}`)
  ok('the app set up its own webhook at Stripe', connected.body.webhook === true)

  const { body: { id: formId } } = await owner.post('/api/forms', { action: 'guided', starter: 'waiver-of-service' })
  const { body: form } = await owner.json(`/api/forms/${formId}`)
  const paid = { ...form.schema.flow.products[0], id: 'paid', name: 'Waiver of service packet', price: 4900 }
  form.schema.flow.products = [paid]
  const saved = await owner.put(`/api/forms/${formId}`, { title: form.title, schema: form.schema, published: true })
  ok('a form with a $49 package is published', saved.status === 200, JSON.stringify(saved.body))
  const buy = (visitor, extra) => visitor.post(`/api/intake/${formId}/checkout`, { productId: 'paid', email: 'buyer@example.com', ...extra })

  // A red visitor gets no page and leaves no trace at Stripe.
  const before = await sessionIds()
  const red = await walk(formId, [['court', 'state']])
  const page = await red.request(`/f/${formId}/checkout`)
  ok('red: the checkout page sends them back', page.status >= 300 && page.status < 400 && page.headers.get('location')?.endsWith(`/f/${formId}`), String(page.status))
  ok('red: the order request answers 403', (await buy(red)).status === 403)
  ok('red: Stripe got no session', JSON.stringify(await sessionIds()) === JSON.stringify(before))

  // Prices sent by the browser are ignored.
  const orders = {}
  for (const [name, extra] of [
    ['pay', { price: 1, amount: 1, unit_amount: 1, currency: 'jpy', product: { ...paid, price: 1 }, line_items: [{ quantity: 1, price: 1 }] }],
    ['decline', {}], ['cancel', {}]
  ]) {
    const visitor = await walk(formId, green)
    const answer = await buy(visitor, extra)
    ok(`${name}: goes to Stripe's own page`, answer.status === 200 && new URL(answer.body.url).hostname === 'checkout.stripe.com', JSON.stringify(answer.body.error))
    const id = answer.body.url.match(/cs_test_\w+/)[0]
    const session = await stripe(`checkout/sessions/${id}`)
    const token = new URL(session.success_url).pathname.split('/').pop()
    ok(`${name}: Stripe is asked for exactly 49.00 USD`, session.amount_total === 4900 && session.currency === 'usd', `${session.amount_total} ${session.currency}`)
    await locked(`${name}, before paying`, visitor, token)
    orders[name] = { id, token, url: answer.body.url, cookies: [...visitor.cookies] }
  }
  writeFileSync(STATE, JSON.stringify({ email, password, formId, orders }), { mode: 0o600 })
  console.log(`\nNow in a browser, with made-up names, any future date and any CVC:
  1. Pay with 4242 4242 4242 4242:      ${orders.pay.url}
     Stripe then opens the order page by itself. It must show the interview, not "Waiting for your payment".
  2. Try 4000 0000 0000 0002, declined: ${orders.decline.url}
  3. Press the back arrow on the page:  ${orders.cancel.url}
Then run "check".`)
}

function resume() {
  const state = JSON.parse(readFileSync(STATE, 'utf8'))
  const visitorOf = name => Object.assign(new Visitor(), { cookies: new Map(state.orders[name].cookies) })
  return { ...state, visitorOf }
}
async function activity({ email, password, formId }) {
  const owner = new Visitor()
  await owner.signIn(email, password)
  const { body } = await owner.json(`/api/forms/${formId}/activity`)
  return { paidOrders: body.orders.filter(o => o.status === 'paid').length, paidEvents: body.totals.paid ?? 0, all: body.orders.length }
}

async function check() {
  const state = resume()
  const { orders, visitorOf } = state
  const { data: hooks } = await stripe('webhook_endpoints?limit=100')
  const hook = hooks.find(h => h.url.startsWith(BASE))
  ok('the webhook at Stripe points at the test copy', !!hook)
  for (const [name, headers] of [['unsigned', {}], ['forged', { 'stripe-signature': `t=${Math.floor(Date.now() / 1000)},v1=${'0'.repeat(64)}` }]]) {
    const session = await stripe(`checkout/sessions/${orders.cancel.id}`)
    const event = { id: 'evt_fake', object: 'event', type: 'checkout.session.completed', data: { object: { ...session, payment_status: 'paid' } } }
    const res = await fetch(hook.url, { method: 'POST', headers, body: JSON.stringify(event) })
    ok(`${name} webhook is refused`, res.status >= 400 && res.status < 500, String(res.status))
  }

  ok('Stripe says the first session is paid', (await stripe(`checkout/sessions/${orders.pay.id}`)).payment_status === 'paid')
  const now = await activity(state)
  ok('exactly one order is paid', now.paidOrders === 1 && now.paidEvents === 1, JSON.stringify(now))

  const buyer = visitorOf('pay')
  ok('paid: the interview opens', !(await waiting(buyer, orders.pay.token)))
  let last
  for (const [stepId, values] of Object.entries(answers)) last = await buyer.post(`/api/order/${orders.pay.token}`, { stepId, values })
  ok('paid: the interview is complete', last.body.complete === true)
  const packet = await buyer.request(`/api/order/${orders.pay.token}/packet`)
  ok('paid: the PDF packet downloads', packet.status === 200 && Buffer.from(await packet.arrayBuffer()).subarray(0, 5).toString() === '%PDF-')

  for (const name of ['decline', 'cancel']) {
    ok(`${name}: Stripe says unpaid`, (await stripe(`checkout/sessions/${orders[name].id}`)).payment_status === 'unpaid')
    await locked(name, visitorOf(name), orders[name].token)
  }
  const { data: events } = await stripe('events?type=checkout.session.completed&limit=20')
  const event = events.find(e => e.data.object.id === orders.pay.id)
  // Stripe counts a delivery as done only when the app answered it, and the app does so only after the signature matched.
  ok('Stripe delivered its signed webhook to the app', event?.pending_webhooks === 0, `${event?.pending_webhooks} still waiting, try again in a minute`)
  console.log(`\nSend the paid event a second time, then run "repeat":\n  stripe events resend ${event?.id} --webhook-endpoint=${hook?.id}`)
}

async function repeat() {
  const state = resume()
  const now = await activity(state)
  ok('the repeated webhook changed nothing', now.paidOrders === 1 && now.paidEvents === 1, JSON.stringify(now))
  for (const name of ['decline', 'cancel']) await locked(name, state.visitorOf(name), state.orders[name].token)
}

await { start, check, repeat }[process.argv[2]]()
console.log(failed ? `\n${failed} FAILED` : '\nAll passed')
process.exitCode = failed ? 1 : 0
