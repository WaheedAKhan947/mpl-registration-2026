// GET /api/settings for the public site. The announcement bar, registration
// popup, highlights and registration forms all need it on the same page, so
// they share one request.
const SHARE_MS = 10 * 1000;

let shared = null; // { promise, at }

export function loadPublicSettings() {
  const now = Date.now();
  if (shared && now - shared.at < SHARE_MS) return shared.promise;
  const entry = { at: now };
  const forget = () => {
    if (shared === entry) shared = null;
  };
  entry.promise = fetch("/api/settings", { cache: "no-store" }).then((res) => {
    if (!res.ok) forget();
    return res.json();
  });
  entry.promise.catch(forget);
  shared = entry;
  return entry.promise;
}
