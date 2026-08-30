import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import Google from 'next-auth/providers/google';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { env } from '@/env';
import { prisma } from '@/lib/prisma';
import { authConfig } from '@/auth.config';

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(raw) {
        const parsed = credentialsSchema.safeParse(raw);
        if (!parsed.success) return null;

        const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
        if (!user?.passwordHash) return null;

        const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
        if (!valid) return null;

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          image: user.image,
          role: user.role,
          sectionScopes: user.sectionScopes,
        };
      },
    }),
    ...(env.AUTH_GOOGLE_ID && env.AUTH_GOOGLE_SECRET
      ? [
          Google({
            clientId: env.AUTH_GOOGLE_ID,
            clientSecret: env.AUTH_GOOGLE_SECRET,
            allowDangerousEmailAccountLinking: true,
          }),
        ]
      : []),
  ],
  callbacks: {
    ...authConfig.callbacks,
    async signIn({ user, account }) {
      // For Google logins, upsert a customer profile so orders/addresses attach.
      if (account?.provider === 'google' && user.email) {
        await prisma.user.upsert({
          where: { email: user.email },
          update: { name: user.name ?? undefined, image: user.image ?? undefined },
          create: { email: user.email, name: user.name, image: user.image, role: 'CUSTOMER' },
        });
      }
      return true;
    },
    async jwt({ token, user }) {
      // On first sign-in `user` is set; afterwards refresh role from the DB so
      // a promotion to STAFF/ADMIN takes effect without re-login.
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.sectionScopes = user.sectionScopes ?? [];
      } else if (token.email) {
        const fresh = await prisma.user.findUnique({
          where: { email: token.email },
          select: { id: true, role: true, sectionScopes: true },
        });
        if (fresh) {
          token.id = fresh.id;
          token.role = fresh.role;
          token.sectionScopes = fresh.sectionScopes;
        }
      }
      return token;
    },
  },
});
