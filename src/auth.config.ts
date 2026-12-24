import type { NextAuthConfig } from 'next-auth';

type Role = 'CUSTOMER' | 'STAFF' | 'ADMIN';
type SectionScope = 'SUPERMARKET' | 'CAFE' | 'BAKERY' | 'RESTAURANT';

/**
 * Edge-safe auth config: no database, no Node-only crypto. Used by
 * `src/middleware.ts` as a first gate. The full config (src/auth.ts) spreads this
 * and adds the Credentials provider plus the database checks.
 *
 * Sessions are stateless JWTs that last one working day.
 */
export const authConfig = {
  pages: { signIn: '/login' },
  session: { strategy: 'jwt', maxAge: 12 * 60 * 60 },
  // Vercel is trusted automatically; this keeps `next start` behind another proxy working too.
  trustHost: true,
  providers: [], // the real provider is added in src/auth.ts
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.id = user.id ?? '';
        token.role = user.role;
        token.sectionScopes = user.sectionScopes ?? [];
        token.sessionVersion = user.sessionVersion ?? 0;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as Role;
        session.user.sectionScopes = (token.sectionScopes as SectionScope[] | undefined) ?? [];
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
