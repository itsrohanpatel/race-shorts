import React, { useMemo } from "react";
import { loadFont } from "@remotion/google-fonts/Montserrat";
import { interpolate } from "remotion";
import type { HudState, StoryBeatId, WordTiming } from "./types";

const { fontFamily } = loadFont("normal", {
  weights: ["700", "900"],
  subsets: ["latin"],
});

export interface CaptionChunk {
  text: string;
  start: number;
  end: number;
  emphasis: boolean;
}

const EMPHASIS_WORDS = new Set([
  "YOU",
  "SEE",
  "ZERO",
  "FAST",
  "PHYSICS",
  "LOOP",
  "CRASH",
  "GONE",
  "NO",
  "WAIT",
  "LAUGHED",
  "TRACTOR",
  "HYPERCAR",
  "DOWNFORCE",
  "GRIP",
  "WIN",
  "WON",
]);

/**
 * Groups word-level timestamps into crisp 1-2 word chunks for Shorts readability.
 */
export function buildCaptionChunks(words: WordTiming[]): CaptionChunk[] {
  const chunks: CaptionChunk[] = [];
  let i = 0;
  while (i < words.length) {
    const cur = words[i];
    const next = words[i + 1];
    const curClean = cur.word.trim();
    const nextClean = next ? next.word.trim() : "";

    const shouldPair =
      Boolean(next) &&
      curClean.length + nextClean.length <= 11 &&
      !/[.!?,;:]$/.test(curClean) &&
      next!.start - cur.end <= 0.14;

    if (shouldPair && next) {
      const combined = `${curClean} ${nextClean}`;
      const upper = combined.toUpperCase().replace(/[^A-Z\s]/g, "");
      const emphasis = upper
        .split(/\s+/)
        .some((w) => EMPHASIS_WORDS.has(w));
      chunks.push({
        text: combined,
        start: cur.start,
        end: next.end,
        emphasis,
      });
      i += 2;
    } else {
      const upper = curClean.toUpperCase().replace(/[^A-Z]/g, "");
      chunks.push({
        text: curClean,
        start: cur.start,
        end: cur.end,
        emphasis: EMPHASIS_WORDS.has(upper),
      });
      i += 1;
    }
  }
  return chunks;
}

export interface RaceHudProps {
  timeSec: number;
  fps: number;
  beat: StoryBeatId;
  hud: HudState;
  words: WordTiming[];
  countdownStage: number;
}

export const RaceHud: React.FC<RaceHudProps> = ({
  timeSec,
  beat,
  hud,
  words,
  countdownStage,
}) => {
  const chunks = useMemo(() => buildCaptionChunks(words), [words]);

  const activeChunk = useMemo(() => {
    for (let i = 0; i < chunks.length; i++) {
      const c = chunks[i];
      if (timeSec >= c.start && timeSec <= c.end + 0.04) {
        return c;
      }
    }
    return null;
  }, [chunks, timeSec]);

  const captionPop = activeChunk
    ? interpolate(timeSec - activeChunk.start, [0, 0.08], [0.84, 1.0], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      })
    : 1;

  const isPivotOrPayoff = beat === "pivot" || beat === "payoff";
  const rivalStatus =
    hud.rivalStatus ?? (hud.rivalPos <= 0 ? "DNF" : "P1");
  const rivalWrecked = rivalStatus === "DNF";
  const rivalStalled = rivalStatus === "STALLED";

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        fontFamily,
        userSelect: "none",
      }}
    >
      {/* Top Non-Blocking Race HUD Bar */}
      <div
        style={{
          position: "absolute",
          top: 96,
          left: 56,
          right: 56,
          display: "flex",
          justifyContent: hud.hideUnderdogPill ? "flex-end" : "space-between",
          alignItems: "center",
          gap: 16,
        }}
      >
        {/* Left: Lap + Underdog Telemetry (hidden on Rival-only final shot) */}
        {!hud.hideUnderdogPill ? (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 14,
              background: "rgba(24, 16, 32, 0.78)",
              border: "2.5px solid rgba(255, 255, 255, 0.22)",
              borderRadius: 18,
              padding: "12px 20px",
              boxShadow: "0 8px 24px rgba(10, 6, 16, 0.35)",
            }}
          >
            <div
              style={{
                background: "#ff9f1c",
                color: "#1b1024",
                fontWeight: 900,
                fontSize: 28,
                padding: "4px 12px",
                borderRadius: 10,
                letterSpacing: "0.04em",
              }}
            >
              LAP {hud.lap}/{hud.totalLaps}
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span
                style={{
                  color: "#fff8ee",
                  fontWeight: 900,
                  fontSize: 26,
                  lineHeight: 1.05,
                }}
              >
                P{hud.underdogPos} · {Math.round(hud.underdogSpeedKmh)} KM/H
              </span>
              {hud.badgeText ? (
                <span
                  style={{
                    color: isPivotOrPayoff ? "#ffd08a" : "#9bd1ff",
                    fontWeight: 700,
                    fontSize: 20,
                    letterSpacing: "0.05em",
                    marginTop: 2,
                  }}
                >
                  {hud.badgeText}
                </span>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* Right: Rival Status Badge */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            background: rivalWrecked
              ? "rgba(176, 36, 48, 0.88)"
              : rivalStalled
                ? "rgba(180, 114, 24, 0.88)"
                : "rgba(24, 16, 32, 0.78)",
            border: "2.5px solid rgba(255, 255, 255, 0.22)",
            borderRadius: 18,
            padding: "12px 18px",
            boxShadow: "0 8px 24px rgba(10, 6, 16, 0.35)",
          }}
        >
          <span
            style={{
              color: rivalWrecked
                ? "#ffe2e2"
                : rivalStalled
                  ? "#fff4d6"
                  : "#ff6b6b",
              fontWeight: 900,
              fontSize: 26,
            }}
          >
            {rivalWrecked
              ? "RIVAL DNF"
              : rivalStalled
                ? "STALLED"
                : `RIVAL P${hud.rivalPos}`}
          </span>
        </div>
      </div>

      {/* Countdown Overlay Badge (Start Grid) */}
      {countdownStage >= 1 && countdownStage <= 4 ? (
        <div
          style={{
            position: "absolute",
            top: 230,
            left: 0,
            right: 0,
            display: "flex",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              background:
                countdownStage === 4
                  ? "rgba(44, 198, 92, 0.92)"
                  : "rgba(24, 16, 32, 0.84)",
              color: "#ffffff",
              fontWeight: 900,
              fontSize: 74,
              padding: "10px 38px",
              borderRadius: 24,
              border: "4px solid #ffffff",
              boxShadow: "0 12px 32px rgba(0,0,0,0.45)",
              letterSpacing: "0.06em",
            }}
          >
            {countdownStage === 4 ? "GO!" : String(4 - countdownStage)}
          </div>
        </div>
      ) : null}

      {/* Sleek Non-Blocking Lower-Third Physics Callout */}
      {hud.lowerThird ? (
        <div
          style={{
            position: "absolute",
            bottom: 430,
            left: 64,
            background: "rgba(26, 17, 36, 0.84)",
            borderLeft: "8px solid #ffd08a",
            borderRadius: 14,
            padding: "14px 24px",
            maxWidth: 720,
            boxShadow: "0 10px 28px rgba(0,0,0,0.35)",
          }}
        >
          <div
            style={{
              color: "#ffd08a",
              fontWeight: 900,
              fontSize: 30,
              letterSpacing: "0.03em",
            }}
          >
            {hud.lowerThird.title}
          </div>
          {hud.lowerThird.subtitle ? (
            <div
              style={{
                color: "#f5efe6",
                fontWeight: 700,
                fontSize: 24,
                marginTop: 4,
              }}
            >
              {hud.lowerThird.subtitle}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Bold 1-2 Word Synced Bottom Captions (9:16 Safe Zone) */}
      {activeChunk ? (
        <div
          style={{
            position: "absolute",
            bottom: 245,
            left: 72,
            right: 72,
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            textAlign: "center",
          }}
        >
          <span
            style={{
              display: "inline-block",
              transform: `scale(${captionPop})`,
              color: activeChunk.emphasis ? "#ffd452" : "#ffffff",
              fontWeight: 900,
              fontSize: 82,
              lineHeight: 1.05,
              letterSpacing: "-0.01em",
              textTransform: "uppercase",
              WebkitTextStroke: "14px #1f1424",
              paintOrder: "stroke fill",
              textShadow:
                "0 8px 0 #1f1424, 0 14px 28px rgba(14, 8, 20, 0.65)",
            }}
          >
            {activeChunk.text}
          </span>
        </div>
      ) : null}
    </div>
  );
};
