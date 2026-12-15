import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { STATS_CACHE_HEADERS, leaderboards } from "@/lib/statsServer";
import { withRouteTiming } from "@/lib/routeTiming";

export const dynamic = "force-dynamic";

// Tournament leaderboards: orange / purple cap, batting, bowling and fielding lists.
async function handleGet() {
  await connectToDatabase();
  return NextResponse.json(await leaderboards(), { headers: STATS_CACHE_HEADERS });
}

export const GET = withRouteTiming("GET /api/stats/leaders", handleGet);
