// Temporary CPU measurement for Vercel "Fluid Active CPU" (see
// docs/PERFORMANCE_FINDINGS.md). Off unless LOG_ROUTE_TIMING=1, in which case
// each wrapped route logs one line per request that reached a function:
//   [route-timing] {"route":"GET /api/matches","wallMs":41,"cpuMs":3.2,...}
//
// Only the route pattern and a rough client type are logged: never the URL,
// ids, IP address, cookies or response data.
//
// cpuMs is process-wide, so requests running at the same moment in one
// instance are counted in each other's figure (inFlight > 1 marks these). On
// the first request of an instance, bootCpuMs is the CPU already used to start
// it (loading Next.js, Mongoose, the AWS SDK).

let inFlight = 0;
let started = false;

function clientType(userAgent) {
  const ua = String(userAgent || "");
  if (!ua) return "none";
  if (/mediapartners|adsbot|googlebot|google-/i.test(ua)) return "google-bot";
  if (/facebookexternalhit|facebot|whatsapp/i.test(ua)) return "link-preview";
  if (/bot|crawl|spider|slurp|curl|wget|python|headless/i.test(ua)) return "other-bot";
  if (/obs\//i.test(ua)) return "obs";
  return "browser";
}

const toMs = (usage) => Math.round((usage.user + usage.system) / 100) / 10;

export function withRouteTiming(route, handler) {
  if (process.env.LOG_ROUTE_TIMING !== "1") return handler;

  return async function timedHandler(request, context) {
    const boot = started ? null : toMs(process.cpuUsage());
    started = true;
    inFlight += 1;
    const concurrent = inFlight;
    const cpuStart = process.cpuUsage();
    const wallStart = performance.now();
    let status = 500;
    try {
      const response = await handler(request, context);
      status = response.status;
      return response;
    } finally {
      console.log(
        `[route-timing] ${JSON.stringify({
          route,
          status,
          wallMs: Math.round(performance.now() - wallStart),
          cpuMs: toMs(process.cpuUsage(cpuStart)),
          inFlight: concurrent,
          client: clientType(request.headers.get("user-agent")),
          ...(boot === null ? {} : { bootCpuMs: boot }),
        })}`
      );
      inFlight -= 1;
    }
  };
}
