import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import Sponsor from "@/models/Sponsor";
import { getSignedFileUrl } from "@/lib/r2";
import { ensureSponsorCategories, sortSponsorsByTier } from "@/lib/sponsors";
import { publicCache } from "@/lib/cacheHeaders";
import { withRouteTiming } from "@/lib/routeTiming";

export const dynamic = "force-dynamic";

async function handleGet() {
  await connectToDatabase();
  await ensureSponsorCategories();
  const sponsors = await Sponsor.find().sort({ createdAt: 1 }).lean();

  const data = await Promise.all(
    sortSponsorsByTier(sponsors).map(async (sponsor) => ({
      id: sponsor._id.toString(),
      name: sponsor.name,
      url: sponsor.url,
      category: sponsor.category,
      details: sponsor.details || "",
      detailsUr: sponsor.detailsUr || "",
      logo: await getSignedFileUrl(sponsor.logo),
      images: await Promise.all((sponsor.images || []).map((key) => getSignedFileUrl(key))),
    }))
  );

  return NextResponse.json({ sponsors: data }, { headers: publicCache(60, 60) });
}

export const GET = withRouteTiming("GET /api/sponsors", handleGet);
