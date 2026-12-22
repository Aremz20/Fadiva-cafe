import NextAuth, { CredentialsSignin } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import { z } from 'zod';
import { authConfig } from '@/auth.config';
import { prisma } from '@/lib/prisma';
import { checkPassword } from '@/server/passwords';
import { limits } from '@/server/rate-limit';

const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().max(200).pipe(z.email()),
  password: z.string().min(1).max(200),
});

export class TooManyAttempts extends CredentialsSignin {
  override code = 'too_many_attempts';
}

/** Staff and administrators only. Customers check out as guests and have no accounts. */
export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(raw) {
        const parsed = credentialsSchema.safeParse(raw);
        if (!parsed.success) return null;
        const { email, password } = parsed.data;

        // Counted here rather than in the login form's action, because
        // /api/auth/callback/credentials can be called without the form.
        if (!(await limits.login(email)).ok) throw new TooManyAttempts();

        const user = await prisma.user.findUnique({ where: { email } });
        const valid = await checkPassword(password, user?.passwordHash ?? null);
        if (!user || !valid || user.role === 'CUSTOMER') return null;

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          sectionScopes: user.sectionScopes,
          sessionVersion: user.sessionVersion,
        };
      },
    }),
  ],
  callbacks: {
    ...authConfig.callbacks,
    async jwt({ token, user }) {
      if (user) return authConfig.callbacks.jwt({ token, user } as Parameters<typeof authConfig.callbacks.jwt>[0]);

      // Every request re-reads the account, so removing someone, changing their
      // sections or resetting their password takes effect on their next click.
      const fresh = await prisma.user.findUnique({
        where: { id: String(token.id ?? '') },
        select: { name: true, email: true, role: true, sectionScopes: true, sessionVersion: true },
      });
      if (!fresh || fresh.role === 'CUSTOMER' || fresh.sessionVersion !== (token.sessionVersion ?? 0)) return null;

      token.name = fresh.name;
      token.email = fresh.email;
      token.role = fresh.role;
      token.sectionScopes = fresh.sectionScopes;
      return token;
    },
  },
});
