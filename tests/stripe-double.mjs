// A small local stand-in for the Stripe API, used only by the automated tests.
import { createServer } from 'node:http'

const sessions = new Map()
let webhook = null
const json = (res, status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)) }

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://local')
  let raw = ''
  for await (const chunk of req) raw += chunk
  const form = new URLSearchParams(raw)
  if (url.pathname === '/_sessions') return json(res, 200, [...sessions.values()])
  if (url.pathname.startsWith('/_pay/')) {
    const session = sessions.get(url.pathname.split('/')[2])
    Object.assign(session, { payment_status: 'paid', status: 'complete' }, Object.fromEntries([...url.searchParams].map(([k, v]) => [k, k === 'amount_total' ? Number(v) : v])))
    return json(res, 200, { session, webhook })
  }
  if (req.headers.authorization === 'Bearer sk_test_rejected000') return json(res, 401, { error: { type: 'invalid_request_error', message: 'Invalid API Key provided' } })
  if (url.pathname === '/v1/webhook_endpoints' && req.method === 'GET') return json(res, 200, { object: 'list', data: webhook ? [{ id: webhook.id, url: webhook.url }] : [], has_more: false })
  if (url.pathname === '/v1/webhook_endpoints') { webhook = { id: 'we_1', object: 'webhook_endpoint', url: form.get('url'), secret: 'whsec_local_tests' }; return json(res, 200, webhook) }
  if (url.pathname.startsWith('/v1/webhook_endpoints/')) { webhook = null; return json(res, 200, { id: 'we_1', deleted: true }) }
  if (url.pathname === '/v1/checkout/sessions' && req.method === 'POST') {
    const id = `cs_test_${sessions.size + 1}_${Date.now()}`
    const session = {
      id, object: 'checkout.session', mode: form.get('mode'), url: `http://127.0.0.1:12111/pay/${id}`, payment_status: 'unpaid', status: 'open',
      client_reference_id: form.get('client_reference_id'), customer_email: form.get('customer_email'),
      amount_total: Number(form.get('line_items[0][price_data][unit_amount]')), currency: form.get('line_items[0][price_data][currency]'),
      success_url: form.get('success_url'), cancel_url: form.get('cancel_url')
    }
    sessions.set(id, session)
    return json(res, 200, session)
  }
  const session = sessions.get(url.pathname.replace('/v1/checkout/sessions/', ''))
  return session ? json(res, 200, session) : json(res, 404, { error: { type: 'invalid_request_error', message: 'No such session' } })
}).listen(12111, '127.0.0.1')
