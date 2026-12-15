import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import BrandAmbassador from "@/models/BrandAmbassador";
import { getSignedFileUrl } from "@/lib/r2";
import { publicCache } from "@/lib/cacheHeaders";
import { withRouteTiming } from "@/lib/routeTiming";

export const dynamic = "force-dynamic";

async function handleGet() {
  await connectToDatabase();
  const ambassadors = await BrandAmbassador.find({ "images.0": { $exists: true } })
    .sort({ order: 1, createdAt: 1 })
    .lean();

  const data = await Promise.all(
    ambassadors.map(async (ambassador) => ({
      id: ambassador._id.toString(),
      name: ambassador.name,
      details: ambassador.details,
      detailsUr: ambassador.detailsUr || "",
      images: await Promise.all(ambassador.images.map((key) => getSignedFileUrl(key))),
    }))
  );

  return NextResponse.json({ ambassadors: data }, { headers: publicCache(60, 60) });
}

export const GET = withRouteTiming("GET /api/brand-ambassadors", handleGet);
