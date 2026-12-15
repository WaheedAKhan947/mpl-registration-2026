import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import Registration from "@/models/Registration";
import { publicCache } from "@/lib/cacheHeaders";
import { withRouteTiming } from "@/lib/routeTiming";

export const dynamic = "force-dynamic";

async function handleGet() {
  await connectToDatabase();
  const totalPlayers = await Registration.countDocuments();
  return NextResponse.json(
    { totalPlayers },
    { headers: publicCache(60, 300) }
  );
}

export const GET = withRouteTiming("GET /api/stats", handleGet);
