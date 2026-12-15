import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { pointsTable } from "@/lib/pointsTable";
import { withRouteTiming } from "@/lib/routeTiming";

export const dynamic = "force-dynamic";

// Automatic standings from scored matches, with manual rows as overrides.
async function handleGet() {
  await connectToDatabase();
  const { rows } = await pointsTable();
  return NextResponse.json({ rows }, { headers: { "Cache-Control": "no-store" } });
}

export const GET = withRouteTiming("GET /api/points-table", handleGet);
