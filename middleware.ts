import NextAuth from 'next-auth';
import { authConfig } from '@/auth.config';

// Edge middleware — uses the adapter-free config. The `authorized` callback in
// auth.config.ts decides access for /admin and /account.
export default NextAuth(authConfig).auth;

export const config = {
  matcher: ['/admin/:path*', '/account/:path*'],
};
