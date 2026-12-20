import type { NextAuthConfig } from 'next-auth';

/**
 * Edge-safe auth config: no database adapter, no Node-only crypto. Used by
 * `middleware.ts` for route protection. The full config (src/auth.ts) spreads
 * this and adds the Credentials (and optional Google) providers. NOTE: no Prisma
 * adapter is used — sessions are stateless JWTs (see docs/AUTH_AND_SECURITY.md).
 */
export const authConfig = {
  pages: {
    signIn: '/login',
  },
  session: { strategy: 'jwt' },
  providers: [], // real providers are added in src/auth.ts
  callbacks: {
    /** Gate the admin area at the edge. */
    authorized({ auth, request }) {
      const { pathname } = request.nextUrl;
      const role = auth?.user?.role;

      if (pathname.startsWith('/admin')) {
        return role === 'ADMIN' || role === 'STAFF';
      }
      return true;
    },
    jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.sectionScopes = user.sectionScopes ?? [];
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as 'CUSTOMER' | 'STAFF' | 'ADMIN';
        session.user.sectionScopes = (token.sectionScopes as ('SUPERMARKET' | 'CAFE' | 'RESTAURANT')[]) ?? [];
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
