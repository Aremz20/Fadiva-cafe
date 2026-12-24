import type { DefaultSession } from 'next-auth';

type Role = 'CUSTOMER' | 'STAFF' | 'ADMIN';
type SectionScope = 'SUPERMARKET' | 'CAFE' | 'BAKERY' | 'RESTAURANT';

declare module 'next-auth' {
  interface User {
    role: Role;
    sectionScopes?: SectionScope[];
    sessionVersion?: number;
  }
  interface Session {
    user: {
      id: string;
      role: Role;
      sectionScopes: SectionScope[];
    } & DefaultSession['user'];
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    id: string;
    role: Role;
    sectionScopes: SectionScope[];
    sessionVersion: number;
  }
}
