"use client";

/* eslint-disable @next/next/no-img-element -- html-to-image captures plain <img>. */

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { teamLogo } from "@/lib/matches";
import { teamStyle } from "@/lib/overlay/teams";

// "Download match summary": a landscape (16:9) result graphic for social media,
// built from the match's ball-by-ball scorecard (GET /api/matches/[id]/scorecard).
// Shown to owners, admins and scorers once a match is finished.
// Laid out at 1280x720 and exported at 1.5x, so the PNG is 1920x1080.

const W = 1280;
const H = 720;
const EXPORT_SCALE = 1.5;
const GOLD = "#f4b63d";
const SEASON = "Season 2";

async function toDataUrl(url) {
  const res = await fetch(url, { cache: "force-cache" });
  if (!res.ok) throw new Error("Could not load image.");
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Could not read image."));
    reader.readAsDataURL(blob);
  });
}

function waitForImages(node) {
  return Promise.all(
    Array.from(node.querySelectorAll("img")).map((img) =>
      img.complete ? Promise.resolve() : new Promise((resolve) => {
        img.addEventListener("load", resolve, { once: true });
        img.addEventListener("error", resolve, { once: true });
      })
    )
  );
}

// "AFRAB seyab" -> "Afrab Seyab"
function titleCase(name = "") {
  return name
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ");
}

function cleanOvers(overs) {
  return String(overs || "0");
}

function topBatters(inn, n = 3) {
  return [...(inn?.batting || [])]
    .filter((b) => b.balls > 0 || b.runs > 0)
    .sort((a, b) => b.runs - a.runs || a.balls - b.balls)
    .slice(0, n);
}

function topBowlers(inn, n = 3) {
  return [...(inn?.bowling || [])]
    .filter((b) => b.overs !== "0.0" || b.runs > 0)
    .sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)
    .slice(0, n);
}

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : word.endsWith("x") ? "es" : "s"}`;

// The player-of-the-match pill. Uses the admin's pick (and their performance
// text when given, e.g. "61 (28) · 7 sixes · 1 catch"); otherwise falls back
// to the top scorer, labelled as such.
function starOf(match, batters, bowlers, topScorer) {
  const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const picked = (match.manOfTheMatch?.name || "").trim();
  const name = picked || topScorer?.name || "";
  if (!name) return null;

  let detail = picked ? (match.manOfTheMatch?.performance || "").trim() : "";
  if (!detail) {
    const bat = batters.find((b) => same(b.name, name));
    const bowl = bowlers.find((b) => same(b.name, name) && b.wickets > 0);
    detail = [
      bat && (bat.balls > 0 || bat.runs > 0) ? `${bat.runs}${bat.out ? "" : "*"} (${bat.balls})` : "",
      bat?.sixes ? plural(bat.sixes, "six") : "",
      bowl ? `${bowl.wickets}/${bowl.runs}` : "",
    ].filter(Boolean).join(" · ");
  }
  return { label: picked ? "PLAYER OF THE MATCH" : "TOP SCORER", name, detail };
}

// Everything the graphic shows, from the scorecard.
export function summaryFromScorecard(card) {
  const { match, situation } = card;
  const innings = (card.innings || []).filter((i) => i.number <= 2);
  const scoreOf = (team) => innings.find((i) => i.battingTeam === team) || null;
  const allBatters = innings.flatMap((i) => i.batting || []);
  const allBowlers = innings.flatMap((i) => i.bowling || []);
  const topScorer = [...allBatters].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0] || null;
  const bestBowler = [...allBowlers].filter((b) => b.overs !== "0.0").sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0] || null;

  let headline = "MATCH FINISHED";
  let subline = "";
  if (situation?.outcome === "win") {
    headline = `${situation.winner} won by ${situation.margin} ${situation.marginType === "runs" ? (situation.margin === 1 ? "run" : "runs") : situation.margin === 1 ? "wicket" : "wickets"}`;
    if (situation.marginType === "wickets" && situation.ballsLeft > 0) {
      subline = `with ${situation.ballsLeft} ${situation.ballsLeft === 1 ? "ball" : "balls"} to spare`;
    }
    if (situation.revised) subline = [subline, "revised target (DLS)"].filter(Boolean).join(" · ");
  } else if (situation?.outcome === "tie") {
    headline = "Match tied";
  } else if (situation?.outcome === "no_result") {
    headline = "No result";
    subline = match.statusNote ? match.statusNote : "";
  } else if (match.result) {
    headline = match.result;
  }

  return {
    star: starOf(match, allBatters, allBowlers, topScorer),
    matchNumber: match.matchNumber,
    format: match.overs ? `T${match.overs}` : "",
    teams: [match.teamA, match.teamB].map((name) => ({ name, innings: scoreOf(name) })),
    winner: situation?.outcome === "win" ? situation.winner : "",
    innings,
    topScorer,
    bestBowler,
    headline,
    subline,
  };
}

function Logo({ src, color, size = 104 }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: "50%",
        display: "grid",
        placeItems: "center",
        background: "radial-gradient(circle, rgba(0,0,0,0.9) 55%, rgba(0,0,0,0.65) 100%)",
        boxShadow: `0 0 0 5px ${color}, 0 0 34px 6px ${color}99`,
      }}
    >
      {src ? <img src={src} alt="" width={size - 18} height={size - 18} style={{ width: size - 18, height: size - 18, objectFit: "contain" }} /> : null}
    </div>
  );
}

// Name and score beside the logo; the right-hand team is mirrored.
function TeamHeader({ team, logo, winner, align }) {
  const style = teamStyle(team.name);
  const inn = team.innings;
  const right = align === "right";
  return (
    <div style={{ display: "flex", flexDirection: right ? "row-reverse" : "row", alignItems: "center", gap: 18 }}>
      <Logo src={logo} color={style.color} />
      <div style={{ display: "flex", flexDirection: "column", alignItems: right ? "flex-end" : "flex-start", minWidth: 0 }}>
        <div
          className="font-display"
          style={{ fontSize: 34, letterSpacing: "0.03em", lineHeight: 1, color: winner ? GOLD : "#fff", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 400 }}
        >
          {team.name.toUpperCase()}
        </div>
        <div style={{ marginTop: 4, display: "flex", flexDirection: right ? "row-reverse" : "row", alignItems: "baseline", gap: 10 }}>
          <span className="font-display" style={{ fontSize: 60, lineHeight: 1, color: "#fff" }}>
            {inn ? `${inn.runs}/${inn.wickets}` : "–"}
          </span>
          {inn ? <span style={{ fontSize: 19, fontWeight: 800, color: "rgba(255,255,255,0.75)" }}>({cleanOvers(inn.overs)} ov)</span> : null}
          {winner ? (
            <span style={{ alignSelf: "center", background: GOLD, color: "#1b1405", fontWeight: 900, fontSize: 12, letterSpacing: "0.16em", padding: "4px 12px", borderRadius: 999 }}>
              WINNER
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function SectionBar({ title, right, color }) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        padding: "7px 16px",
        fontSize: 11,
        fontWeight: 900,
        letterSpacing: "0.18em",
        color: "rgba(255,255,255,0.9)",
        background: `linear-gradient(90deg, ${color} 0%, ${color}66 45%, ${color}cc 100%)`,
      }}
    >
      <span>{title}</span>
      <span>{right}</span>
    </div>
  );
}

function StatRows({ list, render }) {
  const rows = Math.max(list.length, 3);
  return Array.from({ length: rows }).map((_, i) => {
    const item = list[i];
    const [main, sub] = item ? render(item) : ["", ""];
    return (
      <div
        key={i}
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          padding: "0 16px",
          height: 35,
          lineHeight: "35px",
          borderTop: i ? "1px solid rgba(255,255,255,0.08)" : "none",
          fontSize: 17,
          fontWeight: 800,
          color: "#fff",
        }}
      >
        <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 360 }}>{item ? titleCase(item.name) : ""}</span>
        {item ? (
          <span style={{ whiteSpace: "nowrap" }}>
            <span style={{ color: i === 0 ? GOLD : "#fff", fontWeight: 900 }}>{main}</span>{" "}
            <span style={{ fontSize: 14, color: "rgba(255,255,255,0.6)" }}>{sub}</span>
          </span>
        ) : null}
      </div>
    );
  });
}

// One team's panel: its top batters, then its top bowlers.
function TeamPanel({ team, innings }) {
  const style = teamStyle(team.name);
  const batting = innings.find((i) => i.battingTeam === team.name);
  const bowling = innings.find((i) => i.bowlingTeam === team.name);
  return (
    <div style={{ flex: 1, borderRadius: 12, overflow: "hidden", background: "rgba(6,20,14,0.72)", border: "1px solid rgba(255,255,255,0.1)" }}>
      <SectionBar title="BATTING" right="R (B)" color={style.color} />
      <StatRows list={topBatters(batting)} render={(b) => [`${b.runs}${b.out ? "" : "*"}`, `(${b.balls})`]} />
      <SectionBar title="BOWLING" right="W/R (O)" color={style.color} />
      <StatRows list={topBowlers(bowling)} render={(b) => [`${b.wickets}/${b.runs}`, `(${String(b.overs).replace(/\.0$/, "")})`]} />
    </div>
  );
}

export function SummaryGraphic({ summary, images }) {
  const { teams, innings, star } = summary;
  return (
    <div
      style={{
        width: W,
        height: H,
        position: "relative",
        overflow: "hidden",
        color: "#fff",
        fontFamily: "inherit",
        background: "radial-gradient(ellipse at 50% 35%, #12683c 0%, #0b4a2b 50%, #062b19 100%)",
      }}
    >
      {/* Stadium light beams and lamps. */}
      <div style={{ position: "absolute", inset: 0, background: "linear-gradient(120deg, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0) 32%), linear-gradient(240deg, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0) 32%)" }} />
      {[60, W - 60].map((x) => (
        <span key={x} style={{ position: "absolute", top: 14, left: x - 6, width: 12, height: 12, borderRadius: "50%", background: "#fff", boxShadow: "0 0 26px 10px rgba(255,255,255,0.55)" }} />
      ))}
      <div style={{ position: "absolute", inset: 12, border: `1px solid ${GOLD}55`, borderRadius: 18 }} />

      <div style={{ position: "relative", padding: "24px 46px 0", display: "flex", flexDirection: "column", height: "100%", boxSizing: "border-box" }}>
        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 16 }}>
          {images.crest ? <img src={images.crest} alt="" width={64} height={64} style={{ width: 64, height: 64, objectFit: "contain" }} /> : null}
          <div>
            <div className="font-display" style={{ fontSize: 36, letterSpacing: "0.03em", lineHeight: 1 }}>
              MANERI PREMIER LEAGUE · MATCH SUMMARY
            </div>
            <div style={{ display: "inline-block", marginTop: 6, background: GOLD, color: "#1b1405", fontWeight: 900, fontSize: 13, letterSpacing: "0.14em", padding: "4px 14px", borderRadius: 999 }}>
              {[SEASON.toUpperCase(), summary.matchNumber ? `MATCH ${summary.matchNumber}` : "", summary.format].filter(Boolean).join(" · ")}
            </div>
          </div>
        </div>

        {/* Teams */}
        <div style={{ marginTop: 18, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <TeamHeader team={teams[0]} logo={images[teams[0].name]} winner={summary.winner === teams[0].name} align="left" />
          <TeamHeader team={teams[1]} logo={images[teams[1].name]} winner={summary.winner === teams[1].name} align="right" />
        </div>

        {/* Panels with the VS badge between them */}
        <div style={{ marginTop: 16, position: "relative", display: "flex", gap: 96 }}>
          <TeamPanel team={teams[0]} innings={innings} />
          <TeamPanel team={teams[1]} innings={innings} />
          <div
            style={{
              position: "absolute",
              left: "50%",
              top: 20,
              transform: "translateX(-50%)",
              width: 80,
              height: 80,
              borderRadius: "50%",
              background: `radial-gradient(circle, #ffd56b, ${GOLD})`,
              display: "grid",
              placeItems: "center",
              boxShadow: `0 0 30px ${GOLD}88`,
            }}
          >
            <span className="font-display" style={{ fontSize: 38, color: "#1b1405", fontStyle: "italic" }}>
              VS
            </span>
          </div>
        </div>

        {/* Player of the match (or top scorer when none was picked) */}
        {star ? (
          <div style={{ marginTop: 14, display: "flex", justifyContent: "center" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "8px 26px 8px 10px", borderRadius: 999, background: "rgba(6,20,14,0.75)", border: `2px solid ${GOLD}99` }}>
              <span style={{ width: 38, height: 38, borderRadius: "50%", background: GOLD, color: "#1b1405", display: "grid", placeItems: "center", fontSize: 20, fontWeight: 900 }}>★</span>
              <div>
                <div style={{ fontSize: 10, fontWeight: 900, letterSpacing: "0.18em", color: GOLD }}>{star.label}</div>
                <div style={{ fontSize: 19, fontWeight: 900, color: "#fff", whiteSpace: "nowrap" }}>
                  {titleCase(star.name)}
                  {star.detail ? <span style={{ fontSize: 15, fontWeight: 700, color: "rgba(255,255,255,0.75)" }}> {star.detail}</span> : null}
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {/* Result */}
        <div style={{ marginTop: "auto", marginBottom: 20 }}>
          <div style={{ display: "flex", justifyContent: "center" }}>
            <div
              style={{
                width: 800,
                clipPath: "polygon(4% 0, 96% 0, 100% 50%, 96% 100%, 4% 100%, 0 50%)",
                background: "linear-gradient(180deg, #ffd56b 0%, #f4b63d 55%, #d99a1f 100%)",
                color: "#1b1405",
                textAlign: "center",
                padding: "14px 60px",
              }}
            >
              <div className="font-display" style={{ fontSize: summary.headline.length > 34 ? 30 : 38, letterSpacing: "0.03em", lineHeight: 1.05 }}>
                {summary.headline.toUpperCase()}
              </div>
              {summary.subline ? (
                <div style={{ marginTop: 6, fontSize: 13, fontWeight: 900, letterSpacing: "0.2em" }}>{summary.subline.toUpperCase()}</div>
              ) : null}
            </div>
          </div>
          <div style={{ marginTop: 12, textAlign: "center", fontSize: 14, fontWeight: 900, letterSpacing: "0.18em", color: GOLD }}>
            MPLSWABI.COM <span style={{ color: "#fff" }}>· #MPLSeason2</span>
          </div>
        </div>
      </div>
    </div>
  );
}

// The button. `matchId` must be a finished, ball-by-ball scored match.
export default function MatchSummaryButton({ matchId, matchNumber, className = "" }) {
  const ref = useRef(null);
  const [graphic, setGraphic] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function download() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/matches/${matchId}/scorecard?t=${Date.now()}`, { cache: "no-store" });
      const card = await res.json();
      if (!res.ok) throw new Error(card.error || "Could not load the scorecard.");
      const summary = summaryFromScorecard(card);
      const images = { crest: await toDataUrl("/logo.png").catch(() => null) };
      for (const t of summary.teams) {
        const src = teamLogo(t.name);
        if (src) images[t.name] = await toDataUrl(src).catch(() => null);
      }
      flushSync(() => setGraphic({ summary, images }));
      await waitForImages(ref.current);
      const { toPng } = await import("html-to-image");
      const dataUrl = await toPng(ref.current, { width: W, height: H, pixelRatio: EXPORT_SCALE });
      const link = document.createElement("a");
      link.href = dataUrl;
      link.download = `mpl-match-${matchNumber || summary.matchNumber || "summary"}-result.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      setError(err?.message || "Could not create the image.");
    } finally {
      setGraphic(null);
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={download}
        disabled={busy}
        className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-gold px-4 text-sm font-extrabold text-navy-dark transition hover:bg-[#e8a827] disabled:opacity-60 ${className}`}
        data-summary-download
      >
        {busy ? "Creating image..." : "Download match summary"}
      </button>
      {error ? <p className="mt-1 text-xs font-semibold text-brand-red">{error}</p> : null}
      {graphic ? (
        <div aria-hidden="true" style={{ position: "fixed", left: -30000, top: 0, pointerEvents: "none" }}>
          <div ref={ref}>
            <SummaryGraphic {...graphic} />
          </div>
        </div>
      ) : null}
    </>
  );
}
