/** @type {import('next').NextConfig} */
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://va.vercel-scripts.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://www.google-analytics.com",
  "media-src 'self' blob:",
  "font-src 'self' data:",
  "connect-src 'self' https://www.google-analytics.com https://region1.google-analytics.com https://vitals.vercel-insights.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const nextConfig = {
  reactStrictMode: true,
  images: {
    formats: ['image/avif', 'image/webp'],
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Content-Security-Policy', value: CONTENT_SECURITY_POLICY },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
  async redirects() {
    // The previous site's routes, pointed at their nearest equivalent so
    // existing links and search results don't land on a 404.
    return [
      { source: '/thvmaxart', destination: '/', permanent: true },
      { source: '/sting-night-life', destination: '/work/sting-nightlife-repositioning', permanent: true },
      { source: '/work-editorial', destination: '/work', permanent: true },
      { source: '/work/aia-life-insurance-refresh', destination: '/work/aia-mandalay-office-opening', permanent: true },
      // renamed when the case studies were filled from the old portfolio
      { source: '/work/aia-brand-social-films', destination: '/work/insurance-social-advertising', permanent: true },
      { source: '/work/true-money-app-concept', destination: '/work/truemoney-social-advertising', permanent: true },
      // placeholder stub retired until real breakdown imagery ships
      { source: '/work/thvmax-studio-site', destination: '/work', permanent: true },
      { source: '/art-direction', destination: '/work', permanent: true },
      { source: '/motion-production', destination: '/work', permanent: true },
      { source: '/digital-ui', destination: '/work', permanent: true },
      // the services pages are retired — disciplines live on About and Work
      { source: '/services', destination: '/about', permanent: true },
      { source: '/services/:slug*', destination: '/work', permanent: true },
      // the admin panel is retired — content now comes from the codebase
      { source: '/admin', destination: '/', permanent: true },
      { source: '/admin/:path*', destination: '/', permanent: true },
    ];
  },
};

export default nextConfig;
