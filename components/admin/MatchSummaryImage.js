"use client";

/* eslint-disable @next/next/no-img-element -- html-to-image captures plain <img>. */

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { teamLogo } from "@/lib/matches";
import { teamStyle } from "@/lib/overlay/teams";

// "Download match summary": a 1080x1920 result graphic for social media,
// built from the match's ball-by-ball scorecard (GET /api/matches/[id]/scorecard).
// Shown to owners, admins and scorers once a match is finished.

const W = 1080;
const H = 1920;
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

function TeamBlock({ team, logo, winner }) {
  const style = teamStyle(team.name);
  const inn = team.innings;
  return (
    <div style={{ width: 380, display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
      <div
        style={{
          width: 196,
          height: 196,
          borderRadius: "50%",
          display: "grid",
          placeItems: "center",
          background: "radial-gradient(circle, rgba(0,0,0,0.85) 55%, rgba(0,0,0,0.6) 100%)",
          boxShadow: `0 0 0 8px ${style.color}, 0 0 60px 10px ${style.color}99`,
        }}
      >
        {logo ? <img src={logo} alt="" width={160} height={160} style={{ width: 160, height: 160, objectFit: "contain" }} /> : null}
      </div>
      <div className="font-display" style={{ marginTop: 10, fontSize: 42, letterSpacing: "0.04em", color: winner ? GOLD : "#fff", textAlign: "center", lineHeight: 1.05 }}>
        {team.name.toUpperCase()}
      </div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
        <span className="font-display" style={{ fontSize: 68, lineHeight: 1, color: "#fff" }}>
          {inn ? `${inn.runs}/${inn.wickets}` : "–"}
        </span>
        {inn ? <span style={{ fontSize: 28, fontWeight: 800, color: "rgba(255,255,255,0.75)" }}>({cleanOvers(inn.overs)} ov)</span> : null}
      </div>
      {winner ? (
        <span style={{ marginTop: 2, background: GOLD, color: "#1b1405", fontWeight: 900, fontSize: 20, letterSpacing: "0.16em", padding: "6px 18px", borderRadius: 999 }}>
          WINNER
        </span>
      ) : (
        <span style={{ height: 34 }} />
      )}
    </div>
  );
}

function InningsCard({ inn }) {
  const bat = teamStyle(inn.battingTeam);
  const bowl = teamStyle(inn.bowlingTeam);
  const batters = topBatters(inn);
  const bowlers = topBowlers(inn);
  const rows = Math.max(batters.length, bowlers.length, 1);
  const label = { fontSize: 19, fontWeight: 900, letterSpacing: "0.16em", color: GOLD };
  return (
    <div style={{ borderRadius: 22, overflow: "hidden", background: "rgba(6,20,14,0.72)", border: "2px solid rgba(255,255,255,0.08)" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "12px 28px",
          background: `linear-gradient(90deg, ${bat.color} 0%, ${bat.color}cc 35%, rgba(6,20,14,0) 75%)`,
        }}
      >
        <span className="font-display" style={{ fontSize: 36, letterSpacing: "0.05em", color: "#fff" }}>
          {bat.label} INNINGS
        </span>
        <span style={{ fontSize: 24, fontWeight: 900, letterSpacing: "0.06em", color: "#fff" }}>
          {inn.runs}/{inn.wickets} · {cleanOvers(inn.overs)} OV
        </span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr" }}>
        {[
          { title: "BATTING", right: "R (B)", list: batters, render: (b) => [`${b.runs}${b.out ? "" : "*"}`, `(${b.balls})`] },
          { title: `${bowl.label} BOWLING`, right: "W/R (O)", list: bowlers, render: (b) => [`${b.wickets}/${b.runs}`, `(${String(b.overs).replace(/\.0$/, "")})`] },
        ].map((col, c) => (
          <div key={col.title} style={{ padding: "10px 28px 12px", borderLeft: c ? "2px solid rgba(255,255,255,0.08)" : "none" }}>
            <div style={{ display: "flex", justifyContent: "space-between", ...label }}>
              <span>{col.title}</span>
              <span>{col.right}</span>
            </div>
            {Array.from({ length: rows }).map((_, i) => {
              const item = col.list[i];
              const [main, sub] = item ? col.render(item) : ["", ""];
              return (
                <div
                  key={i}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "baseline",
                    padding: "8px 0",
                    borderTop: i ? "1px solid rgba(255,255,255,0.08)" : "none",
                    fontSize: 27,
                    fontWeight: 800,
                    color: "#fff",
                    minHeight: 32,
                  }}
                >
                  <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 300 }}>{item ? titleCase(item.name) : ""}</span>
                  {item ? (
                    <span style={{ whiteSpace: "nowrap" }}>
                      <span style={{ color: i === 0 ? GOLD : "#fff", fontWeight: 900 }}>{main}</span>{" "}
                      <span style={{ fontSize: 22, color: "rgba(255,255,255,0.6)" }}>{sub}</span>
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function Highlight({ tag, label, children }) {
  return (
    <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 18, padding: "14px 22px", borderRadius: 18, background: "rgba(6,20,14,0.72)", border: `2px solid ${GOLD}55` }}>
      <span style={{ width: 60, height: 60, borderRadius: "50%", background: GOLD, color: "#1b1405", display: "grid", placeItems: "center", fontWeight: 900, fontSize: 22, flexShrink: 0 }}>{tag}</span>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 17, fontWeight: 900, letterSpacing: "0.16em", color: GOLD }}>{label}</div>
        <div style={{ fontSize: 26, fontWeight: 800, color: "#fff", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{children}</div>
      </div>
    </div>
  );
}

export function SummaryGraphic({ summary, images }) {
  const { teams, innings, topScorer, bestBowler } = summary;
  return (
    <div
      style={{
        width: W,
        height: H,
        position: "relative",
        overflow: "hidden",
        color: "#fff",
        fontFamily: "inherit",
        background: "radial-gradient(ellipse at 50% 30%, #12683c 0%, #0b4a2b 45%, #062b19 100%)",
      }}
    >
      {/* Stadium light beams and lamps. */}
      <div style={{ position: "absolute", inset: 0, background: "linear-gradient(115deg, rgba(255,255,255,0.13) 0%, rgba(255,255,255,0) 30%), linear-gradient(245deg, rgba(255,255,255,0.13) 0%, rgba(255,255,255,0) 30%)" }} />
      {[70, W - 70].map((x) => (
        <span key={x} style={{ position: "absolute", top: 22, left: x - 14, width: 28, height: 28, borderRadius: "50%", background: "#fff", boxShadow: "0 0 40px 14px rgba(255,255,255,0.55)" }} />
      ))}
      <div style={{ position: "absolute", inset: 18, border: `2px solid ${GOLD}55`, borderRadius: 28 }} />

      <div style={{ position: "relative", padding: "70px 60px 0", display: "flex", flexDirection: "column", height: "100%", boxSizing: "border-box" }}>
        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 26 }}>
          {images.crest ? <img src={images.crest} alt="" width={110} height={110} style={{ width: 110, height: 110, objectFit: "contain" }} /> : null}
          <div>
            <div className="font-display" style={{ fontSize: 56, letterSpacing: "0.04em", lineHeight: 1 }}>
              MANERI PREMIER LEAGUE
            </div>
            <div style={{ display: "inline-block", marginTop: 12, background: GOLD, color: "#1b1405", fontWeight: 900, fontSize: 24, letterSpacing: "0.14em", padding: "8px 22px", borderRadius: 999 }}>
              {[SEASON.toUpperCase(), summary.matchNumber ? `MATCH ${summary.matchNumber}` : "", summary.format].filter(Boolean).join(" · ")}
            </div>
          </div>
        </div>

        {/* Teams */}
        <div style={{ marginTop: 44, display: "flex", alignItems: "flex-start", justifyContent: "space-between" }}>
          <TeamBlock team={teams[0]} logo={images[teams[0].name]} winner={summary.winner === teams[0].name} />
          <div style={{ marginTop: 50, width: 110, height: 110, borderRadius: "50%", background: `radial-gradient(circle, #ffd56b, ${GOLD})`, display: "grid", placeItems: "center", boxShadow: `0 0 40px ${GOLD}88` }}>
            <span className="font-display" style={{ fontSize: 54, color: "#1b1405", fontStyle: "italic" }}>
              VS
            </span>
          </div>
          <TeamBlock team={teams[1]} logo={images[teams[1].name]} winner={summary.winner === teams[1].name} />
        </div>

        {/* Ribbon */}
        <div style={{ marginTop: 26, display: "flex", justifyContent: "center" }}>
          <div
            className="font-display"
            style={{
              width: "100%",
              textAlign: "center",
              padding: "12px 0",
              fontSize: 46,
              letterSpacing: "0.12em",
              background: "linear-gradient(90deg, rgba(200,30,30,0) 0%, #c8201e 18%, #e8352e 50%, #c8201e 82%, rgba(200,30,30,0) 100%)",
            }}
          >
            MATCH SUMMARY
          </div>
        </div>

        {/* Innings */}
        <div style={{ marginTop: 26, display: "flex", flexDirection: "column", gap: 22 }}>
          {innings.map((inn) => (
            <InningsCard key={inn.number} inn={inn} />
          ))}
        </div>

        {/* Highlights */}
        <div style={{ marginTop: 22, display: "flex", gap: 24 }}>
          {topScorer ? (
            <Highlight tag="TS" label="TOP SCORER">
              {titleCase(topScorer.name)} {topScorer.runs}
              <span style={{ fontSize: 22, color: "rgba(255,255,255,0.65)" }}>
                {" "}({topScorer.balls}){topScorer.sixes ? ` · ${topScorer.sixes} six${topScorer.sixes === 1 ? "" : "es"}` : ""}
              </span>
            </Highlight>
          ) : null}
          {bestBowler ? (
            <Highlight tag="BB" label="BEST BOWLING">
              {titleCase(bestBowler.name)} {bestBowler.wickets}/{bestBowler.runs}
              <span style={{ fontSize: 22, color: "rgba(255,255,255,0.65)" }}>
                {" "}({String(bestBowler.overs).replace(/\.0$/, "")} {bestBowler.overs === "1.0" ? "over" : "overs"})
              </span>
            </Highlight>
          ) : null}
        </div>

        {/* Result */}
        <div style={{ marginTop: "auto", marginBottom: 46 }}>
          <div
            style={{
              clipPath: "polygon(4% 0, 96% 0, 100% 50%, 96% 100%, 4% 100%, 0 50%)",
              background: "linear-gradient(180deg, #ffd56b 0%, #f4b63d 55%, #d99a1f 100%)",
              color: "#1b1405",
              textAlign: "center",
              padding: "24px 60px",
            }}
          >
            <div className="font-display" style={{ fontSize: summary.headline.length > 34 ? 42 : summary.headline.length > 24 ? 50 : 60, letterSpacing: "0.03em", lineHeight: 1.05 }}>
              {summary.headline.toUpperCase()}
            </div>
            {summary.subline ? (
              <div style={{ marginTop: 10, fontSize: 24, fontWeight: 900, letterSpacing: "0.2em" }}>{summary.subline.toUpperCase()}</div>
            ) : null}
          </div>
          <div style={{ marginTop: 24, textAlign: "center", fontSize: 26, fontWeight: 900, letterSpacing: "0.18em", color: GOLD }}>
            MPLSWABI.COM <span style={{ color: "#fff" }}>· #MPLSEASON2</span>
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
      const res = await fetch(`/api/matches/${matchId}/scorecard`, { cache: "no-store" });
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
      const dataUrl = await toPng(ref.current, { width: W, height: H, pixelRatio: 1 });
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
