import { secret } from '@/lib/env'

const encoder = new TextEncoder()

function toBase64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64url')
}

export function newToken(): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(32)))
}

/** Tokens are stored only as hashes, so a leaked database opens nobody's intake or order. */
export async function hashToken(token: string): Promise<string> {
  return toBase64Url(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(token))))
}

async function encryptionKey(): Promise<CryptoKey> {
  const material = await crypto.subtle.digest('SHA-256', encoder.encode(secret('ENCRYPTION_KEY')))
  return crypto.subtle.importKey('raw', material, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

export async function encrypt(text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await encryptionKey(), encoder.encode(text))
  return `${toBase64Url(iv)}.${toBase64Url(new Uint8Array(sealed))}`
}

export async function decrypt(sealed: string): Promise<string> {
  const [iv, body] = sealed.split('.').map(part => new Uint8Array(Buffer.from(part, 'base64url')))
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await encryptionKey(), body)
  return new TextDecoder().decode(plain)
}
