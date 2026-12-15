import { NextResponse } from "next/server";
import { verifyAdminSession, verifyLeagueSession } from "@/lib/adminSession";
import { cookies } from "next/headers";
import { SESSION_COOKIE_NAME } from "@/lib/auth";
import { connectToDatabase } from "@/lib/mongodb";
import Registration from "@/models/Registration";
import Team from "@/models/Team";
import { getPhotoUrl, deleteFileFromR2 } from "@/lib/r2";
import { ROSTER_TEAMS } from "@/lib/siteData";
import { withRouteTiming } from "@/lib/routeTiming";

async function requireAuth() {
  const token = cookies().get(SESSION_COOKIE_NAME)?.value;
  return await verifyAdminSession(token);
}

async function handleGet() {
  if (!(await requireAuth())) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  await connectToDatabase();
  // CNIC images and the fee receipt are not listed here: their links are only
  // signed when a player is opened (GET /api/admin/registrations/[id]/files).
  const registrations = await Registration.find()
    .select("-cnicFront -cnicBack -feeReceipt -cnicFrontHash -cnicBackHash -feeReceiptHash")
    .sort({ createdAt: -1 })
    .lean();

  const data = await Promise.all(
    registrations.map(async (r) => ({
      id: r._id.toString(),
      registrationId: r.registrationId || "",
      verified: Boolean(r.verified),
      createdAt: r.createdAt,
      playerName: r.playerName,
      fatherName: r.fatherName,
      age: r.age,
      phone: r.phone,
      cnicNumber: r.cnicNumber,
      area: r.area,
      preferredTeam: r.preferredTeam,
      playingRole: r.playingRole,
      battingStyle: r.battingStyle,
      bowlingStyle: r.bowlingStyle,
      cricProId: r.cricProId,
      notes: r.notes,
      allocatedTeam: r.allocatedTeam || "",
      profilePicture: await getPhotoUrl(r.profilePicture),
    }))
  );

  return NextResponse.json({ registrations: data });
}

export async function PUT(request) {
  // Scorers run the League section, which includes drafting players, so they
  // may change a player's allocated team. Verifying registrations (and every
  // other registration action) stays with owners and admins.
  const session = await verifyLeagueSession(cookies().get(SESSION_COOKIE_NAME)?.value);
  if (!session) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  const body = await request.json();
  const { id } = body;
  if (!id) {
    return NextResponse.json({ error: "Missing id." }, { status: 400 });
  }
  if (session.role === "scorer" && "verified" in body) {
    return NextResponse.json({ error: "Only an owner or admin can verify registrations." }, { status: 403 });
  }

  // Only touch the fields actually present in the request, so toggling
  // "verified" doesn't accidentally reset the allocated team (and vice
  // versa) -- the admin dashboard calls this for either action separately.
  const update = {};
  if ("allocatedTeam" in body) {
    const team = String(body.allocatedTeam || "").trim();
    if (team && !ROSTER_TEAMS.includes(team)) {
      return NextResponse.json({ error: "Invalid team." }, { status: 400 });
    }
    update.allocatedTeam = team;
  }
  if ("verified" in body) {
    update.verified = Boolean(body.verified);
  }
  if (!Object.keys(update).length) {
    return NextResponse.json({ error: "Nothing to update." }, { status: 400 });
  }

  await connectToDatabase();
  const registration = await Registration.findByIdAndUpdate(id, update, { new: true }).lean();

  if (!registration) {
    return NextResponse.json({ error: "Registration not found." }, { status: 404 });
  }

  if ("allocatedTeam" in update) {
    // A captain who leaves a team stops being its captain.
    await Team.updateMany(
      { captain: registration._id, name: { $ne: update.allocatedTeam } },
      { captain: null }
    );
  }

  return NextResponse.json({
    ok: true,
    allocatedTeam: registration.allocatedTeam,
    verified: registration.verified,
  });
}

export async function DELETE(request) {
  if (!(await requireAuth())) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  const { id } = await request.json();
  if (!id) {
    return NextResponse.json({ error: "Missing id." }, { status: 400 });
  }

  await connectToDatabase();
  const registration = await Registration.findByIdAndDelete(id).lean();

  if (registration) {
    await Promise.all([
      deleteFileFromR2(registration.profilePicture),
      deleteFileFromR2(registration.cnicFront),
      deleteFileFromR2(registration.cnicBack),
      deleteFileFromR2(registration.feeReceipt),
      Team.updateMany({ captain: registration._id }, { captain: null }),
    ]);
  }

  return NextResponse.json({ ok: true });
}

export const GET = withRouteTiming("GET /api/admin/registrations", handleGet);
