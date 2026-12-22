const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  // Order pages carry a private token in the address, so never pass full URLs to other sites.
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
];
if (process.env.NODE_ENV === 'production') {
  securityHeaders.push({ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' });
}

const privateHeaders = [
  { key: 'Referrer-Policy', value: 'no-referrer' },
  { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
  { key: 'Cache-Control', value: 'private, no-store' },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Client components need to know which image host is allowed (see src/lib/image-url.ts).
  env: { NEXT_PUBLIC_IMAGE_HOST: process.env.S3_PUBLIC_HOST ?? '' },
  images: {
    remotePatterns: process.env.S3_PUBLIC_HOST
      ? [{ protocol: 'https', hostname: process.env.S3_PUBLIC_HOST }]
      : [],
  },
  experimental: {
    // Photos go through /api/admin/uploads; everything else is small forms.
    serverActions: { bodySizeLimit: '1mb' },
  },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      { source: '/order/:path*', headers: privateHeaders },
      { source: '/checkout/:path*', headers: privateHeaders },
      { source: '/join', headers: privateHeaders },
      { source: '/admin/:path*', headers: privateHeaders },
    ];
  },
};

export default nextConfig;
