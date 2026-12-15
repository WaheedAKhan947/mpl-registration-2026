import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { sessionCookie, verifyAdminSession } from "@/lib/adminSession";
import { connectToDatabase } from "@/lib/mongodb";
import Registration from "@/models/Registration";
import { getSignedFileUrl } from "@/lib/r2";

export const dynamic = "force-dynamic";

const HEADERS = { "Cache-Control": "private, no-store" };
const FILE_FIELDS = ["cnicFront", "cnicBack", "feeReceipt"];

// One-hour links to a player's private files (CNIC images, fee receipt), signed only
// when an owner or admin opens that player. null = never uploaded.
export async function GET(_request, { params }) {
  if (!(await verifyAdminSession(sessionCookie()))) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401, headers: HEADERS });
  }
  if (!mongoose.isValidObjectId(String(params.id || ""))) {
    return NextResponse.json({ error: "Registration not found." }, { status: 404, headers: HEADERS });
  }

  await connectToDatabase();
  const registration = await Registration.findById(params.id).select(FILE_FIELDS.join(" ")).lean();
  if (!registration) {
    return NextResponse.json({ error: "Registration not found." }, { status: 404, headers: HEADERS });
  }

  const urls = await Promise.all(FILE_FIELDS.map((field) => getSignedFileUrl(registration[field])));
  return NextResponse.json(
    { files: Object.fromEntries(FILE_FIELDS.map((field, i) => [field, urls[i]])) },
    { headers: HEADERS }
  );
}
