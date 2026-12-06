import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import Match from "@/models/Match";
import { INTERRUPTION_REASONS } from "@/lib/matches";
import { afterWrite, getScoringSession, jsonError, loadWriteContext } from "@/lib/scoringServer";

export const dynamic = "force-dynamic";

// Stops or resumes play during a live match (rain, bad light...). The stream
// overlay and the website show the stoppage until play resumes.
//   { matchId, reason: "rain" | "bad_light" | "other", note? }  stop play
//   { matchId, reason: null }                                    resume play
export async function POST(request) {
  const session = await getScoringSession();
  const body = await request.json().catch(() => ({}));
  await connectToDatabase();

  const ctx = await loadWriteContext(session, body.matchId);
  if (ctx.error) return jsonError(ctx.error, ctx.status);

  let interruption;
  if (body.reason === null || body.reason === "") {
    interruption = { reason: "", note: "", since: null };
  } else if (INTERRUPTION_REASONS.includes(body.reason)) {
    interruption = { reason: body.reason, note: String(body.note || "").trim().slice(0, 80), since: new Date() };
  } else {
    return jsonError("Choose rain, bad light or other.");
  }

  await Match.updateOne({ _id: ctx.match._id }, { $set: { interruption } });
  return NextResponse.json({ ok: true, ...(await afterWrite(ctx.match._id)) });
}
