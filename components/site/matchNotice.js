import { formatMatchDate } from "@/lib/matches";

// One line about a match's schedule or a stoppage, for the public site:
//   "Rain delay · Resuming 4:30 PM", "Postponed: Rain", "Rescheduled from Sat 21 Nov".
// Returns "" when there is nothing to say. `t` is the site translator.
export function matchNotice(match, t) {
  if (!match) return "";
  const stop = match.interruption;
  if (stop && stop.reason && match.status !== "completed" && match.status !== "abandoned") {
    const key = { rain: "scorecard.rainDelay", bad_light: "scorecard.badLight" }[stop.reason] || "scorecard.playStopped";
    return [t(key), stop.note].filter(Boolean).join(" · ");
  }
  if (match.status === "postponed") {
    return match.statusNote ? t("scorecard.postponedBecause", { reason: match.statusNote }) : t("scorecard.statusPostponed");
  }
  if (match.status === "abandoned" && match.statusNote && !match.result) {
    return `${t("scorecard.statusAbandoned")}: ${match.statusNote}`;
  }
  if (match.rescheduledFrom && match.status === "upcoming") {
    return t("scorecard.rescheduledFrom", { date: formatMatchDate(match.rescheduledFrom) });
  }
  return "";
}
