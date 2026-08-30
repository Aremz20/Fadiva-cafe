/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    // Local images live under /public. When STORAGE_DRIVER=s3 the uploader
    // returns absolute URLs, so whitelist the bucket host here via env.
    remotePatterns: process.env.S3_PUBLIC_HOST
      ? [{ protocol: 'https', hostname: process.env.S3_PUBLIC_HOST }]
      : [],
  },
  experimental: {
    // Server Actions body size — product images are uploaded via route handlers,
    // but keep a sane ceiling for form posts.
    serverActions: { bodySizeLimit: '2mb' },
  },
};

export default nextConfig;
