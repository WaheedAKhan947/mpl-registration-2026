// How the homepage follows GET /api/matches. Pure, so it is unit tested.

const LIVE_MS = 30 * 1000;
const MATCH_DAY_MS = 60 * 1000;
const IDLE_MS = 5 * 60 * 1000;

// Wait before asking for the fixtures again: often while a match is live, each
// minute while one is still to be played today (so its start is noticed), and
// rarely once there is nothing left to wait for.
export function feedIntervalMs(data) {
  if (!data) return MATCH_DAY_MS;
  const today = data.today?.matches || [];
  if (today.some((m) => m.status === "live")) return LIVE_MS;
  return today.some((m) => m.status === "upcoming") ? MATCH_DAY_MS : IDLE_MS;
}

// What changed on the scorecard that other sections (the points table) care
// about: a match going live, a result being saved, or a match re-opened.
// Short and stable, so it can go in a URL: every visitor who sees the same
// results asks for the same address and shares one cached answer.
export function resultsVersion(data) {
  const text = [data?.recent, data?.today, data?.upcoming]
    .flatMap((bucket) => bucket?.matches || [])
    .map((m) => `${m.id}:${m.status}:${m.scoringStatus}:${m.status === "live" ? "" : m.result}`)
    .join("|");
  let hash = 5381;
  for (let i = 0; i < text.length; i += 1) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0;
  return hash.toString(36);
}
