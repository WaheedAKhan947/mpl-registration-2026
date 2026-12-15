import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import Settings from "@/models/Settings";
import { withRouteTiming } from "@/lib/routeTiming";

export const dynamic = "force-dynamic";

async function handleGet() {
  await connectToDatabase();
  const settings = await Settings.findOne({ key: "site" }).lean();
  return NextResponse.json(
    {
      highlightVideoUrl: settings?.highlightVideoUrl || "",
      announcementText: settings?.announcementText || "",
      announcementEnabled: settings?.announcementEnabled ?? true,
      mplRegistrationOpen: settings?.mplRegistrationOpen ?? true,
      mfcRegistrationOpen: settings?.mfcRegistrationOpen ?? true,
      mplRegistrationFee: settings?.mplRegistrationFee ?? 1000,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export const GET = withRouteTiming("GET /api/settings", handleGet);
