import type { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { compare } from 'bcryptjs';
import { db } from './db';
import { credentialsSchema } from './schemas';
import { rateLimit } from './rate-limit';
import { ApiError } from './http';
export const authOptions: NextAuthOptions = {
  secret: process.env.NEXTAUTH_SECRET,
  session: { strategy: 'jwt', maxAge: 60 * 60 * 24 * 7 },
  pages: { signIn: '/login' },
  providers: [
    CredentialsProvider({
      name: 'Email and password',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(input) {
        const parsed = credentialsSchema.safeParse(input);
        if (!parsed.success) return null;
        await rateLimit('login:' + parsed.data.email, 8, 900);
        const user = await db.user.findUnique({ where: { email: parsed.data.email } });
        // A real bcrypt comparison also runs for unknown accounts to reduce enumeration by timing.
        const valid = await compare(
          parsed.data.password,
          user?.passwordHash || '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxoC9lV6Tv2RUqkWE2V5/8V6CyK',
        );
        if (!user || !valid) return null;
        return { id: user.id, email: user.email, name: user.name, sv: user.sessionVersion };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.sv = user.sv ?? 0;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.sub) {
        session.user.id = token.sub;
        session.user.sv = token.sv ?? 0;
      }
      return session;
    },
  },
};
export async function currentUser() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  const user = await db.user.findUnique({ where: { id: session.user.id } });
  // a password change or reset signs out every session issued before it
  if (!user || (session.user.sv ?? 0) !== user.sessionVersion) return null;
  return user;
}
export async function requireUser() {
  const user = await currentUser();
  if (!user) throw new ApiError(401, 'Please sign in to continue.');
  return user;
}
export async function requirePageUser() {
  const user = await currentUser();
  if (!user) redirect('/login');
  return user;
}
