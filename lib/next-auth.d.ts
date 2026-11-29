import type { DefaultSession } from 'next-auth';
declare module 'next-auth' {
  interface Session {
    user: { id: string; sv: number } & DefaultSession['user'];
  }
  interface User {
    sv?: number;
  }
}
declare module 'next-auth/jwt' {
  interface JWT {
    sv?: number;
  }
}
