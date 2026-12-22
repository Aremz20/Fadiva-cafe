import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const origin = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
  // Previews, and the temporary *.vercel.app address, must never show up in
  // search results. Only the shop's own domain may.
  const temporary = new URL(origin).hostname.endsWith('.vercel.app');
  if (temporary || (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'production')) {
    return { rules: { userAgent: '*', disallow: '/' } };
  }
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/api/', '/checkout', '/order/', '/cart', '/login', '/join'] },
    sitemap: `${origin}/sitemap.xml`,
  };
}
