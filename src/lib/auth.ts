import { eq } from 'drizzle-orm'
import NextAuth from 'next-auth'
import Credentials from 'next-auth/providers/credentials'
import { getDb, schema } from '@/db'
import { heavyWork, secret } from '@/lib/env'
import { clientIp, withinLimit } from '@/lib/rate-limit'

export const { handlers, signIn, signOut, auth } = NextAuth(() => ({
  secret: secret('AUTH_SECRET'),
  session: { strategy: 'jwt' },
  providers: [
    Credentials({
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' }
      },
      async authorize(credentials, request) {
        const email = String(credentials?.email ?? '').trim().toLowerCase()
        const password = String(credentials?.password ?? '')
        if (!email || !password || password.length > 200) return null
        if (!(await withinLimit(`login:${clientIp(request.headers)}:${email}`, 10, 15 * 60))) return null

        const user = await getDb().query.users.findFirst({ where: eq(schema.users.email, email) })
        if (!user?.passwordHash) return null
        const valid = await heavyWork(`login:${user.id}`).verifyPassword(password, user.passwordHash)
        return valid ? { id: user.id, email: user.email } : null
      }
    })
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) token.id = user.id
      return token
    },
    session({ session, token }) {
      if (session.user) session.user.id = token.id as string
      return session
    }
  },
  pages: { signIn: '/login' },
  trustHost: true
}))

export async function currentUserId(): Promise<string | null> {
  const session = await auth()
  return session?.user?.id ?? null
}
