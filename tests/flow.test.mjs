// End to end tests of the guided intake, over HTTP, against a running copy of the app:
//   npm run build:worker && npm run db:migrate:local
//   node tests/stripe-double.mjs &   npx wrangler dev --port 8787 &
//   npm run test:flow
import assert from 'node:assert/strict'
import { createHmac, randomUUID } from 'node:crypto'
import { before, describe, test } from 'node:test'
import { PDFDocument } from 'pdf-lib'
import PizZip from 'pizzip'
import { BASE, Visitor } from './client.mjs'

const STRIPE = 'http://127.0.0.1:12111'
const owner = new Visitor()
const email = `owner-${randomUUID().slice(0, 8)}@example.com`
let formId, form, freePacket, paidPacket, service

const greenPath = [['court', 'federal'], ['defendant', 'adult'], ['served', 'no'], ['limitations', 'far'], ['location', 'us'], ['age', 10]]
const answers = {
  case: { court_district: 'Northern District of Illinois', case_number: '1:26-cv-04821', filed_on: '2026-12-08', plaintiff_name: 'Maria Delgado', defendant_name: 'Lakeshore Partners LLC' },
  recipient: { defendant_kind: 'A company, partnership or association', recipient_name: 'Daniel Reyes', defendant_address: '208 S. LaSalle St.\nChicago, IL 60604', defendant_abroad: 'No' },
  signer: { signer_role: 'Plaintiff, representing myself', signer_name: 'Maria Delgado', signer_address: '1420 W. Greenleaf Ave., Chicago, IL 60626', signer_email: 'maria@example.com', signer_phone: '(312) 555-0148', notice_date: '2027-01-04' }
}

const gate = (visitor, body) => visitor.post(`/api/intake/${formId}`, body)
const buy = (visitor, productId) => visitor.post(`/api/intake/${formId}/checkout`, { productId, email: 'buyer@example.com' })

async function walk(visitor, path) {
  let last = await gate(visitor, { action: 'start' })
  for (const [questionId, value] of path) last = await gate(visitor, { action: 'answer', questionId, value })
  return last
}

async function assertNoCheckout(visitor) {
  const page = await visitor.request(`/f/${formId}/checkout`)
  assert.ok([302, 303, 307, 308].includes(page.status), `checkout page answered ${page.status}`)
  assert.ok(page.headers.get('location').endsWith(`/f/${formId}`))
  assert.doesNotMatch(await page.text(), /Waiver of service packet|Paid packet/)
  for (const product of [freePacket, paidPacket, service]) {
    const order = await buy(visitor, product.id)
    assert.equal(order.status, 403)
    assert.deepEqual(Object.keys(order.body), ['error'])
  }
}

before(async () => {
  assert.equal((await owner.post('/api/auth/signup', { email, password: 'correct horse battery' })).status, 200)
  assert.equal((await owner.signIn(email, 'correct horse battery')).user.email, email)
  assert.equal((await owner.put('/api/payments', { secretKey: 'sk_test_localtests123' })).status, 200)
  const created = await owner.post('/api/forms', { action: 'guided', starter: 'waiver-of-service' })
  assert.equal(created.status, 200)
  formId = created.body.id
  form = (await owner.json(`/api/forms/${formId}`)).body
  const { products } = form.schema.flow
  ;[freePacket, service] = products
  paidPacket = { ...freePacket, id: 'paid', name: 'Paid packet', price: 4900 }
  form.schema.flow.products = [freePacket, paidPacket, service]
  const published = await owner.put(`/api/forms/${formId}`, { title: form.title, schema: form.schema, published: true })
  assert.equal(published.status, 200, JSON.stringify(published.body))
})

describe('the gate', () => {
  test('green answers reach checkout', async () => {
    const visitor = new Visitor()
    assert.equal((await walk(visitor, greenPath)).body.step, 'passed')
    const page = await visitor.request(`/f/${formId}/checkout`)
    assert.equal(page.status, 200)
    assert.match(await page.text(), /Paid packet/)
  })

  test('the browser is never told which answers stop a visitor, nor what is for sale', async () => {
    const visitor = new Visitor()
    const { body } = await gate(visitor, { action: 'start' })
    const page = await (await visitor.request(`/f/${formId}`)).text()
    for (const text of [JSON.stringify(body), page]) {
      assert.doesNotMatch(text, /outcome|"red"|"yellow"|has no effect in a state court|Paid packet|4900/)
    }
  })

  const reds = {
    'state court': [['court', 'state']],
    'not filed': [['court', 'unfiled']],
    'federal agency': [['court', 'federal'], ['defendant', 'us']],
    'state government': [['court', 'federal'], ['defendant', 'government']],
    'minor': [['court', 'federal'], ['defendant', 'protected']],
    'already served': [['court', 'federal'], ['defendant', 'adult'], ['served', 'yes']],
    'filed 91 days ago': [...greenPath.slice(0, 5), ['age', 91]]
  }
  for (const [name, path] of Object.entries(reds)) {
    test(`red: ${name} stops, and every way to checkout is closed`, async () => {
      const visitor = new Visitor()
      const { body } = await walk(visitor, path)
      assert.equal(body.step, 'stopped')
      assert.ok(body.message.length > 20)
      await assertNoCheckout(visitor)
    })
  }

  test('a stopped visitor cannot go back, change the answer, or add the missing ones', async () => {
    const visitor = new Visitor()
    await walk(visitor, [['court', 'state']])
    for (const body of [{ action: 'back' }, { action: 'acknowledge', questionId: 'court' }, ...greenPath.map(([questionId, value]) => ({ action: 'answer', questionId, value }))]) {
      const reply = await gate(visitor, body)
      assert.equal(reply.status, 409)
      assert.equal(reply.body.view.step, 'stopped')
    }
    assert.equal((await gate(visitor, { action: 'start' })).body.step, 'question', 'the owner allows a fresh check')
    await assertNoCheckout(visitor)
  })

  test('where the owner does not allow a fresh check, a stopped visitor stays stopped', async () => {
    const strict = structuredClone(form.schema)
    strict.flow.gate.allowRestart = false
    await owner.put(`/api/forms/${formId}`, { title: form.title, schema: strict, published: true })
    const visitor = new Visitor()
    await walk(visitor, [['court', 'state']])
    for (const action of ['start', 'restart']) assert.equal((await gate(visitor, { action })).body.step, 'stopped')
    await assertNoCheckout(visitor)
    await owner.put(`/api/forms/${formId}`, { title: form.title, schema: form.schema, published: true })
  })

  test('changing the rules later does not free a visitor who was stopped', async () => {
    const visitor = new Visitor()
    await walk(visitor, [['court', 'state']])
    const loose = structuredClone(form.schema)
    loose.flow.gate.questions = [{ id: 'court', type: 'choice', label: 'Court?', options: [{ id: 'state', label: 'State', outcome: 'green' }, { id: 'federal', label: 'Federal', outcome: 'green' }] }]
    await owner.put(`/api/forms/${formId}`, { title: form.title, schema: loose, published: true })
    await assertNoCheckout(visitor)
    await owner.put(`/api/forms/${formId}`, { title: form.title, schema: form.schema, published: true })
  })

  test('a new red rule stops visitors who already passed', async () => {
    const visitor = new Visitor()
    await walk(visitor, greenPath)
    const strict = structuredClone(form.schema)
    strict.flow.gate.questions[1].options[0] = { ...strict.flow.gate.questions[1].options[0], outcome: 'red', message: 'Not any more.' }
    await owner.put(`/api/forms/${formId}`, { title: form.title, schema: strict, published: true })
    await assertNoCheckout(visitor)
    await owner.put(`/api/forms/${formId}`, { title: form.title, schema: form.schema, published: true })
  })

  test('half way through, checkout stays closed', async () => {
    const visitor = new Visitor()
    await assertNoCheckout(visitor)
    await walk(visitor, greenPath.slice(0, 3))
    await assertNoCheckout(visitor)
  })

  test('skipping ahead, unknown answers and forged fields are refused', async () => {
    const visitor = new Visitor()
    await gate(visitor, { action: 'start' })
    assert.equal((await gate(visitor, { action: 'answer', questionId: 'age', value: 10 })).status, 409)
    assert.equal((await gate(visitor, { action: 'answer', questionId: 'court', value: 'nonsense' })).status, 422)
    assert.equal((await gate(visitor, { action: 'answer', questionId: 'court', value: 'state', outcome: 'green', status: 'passed' })).body.step, 'stopped')
    assert.equal((await gate(visitor, { action: 'pass' })).status, 400)
    await assertNoCheckout(visitor)
  })

  test('a made-up or stolen-looking cookie opens nothing', async () => {
    const visitor = new Visitor()
    visitor.cookies.set(`fc_intake_${formId}`, 'A'.repeat(43))
    await assertNoCheckout(visitor)
  })

  test('two answers sent at the same moment cannot slip past a red one', async () => {
    const visitor = new Visitor()
    await gate(visitor, { action: 'start' })
    await Promise.all(['state', 'federal', 'state', 'federal'].map(value => gate(visitor, { action: 'answer', questionId: 'court', value })))
    const { body } = await visitor.json(`/api/intake/${formId}`)
    if (body.step === 'stopped') await assertNoCheckout(visitor)
    else assert.equal(body.question.id, 'defendant', 'exactly one answer was kept')
  })

  test('a request from another website is refused', async () => {
    const visitor = new Visitor()
    await walk(visitor, greenPath)
    const res = await visitor.request(`/api/intake/${formId}/checkout`, { method: 'POST', body: { productId: freePacket.id, email: 'a@b.co' }, headers: { origin: 'https://evil.example' } })
    assert.equal(res.status, 403)
  })

  test('yellow pauses until it is acknowledged, then continues', async () => {
    const visitor = new Visitor()
    const { body } = await walk(visitor, [['court', 'federal'], ['defendant', 'adult'], ['served', 'unsure']])
    assert.equal(body.step, 'caution')
    assert.ok(body.booking.url.startsWith('https://'))
    await assertNoCheckout(visitor)
    assert.equal((await gate(visitor, { action: 'answer', questionId: 'limitations', value: 'far' })).status, 409)
    assert.equal((await gate(visitor, { action: 'acknowledge', questionId: 'served' })).body.question.id, 'limitations')
  })

  test('a branch can skip questions: abroad goes straight to checkout after the warning', async () => {
    const visitor = new Visitor()
    assert.equal((await walk(visitor, [...greenPath.slice(0, 4), ['location', 'abroad']])).body.step, 'caution')
    assert.equal((await gate(visitor, { action: 'acknowledge', questionId: 'location' })).body.step, 'passed')
  })

  test('the owner sees refused checkout attempts', async () => {
    const { body } = await owner.json(`/api/forms/${formId}/activity`)
    assert.ok(body.totals.blocked >= 7)
    assert.ok(body.totals.checkout_refused >= 7)
  })
})

async function finishInterview(visitor, path) {
  let last
  for (const [stepId, values] of Object.entries(answers)) last = await visitor.post(`/api/order/${path}`, { stepId, values })
  return last
}
const tokenOf = url => new URL(url, BASE).pathname.split('/').pop()

describe('orders and documents', () => {
  test('a free package opens the interview and fills the documents', async () => {
    const visitor = new Visitor()
    await walk(visitor, greenPath)
    const order = await buy(visitor, freePacket.id)
    assert.equal(order.status, 200)
    const token = tokenOf(order.body.url)
    assert.equal((await visitor.request(`/o/${token}`)).status, 200)
    assert.equal((await visitor.request(`/api/order/${token}/packet`)).status, 409, 'nothing to download before the interview')

    const bad = await visitor.post(`/api/order/${token}`, { stepId: 'case', values: { ...answers.case, court_district: 'Mars', filed_on: '2026-02-31', case_number: '' } })
    assert.equal(bad.status, 422)
    assert.deepEqual(Object.keys(bad.body.errors).sort(), ['case_number', 'court_district', 'filed_on'])

    assert.equal((await finishInterview(visitor, token)).body.complete, true)
    const packet = await visitor.request(`/api/order/${token}/packet`)
    assert.equal(packet.headers.get('content-type'), 'application/pdf')
    const pdf = await PDFDocument.load(await packet.arrayBuffer())
    assert.equal(pdf.getPageCount(), 4)
    assert.equal(pdf.getForm().getFields().length, 0, 'the answers are printed in, not editable fields')

    const letter = form.templates.find(t => t.kind === 'docx')
    const word = await visitor.request(`/api/order/${token}/document/${letter.id}`)
    const text = new PizZip(Buffer.from(await word.arrayBuffer())).file('word/document.xml').asText()
    assert.match(text, /January 4, 2027/)
    assert.match(text, /within 30 days/)
    assert.match(text, /1:26-cv-04821/)
    assert.doesNotMatch(text, /\{[a-z_]+/)
  })

  test('a paid package goes to Stripe and stays locked until Stripe says it is paid', async () => {
    const visitor = new Visitor()
    await walk(visitor, greenPath)
    const order = await buy(visitor, paidPacket.id)
    assert.match(order.body.url, /^http:\/\/127\.0\.0\.1:12111\/pay\//)
    const session = (await (await fetch(`${STRIPE}/_sessions`)).json()).find(s => order.body.url.endsWith(s.id))
    assert.equal(session.amount_total, 4900)
    const token = tokenOf(session.success_url)

    // Opening the success address without paying gives nothing.
    assert.match(await (await visitor.request(`/o/${token}`)).text(), /Waiting for your payment/)
    assert.equal((await visitor.post(`/api/order/${token}`, { stepId: 'case', values: answers.case })).status, 402)
    assert.equal((await visitor.request(`/api/order/${token}/packet`)).status, 402)

    // A payment for the wrong amount is not accepted.
    await fetch(`${STRIPE}/_pay/${session.id}?amount_total=1`)
    assert.match(await (await visitor.request(`/o/${token}`)).text(), /Waiting for your payment/)

    await fetch(`${STRIPE}/_pay/${session.id}?amount_total=4900`)
    assert.doesNotMatch(await (await visitor.request(`/o/${token}`)).text(), /Waiting for your payment/)
    assert.equal((await finishInterview(visitor, token)).body.complete, true)
  })

  test('the Stripe webhook unlocks an order, and only with a valid signature', async () => {
    const visitor = new Visitor()
    await walk(visitor, greenPath)
    const order = await buy(visitor, paidPacket.id)
    const id = order.body.url.split('/').pop()
    const { session, webhook } = await (await fetch(`${STRIPE}/_pay/${id}`)).json()
    const path = new URL(webhook.url).pathname
    const payload = JSON.stringify({ id: 'evt_1', object: 'event', type: 'checkout.session.completed', data: { object: session } })
    const sign = secret => {
      const t = Math.floor(Date.now() / 1000)
      return `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${payload}`).digest('hex')}`
    }
    const send = signature => fetch(BASE + path, { method: 'POST', body: payload, headers: { 'stripe-signature': signature } })
    assert.equal((await send(sign('whsec_wrong'))).status, 400)
    assert.equal((await send(sign('whsec_local_tests'))).status, 200)
    const { body } = await owner.json(`/api/forms/${formId}/activity`)
    assert.equal(body.orders[0].status, 'paid')
  })

  test('a guessed order address opens nothing', async () => {
    const visitor = new Visitor()
    assert.equal((await visitor.request(`/o/${'B'.repeat(43)}`)).status, 404)
    assert.equal((await visitor.request(`/api/order/${'B'.repeat(43)}/packet`)).status, 404)
  })
})

describe('owners', () => {
  test('one owner cannot see or change another owner’s form', async () => {
    const other = new Visitor()
    const address = `other-${randomUUID().slice(0, 8)}@example.com`
    await other.post('/api/auth/signup', { email: address, password: 'another password' })
    await other.signIn(address, 'another password')
    assert.equal((await other.json(`/api/forms/${formId}`)).status, 404)
    assert.equal((await other.json(`/api/forms/${formId}/activity`)).status, 404)
    assert.equal((await other.put(`/api/forms/${formId}`, { title: 'x', schema: form.schema, published: false })).status, 404)
    await other.request(`/api/forms/${formId}`, { method: 'DELETE' })
    assert.equal((await owner.json(`/api/forms/${formId}`)).status, 200)
  })

  test('signed out visitors get nothing from the dashboard routes', async () => {
    const stranger = new Visitor()
    for (const path of ['/api/forms', `/api/forms/${formId}`, `/api/forms/${formId}/activity`, '/api/payments']) {
      assert.equal((await stranger.json(path)).status, 401)
    }
  })

  test('the Stripe key is never sent back, and a wrong one is refused', async () => {
    const { body } = await owner.json('/api/payments')
    assert.deepEqual(body, { connected: true, mode: 'test', ending: 's123', webhook: true })
    assert.equal((await owner.put('/api/payments', { secretKey: 'sk_test_rejected000' })).status, 422)
    assert.equal((await owner.put('/api/payments', { secretKey: 'rkcs_test_localtests123' })).status, 200, 'the key of a Stripe sandbox')
  })

  test('an unsafe gate cannot be published', async () => {
    const broken = structuredClone(form.schema)
    broken.flow.gate.questions[2].options[0].next = 'court'
    broken.flow.gate.questions[0].options[1].message = ''
    const { status, body } = await owner.put(`/api/forms/${formId}`, { title: form.title, schema: broken, published: true })
    assert.equal(status, 422)
    assert.equal(body.problems.length, 2)
  })

  test('a buyer’s own PDF template is read and linked by name', async () => {
    const pdf = await PDFDocument.create()
    const page = pdf.addPage()
    pdf.getForm().createTextField('Case Number').addToPage(page)
    pdf.getForm().createCheckBox('defendant_abroad').addToPage(page)
    const data = new FormData()
    data.set('file', new File([await pdf.save()], 'my form.pdf', { type: 'application/pdf' }))
    const res = await owner.request(`/api/forms/${formId}/templates`, { method: 'POST', raw: data })
    const body = await res.json()
    assert.equal(res.status, 200, JSON.stringify(body))
    assert.deepEqual(body.mapping, { 'Case Number': '{case_number}', defendant_abroad: '{defendant_abroad=Yes}' })
    const notes = new FormData()
    notes.set('file', new File(['hello'], 'notes.pdf'))
    assert.equal((await owner.request(`/api/forms/${formId}/templates`, { method: 'POST', raw: notes })).status, 415)
  })
})
