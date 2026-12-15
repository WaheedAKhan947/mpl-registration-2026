/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  // Private data and form submissions must never be stored by the CDN or a
  // browser. Public GET routes set their own headers (lib/cacheHeaders.js).
  async headers() {
    const noStore = [{ key: "Cache-Control", value: "private, no-store" }];
    return ["/api/admin/:path*", "/api/register/:path*", "/api/mfc-register"].map((source) => ({ source, headers: noStore }));
  },
};

module.exports = nextConfig;
