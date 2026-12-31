/** A browser stand-in: keeps cookies, sends Origin, follows nothing on its own. */
export const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:8787'

export class Visitor {
  cookies = new Map()

  async request(path, { method = 'GET', body, headers = {}, raw } = {}) {
    const res = await fetch(BASE + path, {
      method, redirect: 'manual',
      headers: {
        ...(body !== undefined && { 'content-type': 'application/json' }), origin: BASE,
        cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; '), ...headers
      },
      body: raw ?? (body === undefined ? undefined : JSON.stringify(body))
    })
    for (const line of res.headers.getSetCookie()) {
      const [pair] = line.split(';')
      const at = pair.indexOf('=')
      const value = pair.slice(at + 1)
      if (value) this.cookies.set(pair.slice(0, at), value)
      else this.cookies.delete(pair.slice(0, at))
    }
    return res
  }

  async json(path, options) {
    const res = await this.request(path, options)
    return { status: res.status, body: await res.json() }
  }

  post(path, body) { return this.json(path, { method: 'POST', body }) }
  put(path, body) { return this.json(path, { method: 'PUT', body }) }

  async signIn(email, password) {
    const { body } = await this.json('/api/auth/csrf')
    await this.request('/api/auth/callback/credentials', {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      raw: new URLSearchParams({ csrfToken: body.csrfToken, email, password, json: 'true' }).toString()
    })
    return (await this.json('/api/auth/session')).body
  }
}
