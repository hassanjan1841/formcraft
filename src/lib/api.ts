export interface ApiResult<T> {
  ok: boolean
  status: number
  data: T & { error?: string; problems?: string[] }
}

/** One way to call our own routes from the browser. A lost connection comes back as a normal failure. */
export async function api<T = unknown>(path: string, method = 'GET', body?: unknown): Promise<ApiResult<T>> {
  try {
    const payload: RequestInit = body instanceof FormData ? { body }
      : body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
    const res = await fetch(path, { method, ...payload })
    return { ok: res.ok, status: res.status, data: await res.json() }
  } catch {
    return { ok: false, status: 0, data: { error: 'The connection dropped. Please try again.' } as ApiResult<T>['data'] }
  }
}
