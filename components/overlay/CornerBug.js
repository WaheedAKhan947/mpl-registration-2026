/* eslint-disable @next/next/no-img-element -- plain <img> renders identically
   inside OBS / PRISM web sources. */

// The broadcast "bug": MPL logo and a LIVE tag in a corner of the screen.
// Top-left by default, with LIVE under the MPL panel; bottom-left when the
// score bar is at the top, so the two never collide. Sizes are canvas pixels.

// How far below the top safe margin the badge sits.
export const BUG_DROP = 14;
// Height of the badge (crest + MPL, season line, LIVE tag): full screens start below it.
export const BUG_HEIGHT = BUG_DROP + 136;

const TEXT_SHADOW = { textShadow: "0 2px 8px rgba(0,0,0,0.9), 0 0 2px rgba(0,0,0,0.9)" };

export default function CornerBug({ match, params, live = true }) {
  const marginX = params.width * 0.05;
  const marginY = params.height * 0.05;
  const atBottom = params.position === "top";

  return (
    <div
      className={`absolute flex flex-col items-start gap-2.5 ${atBottom ? "ovl-enter-bottom" : "ovl-enter-top"}`}
      style={{ left: marginX, ...(atBottom ? { bottom: marginY } : { top: marginY + BUG_DROP }) }}
    >
      {/* No box behind it: a soft shadow keeps it readable on the picture.
          Crest + MPL, then season and match below, then LIVE. */}
      <div className="flex items-center gap-3">
        <img src="/logo.png" alt="" width={64} height={64} className="h-[64px] w-[64px] object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.6)]" />
        <div
          className="bg-gradient-to-r from-[#e8352e] via-[#f58a1f] to-[#f4b63d] bg-clip-text font-display text-[38px] leading-none tracking-[0.1em] text-transparent drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]"
        >
          MPL
        </div>
      </div>
      <div className="font-display text-[17px] leading-none tracking-[0.14em] text-[#f4b63d]" style={TEXT_SHADOW}>
        SEASON 2026{match?.matchNumber ? ` · MATCH ${match.matchNumber}` : ""}
      </div>
      {live ? (
        <span className="flex items-center gap-2 rounded-lg bg-[#d83b31] px-3 py-1.5 font-display text-[20px] leading-none tracking-[0.12em] text-white shadow-[0_10px_26px_rgba(0,0,0,0.5)]">
          <span className="ovl-live-dot h-[11px] w-[11px] rounded-full bg-white" />
          LIVE
        </span>
      ) : null}
    </div>
  );
}
