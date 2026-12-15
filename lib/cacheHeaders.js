// CDN caching for the public GET routes. A response served from Vercel's CDN
// runs no function, so it costs no Active CPU (docs/PERFORMANCE_FINDINGS.md).
//
// Only for public data: never use this on /api/admin/*, on a POST route, or on
// anything with CNIC numbers, phone numbers, receipts or CNIC images. Those
// send "private, no-store" (next.config.js).
//
// Browsers always ask the CDN (max-age=0). The CDN answers from its copy for
// `fresh` seconds, then for `stale` more seconds answers with the old copy
// while it fetches a new one. So an admin edit shows within fresh + stale
// seconds at worst. Responses with signed image links must keep fresh + stale
// far below the hour such a link is still guaranteed to work (lib/r2.js).
export function publicCache(fresh, stale) {
  return { "Cache-Control": `public, max-age=0, s-maxage=${fresh}, stale-while-revalidate=${stale}` };
}
