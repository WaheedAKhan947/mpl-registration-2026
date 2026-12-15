import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { buildLive, cacheHeaders, loadPublicMatch } from "@/lib/publicMatch";
import { withRouteTiming } from "@/lib/routeTiming";

export const dynamic = "force-dynamic";

// Current score, batters, bowler, recent balls, run rates and partnership.
async function handleGet(_request, { params }) {
  await connectToDatabase();
  const data = await loadPublicMatch(params.id);
  if (!data) return NextResponse.json({ error: "Match not found." }, { status: 404 });
  return NextResponse.json(buildLive(data), { headers: cacheHeaders(data.match) });
}

export const GET = withRouteTiming("GET /api/matches/[id]/live", handleGet);
