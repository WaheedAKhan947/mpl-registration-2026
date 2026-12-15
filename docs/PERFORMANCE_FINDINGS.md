# Vercel Fluid Active CPU: Phase 0 findings

Date: 2026-12-15. Project: `mpl-registration-2026` (mplswabi.com). Nothing has been fixed yet; this is the measurement report.

## Summary

- **The pages are not the problem; the API calls made by open pages are.** `/`, `/register`, `/mfc-register`, `/terms`, `/stats` and `/admin` are already static and served from the CDN.
- **No homepage API response is cached.** One visit makes 10 API calls, each running a function. An open homepage then makes 6.5 more per minute on any match day, even when no match is live.
- **Links to `/match/...` and `/player/...` run functions without being clicked**, because Next.js prefetches visible links and those pages are dynamic.
- **The stream overlay runs a function on nearly every poll**: up to 1,800 per hour per open overlay, continuing after the match ends.
- **The jump matches the Nov 16 to 22 commits** (scoring, overlay, score tile) and the start of match days.
- **Time left:** 23 minutes of allowance remained at 3h 37m. The 30-day total is still rising, because days of 6 to 10 minutes are replacing days of 1 to 3 minutes. At that rate the limit is about 3 to 5 days away.

What is **not** known: how CPU splits between routes in production. That needs the Vercel dashboard or the timing logs (see "Still to measure"). The ranking below comes from code, live response headers and local benchmarks.

## Evidence

### Build output (`next build`)

| Type | Routes |
| --- | --- |
| Static | `/`, `/admin`, `/mfc-register`, `/register`, `/stats`, `/terms`, `/_not-found` |
| Dynamic pages | `/match/[id]`, `/player/[id]`, `/overlay/[matchId]`, `/overlay/test` |
| Dynamic API | all 50 `app/api/**` routes |

There is no `middleware.js`. Unknown paths already return a cached static 404. `/robots.txt` does not exist (404).

### Production responses (`curl`, each route requested twice)

| Route | Cache-Control sent | Second request |
| --- | --- | --- |
| `/` | static page | HIT |
| `/api/settings`, `/api/stats`, `/api/matches`, `/api/points-table`, `/api/management`, `/api/sponsors`, `/api/brand-ambassadors` | `no-store` | **MISS** |
| `/api/stats/leaders`, `/api/matches/[id]/live`, `/scorecard`, `/commentary` | short `s-maxage` | HIT |
| `/match/[id]` and `/player/[id]`, sent as a link prefetch | `private, no-store` | **MISS** |
| `/api/matches/[id]/overlay`, 6 polls 2 s apart | `s-maxage=1, stale-while-revalidate=2` | 4 MISS, 1 STALE, 1 HIT |

CDN caching also works when the browser asks with `cache: "no-store"` (tested with `Pragma: no-cache` and `Cache-Control: no-cache`: still HIT). So the client code does not have to change for CDN caching to work.

### CPU benchmarks (developer PC, Node 22)

Vercel's CPUs differ, so use these for comparison, not as billing figures.

| Work | CPU |
| --- | --- |
| Signing one R2 URL, warm | 1.9 ms |
| Signing for one homepage visit (9 management + 11 sponsors + 3 ambassadors = 23 URLs) | about 44 ms |
| Signing 140 players x 4 files (one admin list load) | 568 ms |
| First load of the AWS SDK, plus the first signature | 407 ms + 202 ms |
| First load of Mongoose | 1,953 ms (single run, includes uncached disk reads) |
| `/live`: decode and replay a full match | 0.9 to 1.4 ms |
| `/overlay`: same, plus events and screens | 1.4 to 2.6 ms |

The production average is 66 ms per invocation. Ordinary warm reads cost far less than that here, so **cold starts and URL signing probably account for much of it**. The timing logs will confirm or disprove this.

### What changed around Nov 20 to 21

| Commit | Date | Added |
| --- | --- | --- |
| `97279ad` | Nov 16 | Live scoring, overlay (2 s polling), match centre (5 s), player pages and links, leaderboards, points-table polling (30 s), faster `/api/matches` polling on match days |
| `87a1058` | Nov 18 | Self-hosted fonts only |
| `c6037bd` | Nov 21 | `ScoreTile` on the homepage: a second `/api/matches` poll, plus `/live` every 5 s during a match, plus two more `/match` links |
| `fcd071d` | Nov 22 | Admin session check every 30 s with a database read; account check on every admin route |

These are commit dates. Deployment times, and the start of regular matches, should be checked against the chart.

## Routes

"Calls" come from the code. Daily totals per route are not known yet.

| Route (GET) | Called by | Calls | Work per call | Main issue |
| --- | --- | --- | --- | --- |
| `/api/matches` | Homepage, twice (`ScorecardSection`, `ScoreTile`) | 2 per visit, then 4.5/min on a match day, 6/min while live | 2 to 5 queries | Not cached, polled |
| `/api/points-table` | Homepage | 1 per visit, then 2/min | 3 queries, standings recalculated | Not cached, polled |
| `/api/settings` | Announcement bar, registration popup, highlights | 3 per homepage visit, 2 on other public pages, plus 1 per form | 1 query | Not cached, duplicated |
| `/api/management` | Homepage | 1 per visit | 1 query, 9 signatures | Not cached, signing |
| `/api/sponsors` | Homepage, overlay (every 30 min), draft board | 1 per visit | 1 query, 11 signatures | Not cached, signing |
| `/api/brand-ambassadors` | Homepage | 1 per visit | 1 query, 3 signatures | Not cached, signing |
| `/api/stats` | Homepage | 1 per visit | 1 count | Not cached |
| `/api/teams?name=` | Opening a team | 1 per click | Full player documents, about 14 signatures | Not cached, no `.select()` |
| `/match/[id]` (prefetch) | Match links on the homepage | Up to 3 per visit | Page render | Prefetch |
| `/player/[id]` (prefetch) | Names on `/stats`, scorecards and team lists | 1 per visible player (28 players on `/stats` today) | Page render | Prefetch |
| `/api/matches/[id]/overlay` | OBS/PRISM and the admin preview | Every 2 s, live or not | Full match replay, 6 or more queries | Cache too short, never slows down |
| `/api/matches/[id]/live` | Match centre, score tile | Every 5 s while live | Full match replay | Cached 3 s, acceptable |
| `/api/matches/[id]/commentary`, `/scorecard` | Match centre | Every 5 s while live | Full match replay | Cached 3 s, acceptable |
| `/api/stats/leaders`, `/api/players/[id]/stats` | Stats and player pages | 1 per view | Reads all player stats | Cached 15 s only |
| `/api/players/[id]/photo` | Overlay | 1 per photo | 1 signature | Cached 10 min, fine |
| `/api/admin/registrations` | Every dashboard open by an owner or admin, any section | 1 per open | All players, 4 signatures each | Signs CNIC and receipt files nobody opened |
| `/api/admin/mfc-registrations` | Same | 1 per open | 2 signatures each | Same |
| `/api/admin/draft-players` | Draft board | 1 per open, then every 50 min | 1 signature per player | Signing |
| `/api/admin/overlay` | Overlay panel | Every 10 s, also in hidden tabs | Full match replay | Polling |
| `/api/admin/overlay/highlights` | Highlights log | Every 30 s, also in hidden tabs | Replays the match many times | Polling |
| `/api/admin/session` | Any open dashboard tab | Every 30 s, also in hidden tabs | 1 query | Polling |

The remaining admin routes and all POST routes run only on a user action. `POST /api/register` downloads and hashes each uploaded file in memory; registrations are too few for this to matter here.

## Ranked causes and proposed fixes

| # | Cause | Confidence | Proposed fix |
| --- | --- | --- | --- |
| 1 | Homepage API calls are never cached: 10 per visit plus polling | High (measured) | CDN caching on the public GET routes, using the TTLs in the brief |
| 2 | Match and player links prefetch through functions | High (measured) | `prefetch={false}` on those links; clicking still works normally |
| 3 | Overlay runs a function on nearly every poll, all day if left open | High for behaviour; volume depends on hours open | Poll slowly (30 s) unless the match is in progress, and cache longer once it is over |
| 4 | URL signing on public routes | High (measured locally) | Caching (1) removes most of it; also reuse signed URLs in memory |
| 5 | Admin dashboard signs every registration file on every open | High (measured locally) | Sign only the profile photo in the list; sign CNIC and receipt files when a player is opened |
| 6 | Match-day polling is fast even when nothing is live | High (code) | Poll every 60 s unless a match is live; share one `/api/matches` request; refresh standings only when a result changes |
| 7 | Admin polling continues in hidden tabs | High (code) | Pause while hidden; session check every 60 s |
| 8 | Cold starts load Mongoose and the AWS SDK | Medium (size not confirmed in production) | Load the AWS SDK only when signing, or use a light signer. Fewer invocations can make the cold-start share larger, so measure after 1 to 7 |
| 9 | Crawlers can call `/api/` | Unknown | Add `robots.txt` |

### Notes on the brief

- **Already done:** static public pages (Phase 1 item 1), one shared S3 client and one cached MongoDB connection (item 4), no middleware (item 7), `jspdf` loaded on demand, `xlsx` only in export routes.
- **Fixing item 2 of the brief** through CDN caching keeps the sections client-side, so the English/Urdu toggle and live updates are untouched. A combined `/api/home` is not needed unless usage is still high.
- **Pull two items forward from Phase 2:** reuse of signed URLs, and the slimmer admin list. Both are small, and signing is the most expensive repeated work measured.
- **Caching delay:** `s-maxage` plus `stale-while-revalidate` means the first visitor after a quiet period can get an older copy. For `/api/settings` (30 s + 120 s) that could be up to 2.5 minutes, which breaks the "about a minute" rule. Use 30 s + 30 s instead.
- **Several admin GET routes send no `Cache-Control` header.** They are not being cached today, but they should send `private, no-store` explicitly.
- **Small bug:** in `lib/mongodb.js`, a failed first connection is remembered, so that instance keeps failing until it is replaced. Clear the stored promise on error.

## Still to measure

**Vercel dashboard** (project `mpl-registration-2026`). Menu names can differ slightly. Please send:

1. Observability > Vercel Functions, longest available range: the top 10 routes by invocations, and by Active CPU if shown.
2. The cold start percentage, if shown.
3. Usage > Fluid Active CPU > **Type** and **Runtime** tabs.
4. Logs, filtered to `/api/matches`: whether one client or bot dominates.

**Timing logs.** `lib/routeTiming.js` wraps 22 GET routes and is off by default. To use it, set `LOG_ROUTE_TIMING=1` in Vercel's environment variables and redeploy, then filter Logs by `[route-timing]`. Each line has the route, status, wall time, CPU time, client type and, on a cold start, the start-up CPU. No ids, URLs, IP addresses or personal data are logged. Page prefetches are not covered; use the dashboard for those.

## Free things to do now, without a deploy

- Close the overlay in OBS/PRISM, and the overlay preview in the admin, when not streaming.
- While streaming, add `poll=5` to the overlay URL: it cuts those calls from 1,800 to 720 per hour.
- Close admin dashboard tabs that are not in use.

## Appendix: code pattern hits

`populate(`: no hits. `cookies()` is used only in admin routes and helpers. `mongoose.connect` and `new S3Client` are each created once per instance in the app (the other hits are scripts).

**Forced dynamic**

- `app/(overlay)/overlay/[matchId]/page.js`: 7
- `app/(site)/match/[id]/page.js`: 9
- `app/(site)/player/[id]/page.js`: 9
- `app/api/admin/admins/route.js`: 9
- `app/api/admin/draft-players/image/route.js`: 10
- `app/api/admin/draft-players/route.js`: 10
- `app/api/admin/export/route.js`: 10
- `app/api/admin/mfc-export/route.js`: 10
- `app/api/admin/overlay/highlights/route.js`: 9
- `app/api/admin/overlay/route.js`: 12
- `app/api/admin/points-table/export/route.js`: 11
- `app/api/admin/scoring/ball/[id]/route.js`: 20
- `app/api/admin/scoring/ball/route.js`: 18
- `app/api/admin/scoring/end-innings/route.js`: 14
- `app/api/admin/scoring/finish/route.js`: 15
- `app/api/admin/scoring/interruption/route.js`: 7
- `app/api/admin/scoring/matches/[id]/route.js`: 7
- `app/api/admin/scoring/matches/route.js`: 7
- `app/api/admin/scoring/reopen/route.js`: 7
- `app/api/admin/scoring/select-players/route.js`: 14
- `app/api/admin/scoring/start/route.js`: 17
- `app/api/admin/scoring/undo/route.js`: 14
- `app/api/admin/session/route.js`: 7
- `app/api/brand-ambassadors/route.js`: 7
- `app/api/management/route.js`: 8
- `app/api/matches/[id]/commentary/route.js`: 6
- `app/api/matches/[id]/live/route.js`: 6
- `app/api/matches/[id]/overlay/route.js`: 7
- `app/api/matches/[id]/scorecard/route.js`: 6
- `app/api/matches/route.js`: 7
- `app/api/players/[id]/photo/route.js`: 9
- `app/api/players/[id]/stats/route.js`: 6
- `app/api/points-table/route.js`: 6
- `app/api/settings/route.js`: 6
- `app/api/sponsors/route.js`: 8
- `app/api/stats/leaders/route.js`: 6
- `app/api/stats/route.js`: 6

**cookies()**

- `app/api/admin/brand-ambassadors/route.js`: 16
- `app/api/admin/change-password/route.js`: 9
- `app/api/admin/draft-players/image/route.js`: 13
- `app/api/admin/draft-players/route.js`: 13
- `app/api/admin/export/route.js`: 15
- `app/api/admin/management/route.js`: 11
- `app/api/admin/matches/route.js`: 16
- `app/api/admin/mfc-export/route.js`: 15
- `app/api/admin/mfc-registrations/route.js`: 11
- `app/api/admin/points-table/export/route.js`: 16
- `app/api/admin/points-table/route.js`: 10
- `app/api/admin/registrations/route.js`: 13, 58
- `app/api/admin/session/route.js`: 13
- `app/api/admin/settings/route.js`: 12
- `app/api/admin/sponsors/route.js`: 17
- `app/api/admin/teams/route.js`: 12
- `lib/adminSession.js`: 58
- `lib/scoringServer.js`: 31

**Timers**

- `app/(site)/admin/page.js`: 48
- `components/admin/AdminsSettingsCard.js`: 100
- `components/admin/DraftBoard.js`: 139
- `components/admin/HighlightsLog.js`: 68
- `components/admin/OverlayControlCard.js`: 136
- `components/overlay/OverlayApp.js`: 184
- `components/overlay/Screens.js`: 178
- `components/overlay/SponsorStrip.js`: 38, 49
- `components/overlay/TransparencyTest.js`: 67
- `components/overlay/useOverlayFeed.js`: 56
- `components/site/PointsTableSection.js`: 30
- `components/site/ScoreTile.js`: 36
- `components/site/ScorecardSection.js`: 248
- `components/site/match/MatchCentre.js`: 21
- `components/ui/Carousel.js`: 70

**no-store**

- `app/(site)/admin/page.js`: 15, 34
- `app/api/admin/admins/route.js`: 58
- `app/api/admin/draft-players/image/route.js`: 66
- `app/api/admin/draft-players/route.js`: 56
- `app/api/admin/overlay/highlights/route.js`: 28
- `app/api/admin/overlay/route.js`: 27
- `app/api/admin/points-table/export/route.js`: 60
- `app/api/admin/scoring/matches/[id]/route.js`: 29
- `app/api/admin/scoring/matches/route.js`: 21
- `app/api/admin/session/route.js`: 17, 28
- `app/api/brand-ambassadors/route.js`: 25
- `app/api/management/route.js`: 27
- `app/api/matches/route.js`: 36
- `app/api/points-table/route.js`: 12
- `app/api/settings/route.js`: 20
- `app/api/sponsors/route.js`: 28
- `app/api/stats/route.js`: 13
- `app/api/teams/route.js`: 52
- `components/admin/AdminsSettingsCard.js`: 108
- `components/admin/BrandAmbassadorsSettingsCard.js`: 66
- `components/admin/DraftBoard.js`: 125
- `components/admin/DraftPlayerModal.js`: 26
- `components/admin/HighlightsLog.js`: 55
- `components/admin/ManagementSettingsCard.js`: 37
- `components/admin/MatchSummaryImage.js`: 378
- `components/admin/MatchesCard.js`: 435, 448
- `components/admin/OverlayControlCard.js`: 121, 98
- `components/admin/PointsTableCard.js`: 132
- `components/admin/PointsTableDownload.js`: 143
- `components/admin/SponsorsSettingsCard.js`: 176
- `components/admin/TeamOwnersCard.js`: 34
- `components/admin/scoring/LiveScorer.js`: 428
- `components/admin/scoring/ScoringCard.js`: 135, 224
- `components/overlay/SponsorStrip.js`: 25
- `components/overlay/useOverlayFeed.js`: 34
- `components/site/AnnouncementBar.js`: 21
- `components/site/BrandAmbassadorsSection.js`: 32
- `components/site/HighlightsSection.js`: 13
- `components/site/MFCRegistrationForm.js`: 23
- `components/site/ManagementSection.js`: 57
- `components/site/PointsTableSection.js`: 21
- `components/site/RegistrationAlertModal.js`: 22
- `components/site/RegistrationForm.js`: 25
- `components/site/ScoreTile.js`: 24
- `components/site/ScorecardSection.js`: 233
- `components/site/SponsorsSection.js`: 311
- `components/site/StatsBar.js`: 184
- `components/site/TeamRosterModal.js`: 110
- `components/site/match/MatchCentre.js`: 36
- `components/site/player/PlayerProfile.js`: 103
- `components/site/stats/Leaderboards.js`: 142
- `lib/exportZip.js`: 104

**Clients, signing and hashing**

- `lib/r2.js`: 125, 155, 177, 49, 93
- `scripts/configure-r2-cors.js`: 47
- `scripts/create-admin.js`: 60
- `scripts/seed-test-match.js`: 120, 122, 123

**Public and admin URL signing**

- `app/api/admin/brand-ambassadors/route.js`: 28
- `app/api/admin/draft-players/route.js`: 52
- `app/api/admin/management/route.js`: 24
- `app/api/admin/mfc-registrations/route.js`: 46, 47
- `app/api/admin/registrations/route.js`: 44, 45, 46, 47
- `app/api/admin/sponsors/route.js`: 47, 49
- `app/api/brand-ambassadors/route.js`: 21
- `app/api/management/route.js`: 23
- `app/api/players/[id]/photo/route.js`: 25
- `app/api/sponsors/route.js`: 23, 24
- `app/api/teams/route.js`: 31
- `lib/r2.js`: 173
- `lib/statsServer.js`: 28

**Heavy libraries**

- `app/api/admin/points-table/export/route.js`: 4
- `lib/exportZip.js`: 4
- `lib/pdf.js`: 64

## Phase 1 status (2026-12-15)

Done on branch `perf/vercel-cpu`, not deployed yet. Covers causes 1 to 7 and 9 above, plus the two small Phase 2 items (reused photo links, CNIC and receipt links signed on demand).

| Measured on a local production build | Before | After |
| --- | --- | --- |
| API calls in one homepage visit | 10, plus 1 for a ball-by-ball scored match | 7, plus 1 |
| Prefetches of match and player pages | 1 per visible link | 0 |
| Homepage polling once today's match is over | 6.5 per minute | 0 in 65 seconds (one every 5 minutes) |
| Overlay on a finished match | 1 every 2 s | 1 every 5 s, then every 30 s |
| Links signed when the admin dashboard opens | 4 per MPL player, 2 per MFC player | 1 per player, reused for an hour |

Most of the remaining public calls should be answered by the CDN. That can only be confirmed in production: request each public route twice with `curl -sI` and look for `x-vercel-cache: HIT` or `STALE`.

Differences from the brief, and why:

- **Sponsors, management and ambassadors are cached for 60 s, not 600 s**, so admin edits still appear within about two minutes.
- **Live scores still refresh every 5 seconds.** Slowing them to 30 seconds would make live scoring worse; the CDN answers most of these requests when several people watch.
- **No new database indexes.** With about 140 players they would not reduce Vercel CPU.

Not done: cause 8 (cold starts). Measure first.
