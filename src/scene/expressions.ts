import type {
  CharacterId,
  CharacterVisualOverride,
  ExpressionId,
} from "./types";

export const CANVAS_W = 600;
export const CANVAS_H = 1000;
export const SOLES_Y = 975;

/** Dark plum ink color matching the @RicksClips3000 palette (#241726). */
export const INK_PLUM = "#241726";

export type BlinkState = "open" | "half" | "shut";

export type HeadwearKind =
  | "gogglesCap"
  | "visorHair"
  | "stewardCap"
  | "pitHelmet"
  | "backwardCap"
  | "racingHelmet"
  | "none";

export type OutfitKind =
  | "coveralls"
  | "racerJacket"
  | "stewardVest"
  | "pitPolo"
  | "crewJacket"
  | "suit";

export type CharacterPropKind =
  | "none"
  | "wrench"
  | "flag"
  | "clipboard"
  | "trophy";

export interface CharacterVisualSpec {
  id: CharacterId;
  label: string;
  headFill: string;
  headShadow: string;
  torsoFill: string;
  torsoShadow: string;
  accentPrimary: string;
  accentSecondary: string;
  hatFill?: string;
  headwear: HeadwearKind;
  outfit: OutfitKind;
  hasMustache?: boolean;
  prop?: CharacterPropKind;
  blinkOffsetSec: number;
}

export const CHARACTER_SPECS: Record<CharacterId, CharacterVisualSpec> = {
  underdog: {
    id: "underdog",
    label: "Underdog Driver",
    headFill: "#f6f4ee",
    headShadow: "#e2dced",
    torsoFill: "#587887",
    torsoShadow: "#405966",
    accentPrimary: "#d98834",
    accentSecondary: "#c94b38",
    headwear: "gogglesCap",
    outfit: "coveralls",
    prop: "wrench",
    blinkOffsetSec: 0.15,
  },
  rival: {
    id: "rival",
    label: "Rival Ace",
    headFill: "#f7f5f0",
    headShadow: "#dfd9eb",
    torsoFill: "#c43a3a",
    torsoShadow: "#92252a",
    accentPrimary: "#f0c04a",
    accentSecondary: "#2c2430",
    headwear: "visorHair",
    outfit: "racerJacket",
    blinkOffsetSec: 0.72,
  },
  steward: {
    id: "steward",
    label: "Race Steward",
    headFill: "#f4f1ea",
    headShadow: "#dfd9e8",
    torsoFill: "#de9f38",
    torsoShadow: "#b57c24",
    accentPrimary: "#3c3947",
    accentSecondary: "#f4f1ea",
    headwear: "stewardCap",
    outfit: "stewardVest",
    hasMustache: true,
    prop: "flag",
    blinkOffsetSec: 1.28,
  },
  crew1: {
    id: "crew1",
    label: "Pit Crew 1",
    headFill: "#f5f3ec",
    headShadow: "#e0daeb",
    torsoFill: "#c26444",
    torsoShadow: "#964830",
    accentPrimary: "#3f6fa3",
    accentSecondary: "#e8c468",
    headwear: "pitHelmet",
    outfit: "pitPolo",
    prop: "clipboard",
    blinkOffsetSec: 0.45,
  },
  crew2: {
    id: "crew2",
    label: "Pit Crew 2",
    headFill: "#f5f2eb",
    headShadow: "#dfd9e9",
    torsoFill: "#c79a58",
    torsoShadow: "#9b733b",
    accentPrimary: "#69825a",
    accentSecondary: "#f0eadc",
    headwear: "backwardCap",
    outfit: "crewJacket",
    prop: undefined,
    blinkOffsetSec: 1.05,
  },
};

function darkenHexColor(hex: string, factor: number): string {
  const clean = hex.replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return hex;
  const r = Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * factor));
  const g = Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * factor));
  const b = Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * (factor + 0.04)));
  const toHex = (n: number) => Math.min(255, n).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function mapHatType(
  hatType: CharacterVisualOverride["hatType"],
  id: CharacterId
): HeadwearKind {
  switch (hatType) {
    case "mechanicCap":
      return "gogglesCap";
    case "racerVisor":
      return "visorHair";
    case "stewardCap":
      return "stewardCap";
    case "pitCap":
      return id === "crew2" ? "backwardCap" : "pitHelmet";
    case "none":
      return "none";
    default:
      return CHARACTER_SPECS[id].headwear;
  }
}

function applyCharacterOverride(
  base: CharacterVisualSpec,
  override?: CharacterVisualOverride
): CharacterVisualSpec {
  if (!override) return base;
  const headFill = override.headColor ?? base.headFill;
  const headShadow = override.headColor
    ? darkenHexColor(override.headColor, 0.9)
    : base.headShadow;
  const torsoFill = override.outfitColor ?? base.torsoFill;
  const torsoShadow = override.outfitColor
    ? darkenHexColor(override.outfitColor, 0.74)
    : base.torsoShadow;
  const accentPrimary = override.accentColor ?? base.accentPrimary;

  return {
    ...base,
    label: override.name ?? base.label,
    headFill,
    headShadow,
    torsoFill,
    torsoShadow,
    accentPrimary,
    hatFill: override.hatColor ?? override.accentColor ?? base.hatFill,
    headwear: override.hatType
      ? mapHatType(override.hatType, base.id)
      : base.headwear,
    prop: override.prop !== undefined ? override.prop : base.prop,
  };
}

/**
 * Immutably merges episode-level visual overrides into CHARACTER_SPECS.
 */
export function resolveCharacterSpecs(
  overrides?: Partial<Record<CharacterId, CharacterVisualOverride>>
): Record<CharacterId, CharacterVisualSpec> {
  if (!overrides) return CHARACTER_SPECS;
  return {
    underdog: applyCharacterOverride(CHARACTER_SPECS.underdog, overrides.underdog),
    rival: applyCharacterOverride(CHARACTER_SPECS.rival, overrides.rival),
    steward: applyCharacterOverride(CHARACTER_SPECS.steward, overrides.steward),
    crew1: applyCharacterOverride(CHARACTER_SPECS.crew1, overrides.crew1),
    crew2: applyCharacterOverride(CHARACTER_SPECS.crew2, overrides.crew2),
  };
}

export interface Point2D {
  x: number;
  y: number;
}

export interface RenderCharacterCanvasParams {
  id: CharacterId;
  expression: ExpressionId;
  blink: BlinkState;
  talking: boolean;
  talkPhase: number; // 0 or 1
  boilPhase: number; // 0..3 (12-15fps boil on twos)
  stridePhase: number; // 0 when idle, or quantized 0..5 when walking
  bounceAmount: number;
}

/**
 * Deterministic blink evaluator (~1.75s cadence, 4 frames = ~0.133s per blink).
 * Also triggers a brief blink right after expression changes to mask swaps.
 */
export function evaluateBlinkState(
  timeSec: number,
  seedOffsetSec: number
): BlinkState {
  const period = 1.75;
  const localT = (((timeSec + seedOffsetSec) % period) + period) % period;
  if (localT < 0.035) return "half";
  if (localT < 0.105) return "shut";
  if (localT < 0.14) return "half";
  return "open";
}

/** Quantized 15fps line-boil step on twos for 30fps timelines. */
export function computeBoilPhase(frame: number): number {
  return Math.floor(Math.max(0, frame) / 2) % 4;
}

/** Quantized chatter phase when a character is speaking. */
export function computeTalkPhase(frame: number, talking: boolean): number {
  if (!talking) return 0;
  return Math.floor(Math.max(0, frame) / 3) % 2;
}

/** Quantized stride phase for walk cycle when bounceAmount is active. */
export function computeStridePhase(
  bouncePhase: number,
  bounceAmount: number
): number {
  if (bounceAmount < 0.35) return 0;
  const normalized = (((bouncePhase / (Math.PI * 2)) % 1) + 1) % 1;
  return 1 + (Math.floor(normalized * 6) % 6);
}

/**
 * Builds an asymmetric superellipse bean head contour (h/w ~ 0.93)
 * with slightly pointed crown, fuller jaw, chin taper, and facing cheek bulge.
 */
function buildHeadPoints(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  lookDir: number,
  boilPhase: number,
  count = 48
): Point2D[] {
  const pts: Point2D[] = [];
  const phaseAngle = boilPhase * 1.57;
  for (let i = 0; i < count; i++) {
    const theta = (i / count) * Math.PI * 2;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const nExp = sinT < 0 ? 1.75 : 2.28; // negative sinT is top crown in Canvas2D
    const ax = Math.pow(Math.abs(cosT), 2 / nExp) * Math.sign(cosT);
    const ay = Math.pow(Math.abs(sinT), 2 / nExp) * Math.sign(sinT);

    // Subtle egg taper + 6.5% cheek bulge toward look direction
    const eggFactor = 1 - 0.11 * sinT;
    const cheekFactor =
      cosT * lookDir > 0 ? 1 + 0.065 * Math.pow(cosT * lookDir, 1.5) : 1;

    // Low-frequency harmonic line boil (<= 1.3px)
    const boil =
      1.25 *
      (0.7 * Math.sin(2 * theta + phaseAngle) +
        0.3 * Math.cos(3 * theta - 0.8 * phaseAngle));

    const x = cx + ax * rx * eggFactor * cheekFactor + cosT * boil;
    const y = cy + ay * ry + sinT * boil;
    pts.push({ x, y });
  }
  return pts;
}

/**
 * Builds the vertical bean torso contour (narrower shoulders, wider lower belly).
 */
function buildTorsoPoints(
  cx: number,
  topY: number,
  bottomY: number,
  topHalfW: number,
  maxHalfW: number,
  boilPhase: number,
  count = 40
): Point2D[] {
  const pts: Point2D[] = [];
  const midY = (topY + bottomY) * 0.5;
  const ry = (bottomY - topY) * 0.5;
  const phaseAngle = boilPhase * 1.57 + 0.9;

  for (let i = 0; i < count; i++) {
    const theta = (i / count) * Math.PI * 2;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    // Vertical bean profile: narrower near top (-1), widest around +0.3 (65% down)
    const tNorm = (sinT + 1) * 0.5; // 0 at top, 1 at bottom
    const widthProfile =
      topHalfW + (maxHalfW - topHalfW) * Math.sin(Math.pow(tNorm, 0.72) * Math.PI * 0.78);
    const superX = Math.pow(Math.abs(cosT), 0.88) * Math.sign(cosT);
    const superY = Math.pow(Math.abs(sinT), 0.92) * Math.sign(sinT);

    const boil =
      1.15 *
      (0.7 * Math.sin(2 * theta + phaseAngle) +
        0.3 * Math.cos(3 * theta - 0.7 * phaseAngle));

    pts.push({
      x: cx + superX * widthProfile + cosT * boil,
      y: midY + superY * ry + sinT * boil,
    });
  }
  return pts;
}

function traceClosedSmoothPath(
  ctx: CanvasRenderingContext2D,
  pts: Point2D[]
): void {
  if (pts.length < 3) return;
  ctx.beginPath();
  const last = pts[pts.length - 1];
  const first = pts[0];
  ctx.moveTo((last.x + first.x) * 0.5, (last.y + first.y) * 0.5);
  for (let i = 0; i < pts.length; i++) {
    const curr = pts[i];
    const next = pts[(i + 1) % pts.length];
    ctx.quadraticCurveTo(
      curr.x,
      curr.y,
      (curr.x + next.x) * 0.5,
      (curr.y + next.y) * 0.5
    );
  }
  ctx.closePath();
}

/**
 * Draws a variable-width dark plum outline around a closed contour
 * (~3x thicker on bottom/shadow side than top crown light side).
 */
function drawVariableWidthOutline(
  ctx: CanvasRenderingContext2D,
  pts: Point2D[],
  minWidth: number,
  maxWidth: number
): void {
  const n = pts.length;
  if (n < 4) return;

  // Compute centroid for outward normal direction
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < n; i++) {
    cx += pts[i].x;
    cy += pts[i].y;
  }
  cx /= n;
  cy /= n;

  const outer: Point2D[] = [];
  const inner: Point2D[] = [];

  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const next = pts[(i + 1) % n];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    // Outward normal
    let nx = ty / len;
    let ny = -tx / len;
    const vx = pts[i].x - cx;
    const vy = pts[i].y - cy;
    if (nx * vx + ny * vy < 0) {
      nx = -nx;
      ny = -ny;
    }

    // Light comes from top-right (+x, -y), shadow is bottom-left (-x, +y)
    const shadowWeight = Math.max(
      0,
      Math.min(1, 0.5 + 0.38 * ny - 0.25 * nx)
    );
    const w = minWidth + (maxWidth - minWidth) * shadowWeight;
    outer.push({ x: pts[i].x + nx * (w * 0.62), y: pts[i].y + ny * (w * 0.62) });
    inner.push({ x: pts[i].x - nx * (w * 0.38), y: pts[i].y - ny * (w * 0.38) });
  }

  ctx.save();
  ctx.fillStyle = INK_PLUM;
  ctx.beginPath();
  ctx.moveTo(outer[0].x, outer[0].y);
  for (let i = 1; i < n; i++) {
    ctx.lineTo(outer[i].x, outer[i].y);
  }
  ctx.closePath();

  ctx.moveTo(inner[n - 1].x, inner[n - 1].y);
  for (let i = n - 2; i >= 0; i--) {
    ctx.lineTo(inner[i].x, inner[i].y);
  }
  ctx.closePath();
  ctx.fill("evenodd");
  ctx.restore();
}

interface LimbSpec {
  lArm: { ex: number; ey: number; bend: number };
  rArm: { ex: number; ey: number; bend: number };
  lLeg: { fx: number; fy: number; bend: number };
  rLeg: { fx: number; fy: number; bend: number };
  headTiltRad: number;
  torsoDropY: number;
}

function getPoseForExpression(
  expr: ExpressionId,
  stridePhase: number,
  talkPhase: number
): LimbSpec {
  // Base standing feet at y = SOLES_Y (975)
  let lFootX = 258;
  let lFootY = SOLES_Y;
  let rFootX = 342;
  let rFootY = SOLES_Y;

  if (stridePhase > 0) {
    const angle = ((stridePhase - 1) / 6) * Math.PI * 2;
    const swing = Math.sin(angle) * 34;
    const lLift = Math.max(0, -Math.cos(angle)) * 18;
    const rLift = Math.max(0, Math.cos(angle)) * 18;
    lFootX = 266 - swing;
    rFootX = 334 + swing;
    lFootY = SOLES_Y - lLift;
    rFootY = SOLES_Y - rLift;
  }

  const talkBob = talkPhase ? -5 : 0;

  switch (expr) {
    case "smug":
      return {
        lArm: { ex: 186, ey: 562, bend: -28 }, // hand on hip
        rArm: { ex: 458, ey: 472 + talkBob, bend: 18 }, // confident gesture
        lLeg: { fx: lFootX - 6, fy: lFootY, bend: -8 },
        rLeg: { fx: rFootX + 8, fy: rFootY, bend: 10 },
        headTiltRad: -0.05,
        torsoDropY: 0,
      };
    case "laughing":
      return {
        lArm: { ex: 205, ey: 558, bend: -22 }, // belly hold
        rArm: { ex: 466, ey: 422 + talkBob, bend: 26 }, // pointing/laughing
        lLeg: { fx: lFootX - 10, fy: lFootY, bend: -12 },
        rLeg: { fx: rFootX + 12, fy: rFootY, bend: 16 },
        headTiltRad: -0.1,
        torsoDropY: 6,
      };
    case "shocked":
      return {
        lArm: { ex: 146, ey: 342, bend: -22 },
        rArm: { ex: 454, ey: 338, bend: 22 },
        lLeg: { fx: lFootX - 16, fy: lFootY, bend: -14 },
        rLeg: { fx: rFootX + 16, fy: rFootY, bend: 14 },
        headTiltRad: -0.04,
        torsoDropY: -8,
      };
    case "panicked":
      return {
        lArm: { ex: 128, ey: 296 + talkBob, bend: -32 },
        rArm: { ex: 472, ey: 302 - talkBob, bend: 32 },
        lLeg: { fx: lFootX - 18, fy: lFootY - 6, bend: -22 },
        rLeg: { fx: rFootX + 18, fy: rFootY, bend: 22 },
        headTiltRad: 0.08,
        torsoDropY: 8,
      };
    case "determined":
      return {
        lArm: { ex: 196, ey: 534, bend: -32 },
        rArm: { ex: 438, ey: 492 + talkBob, bend: 24 },
        lLeg: { fx: lFootX - 12, fy: lFootY, bend: -10 },
        rLeg: { fx: rFootX + 14, fy: rFootY, bend: 12 },
        headTiltRad: 0.06,
        torsoDropY: 6,
      };
    case "celebrating":
      return {
        lArm: { ex: 152, ey: 256 + talkBob, bend: -20 },
        rArm: { ex: 456, ey: 248 - talkBob, bend: 20 },
        lLeg: { fx: lFootX - 14, fy: lFootY - 8, bend: -14 },
        rLeg: { fx: rFootX + 14, fy: rFootY, bend: 14 },
        headTiltRad: -0.06,
        torsoDropY: -10,
      };
    case "deadpan":
      return {
        lArm: { ex: 206, ey: 604, bend: -10 },
        rArm: { ex: 394, ey: 604, bend: 10 },
        lLeg: { fx: lFootX, fy: lFootY, bend: -4 },
        rLeg: { fx: rFootX, fy: rFootY, bend: 4 },
        headTiltRad: 0,
        torsoDropY: 0,
      };
    case "calm":
    default:
      return {
        lArm: { ex: 198, ey: 584, bend: -16 },
        rArm: { ex: 422, ey: 544 + talkBob, bend: 18 },
        lLeg: { fx: lFootX, fy: lFootY, bend: -6 },
        rLeg: { fx: rFootX, fy: rFootY, bend: 8 },
        headTiltRad: 0.02,
        torsoDropY: 0,
      };
  }
}

function drawNoodleLimb(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  ex: number,
  ey: number,
  bend: number,
  width: number,
  endType: "hand" | "foot"
): void {
  const dx = ex - sx;
  const dy = ey - sy;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const cx = (sx + ex) * 0.5 + nx * bend;
  const cy = (sy + ey) * 0.5 + ny * bend;

  ctx.save();
  ctx.strokeStyle = INK_PLUM;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.quadraticCurveTo(cx, cy, ex, ey);
  ctx.stroke();

  if (endType === "hand") {
    // Simple filled dark plum ink-dot hand (never mitten thumbs)
    ctx.fillStyle = INK_PLUM;
    ctx.beginPath();
    ctx.arc(ex, ey, width * 0.96, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Short round-capped ink stroke foot pointing forward (right)
    ctx.lineWidth = width * 0.98;
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex + 28, ey);
    ctx.stroke();
  }
  ctx.restore();
}

function drawOutfitDetails(
  ctx: CanvasRenderingContext2D,
  spec: CharacterVisualSpec,
  cx: number,
  topY: number,
  bottomY: number
): void {
  ctx.save();
  if (spec.outfit === "coveralls") {
    // Center zipper + pocket + racing number #7 badge + neckerchief
    ctx.strokeStyle = INK_PLUM;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx + 8, topY + 34);
    ctx.lineTo(cx + 12, bottomY - 24);
    ctx.stroke();

    // Pocket badge
    ctx.fillStyle = spec.accentPrimary;
    ctx.beginPath();
    ctx.roundRect(cx - 52, topY + 72, 42, 34, 8);
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Red underdog neckerchief
    ctx.fillStyle = spec.accentSecondary;
    ctx.beginPath();
    ctx.moveTo(cx - 42, topY + 8);
    ctx.quadraticCurveTo(cx + 6, topY + 46, cx + 48, topY + 10);
    ctx.lineTo(cx + 22, topY + 52);
    ctx.lineTo(cx - 8, topY + 38);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (spec.outfit === "racerJacket") {
    // Gold double racing stripes + high popped collar
    ctx.fillStyle = spec.accentPrimary;
    ctx.fillRect(cx + 12, topY, 16, bottomY - topY);
    ctx.fillRect(cx + 34, topY, 9, bottomY - topY);

    ctx.strokeStyle = INK_PLUM;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(cx + 12, topY);
    ctx.lineTo(cx + 12, bottomY);
    ctx.moveTo(cx + 28, topY);
    ctx.lineTo(cx + 28, bottomY);
    ctx.stroke();
  } else if (spec.outfit === "stewardVest") {
    // Charcoal undershirt visible at V-neck + reflective cream stripes
    ctx.fillStyle = spec.accentPrimary;
    ctx.beginPath();
    ctx.moveTo(cx - 38, topY);
    ctx.lineTo(cx + 42, topY);
    ctx.lineTo(cx + 8, topY + 62);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = spec.accentSecondary;
    ctx.fillRect(cx - 105, topY + 132, 210, 18);
    ctx.fillRect(cx - 105, topY + 172, 210, 14);
  } else if (spec.outfit === "pitPolo") {
    // Utility belt + blue team chest stripe
    ctx.fillStyle = spec.accentPrimary;
    ctx.fillRect(cx - 105, topY + 56, 210, 26);
    ctx.fillStyle = INK_PLUM;
    ctx.fillRect(cx - 105, bottomY - 42, 210, 18);
    ctx.fillStyle = spec.accentSecondary;
    ctx.fillRect(cx + 4, bottomY - 44, 24, 22);
  } else if (spec.outfit === "suit") {
    // Crisp shirt collar + tie
    ctx.fillStyle = "#f4f1ea";
    ctx.beginPath();
    ctx.moveTo(cx - 28, topY);
    ctx.lineTo(cx + 34, topY);
    ctx.lineTo(cx + 8, topY + 64);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = spec.accentSecondary;
    ctx.beginPath();
    ctx.moveTo(cx + 2, topY + 12);
    ctx.lineTo(cx + 14, topY + 12);
    ctx.lineTo(cx + 18, topY + 118);
    ctx.lineTo(cx + 8, topY + 132);
    ctx.lineTo(cx - 2, topY + 118);
    ctx.closePath();
    ctx.fill();
  } else {
    // Crew jacket diagonal stripe
    ctx.fillStyle = spec.accentSecondary;
    ctx.beginPath();
    ctx.moveTo(cx - 95, topY + 86);
    ctx.lineTo(cx + 95, topY + 46);
    ctx.lineTo(cx + 95, topY + 74);
    ctx.lineTo(cx - 95, topY + 114);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawPropInHand(
  ctx: CanvasRenderingContext2D,
  spec: CharacterVisualSpec,
  hx: number,
  hy: number,
  expr: ExpressionId
): void {
  if (!spec.prop) return;
  ctx.save();
  ctx.translate(hx, hy);
  ctx.strokeStyle = INK_PLUM;
  ctx.lineWidth = 4.5;
  ctx.lineJoin = "round";

  if (
    spec.prop === "wrench" &&
    (expr === "calm" || expr === "determined" || expr === "deadpan")
  ) {
    ctx.rotate(-0.55);
    ctx.fillStyle = "#b8bec9";
    ctx.beginPath();
    ctx.roundRect(-8, -56, 16, 62, 6);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -60, 18, 0.5, Math.PI * 2 - 0.5);
    ctx.fill();
    ctx.stroke();
  } else if (spec.prop === "flag") {
    ctx.rotate(0.28);
    ctx.fillStyle = "#c8c2b4";
    ctx.beginPath();
    ctx.roundRect(-4, -96, 8, 102, 4);
    ctx.fill();
    ctx.stroke();

    // Checkered / yellow steward flag
    ctx.fillStyle = expr === "panicked" || expr === "shocked" ? "#e35b44" : "#f2c349";
    ctx.beginPath();
    ctx.roundRect(4, -96, 62, 42, 4);
    ctx.fill();
    ctx.stroke();
  } else if (spec.prop === "clipboard" && expr === "calm") {
    ctx.rotate(0.22);
    ctx.fillStyle = "#a67c52";
    ctx.beginPath();
    ctx.roundRect(-24, -42, 48, 60, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#f4f1ea";
    ctx.fillRect(-16, -32, 32, 42);
  } else if (spec.prop === "trophy" && (expr === "celebrating" || expr === "smug")) {
    ctx.fillStyle = "#f0c04a";
    ctx.beginPath();
    ctx.roundRect(-16, -8, 32, 12, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(-5, -28, 10, 22);
    ctx.strokeRect(-5, -28, 10, 22);
    ctx.beginPath();
    ctx.moveTo(-22, -62);
    ctx.lineTo(22, -62);
    ctx.quadraticCurveTo(18, -28, 0, -28);
    ctx.quadraticCurveTo(-18, -28, -22, -62);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawTaperedBrow(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): void {
  ctx.save();
  ctx.strokeStyle = INK_PLUM;
  ctx.lineCap = "round";
  ctx.lineWidth = 7.5;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo((x0 + x1) * 0.5, (y0 + y1) * 0.5 - 2);
  ctx.stroke();

  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo((x0 + x1) * 0.5, (y0 + y1) * 0.5 - 2);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  ctx.restore();
}

function drawFacialFeatures(
  ctx: CanvasRenderingContext2D,
  spec: CharacterVisualSpec,
  headCx: number,
  headCy: number,
  expr: ExpressionId,
  blink: BlinkState,
  talkPhase: number
): void {
  // Eyes spaced 0.26 * W apart (W=236 -> 62px apart, +-31px), shifted +20px toward lookDir (+1)
  const ox = 20;
  const ex = 31;
  const eyeY = headCy + 4;
  const lx = headCx + ox - ex;
  const rx = headCx + ox + ex;

  // 1. Eyes (STRICTLY NO white specular catchlights, NO cheek blush)
  if (blink === "shut") {
    ctx.save();
    ctx.strokeStyle = INK_PLUM;
    ctx.lineWidth = 6.5;
    ctx.lineCap = "round";
    for (const x of [lx, rx]) {
      ctx.beginPath();
      ctx.moveTo(x - 13, eyeY + 2);
      ctx.quadraticCurveTo(x, eyeY + 6, x + 13, eyeY + 2);
      ctx.stroke();
    }
    ctx.restore();
  } else if (expr === "laughing" || expr === "celebrating") {
    ctx.save();
    ctx.strokeStyle = INK_PLUM;
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    for (const x of [lx, rx]) {
      ctx.beginPath();
      ctx.moveTo(x - 13, eyeY + 4);
      ctx.quadraticCurveTo(x, eyeY - 12, x + 13, eyeY + 4);
      ctx.stroke();
    }
    ctx.restore();
  } else if (expr === "shocked" || expr === "panicked") {
    const scaleY = blink === "half" ? 0.45 : 1;
    const eyeR = expr === "panicked" ? 17 : 15;
    ctx.save();
    for (let i = 0; i < 2; i++) {
      const x = i === 0 ? lx : rx;
      const r = i === 0 ? eyeR * 0.92 : eyeR;
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = INK_PLUM;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(x, eyeY - 2, r * 0.95, r * 1.15 * scaleY, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Solid dark plum pinprick pupil (NO white catchlights!)
      if (blink === "open") {
        ctx.fillStyle = INK_PLUM;
        ctx.beginPath();
        ctx.arc(x + (expr === "panicked" ? (i === 0 ? -2 : 3) : 2), eyeY - 2, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  } else {
    // Deadpan lidded half-disc / solid dot eyes (RicksClips3000 signature)
    const squash = blink === "half" ? 0.42 : 1;
    const lidTilt =
      expr === "determined" ? 0.16 : expr === "smug" ? -0.12 : 0;

    for (let i = 0; i < 2; i++) {
      const x = i === 0 ? lx : rx;
      const tilt = i === 0 ? lidTilt : -lidTilt;
      ctx.save();
      ctx.translate(x, eyeY);
      ctx.rotate(tilt);

      // Solid dark plum lower half-oval (NO white catchlights)
      ctx.fillStyle = INK_PLUM;
      ctx.beginPath();
      ctx.ellipse(0, 2, 10.5, 11.5 * squash, 0, 0, Math.PI);
      ctx.closePath();
      ctx.fill();

      // Upper heavy horizontal lid bar
      ctx.strokeStyle = INK_PLUM;
      ctx.lineWidth = 6.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-13, 1.5);
      ctx.lineTo(13, 1.5);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 2. Tapered Wedge Brows
  const browY = headCy - 33;
  if (expr === "smug") {
    drawTaperedBrow(ctx, lx - 14, browY + 4, lx + 14, browY + 1);
    drawTaperedBrow(ctx, rx - 13, browY - 12, rx + 14, browY - 4);
  } else if (expr === "determined") {
    drawTaperedBrow(ctx, lx - 14, browY - 6, lx + 13, browY + 8);
    drawTaperedBrow(ctx, rx - 13, browY + 8, rx + 14, browY - 6);
  } else if (expr === "shocked" || expr === "panicked") {
    drawTaperedBrow(ctx, lx - 14, browY - 10, lx + 12, browY - 22);
    drawTaperedBrow(ctx, rx - 12, browY - 22, rx + 14, browY - 10);
  } else if (expr === "laughing" || expr === "celebrating") {
    drawTaperedBrow(ctx, lx - 13, browY - 6, lx + 12, browY - 12);
    drawTaperedBrow(ctx, rx - 12, browY - 12, rx + 13, browY - 6);
  } else if (expr === "deadpan") {
    drawTaperedBrow(ctx, lx - 13, browY + 6, lx + 13, browY + 6);
    drawTaperedBrow(ctx, rx - 13, browY + 6, rx + 13, browY + 6);
  } else {
    drawTaperedBrow(ctx, lx - 13, browY, lx + 12, browY - 3);
    drawTaperedBrow(ctx, rx - 12, browY - 3, rx + 13, browY);
  }

  // 3. Optional Steward Handlebar Mustache
  const mouthCx = headCx + ox + 2;
  const mouthY = headCy + 46;
  if (spec.hasMustache) {
    ctx.save();
    ctx.fillStyle = INK_PLUM;
    ctx.beginPath();
    ctx.moveTo(mouthCx, mouthY - 18);
    ctx.quadraticCurveTo(mouthCx - 26, mouthY - 24, mouthCx - 38, mouthY - 6);
    ctx.quadraticCurveTo(mouthCx - 16, mouthY - 4, mouthCx, mouthY - 10);
    ctx.quadraticCurveTo(mouthCx + 16, mouthY - 4, mouthCx + 38, mouthY - 6);
    ctx.quadraticCurveTo(mouthCx + 26, mouthY - 24, mouthCx, mouthY - 18);
    ctx.fill();
    ctx.restore();
  }

  // 4. Mouth (driven by expression + talkPhase chatter)
  ctx.save();
  ctx.strokeStyle = INK_PLUM;
  ctx.fillStyle = INK_PLUM;
  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const openTalk = talkPhase === 1;

  if (expr === "laughing" || expr === "celebrating") {
    const h = openTalk ? 34 : 28;
    ctx.beginPath();
    ctx.moveTo(mouthCx - 26, mouthY - 6);
    ctx.lineTo(mouthCx + 28, mouthY - 6);
    ctx.quadraticCurveTo(mouthCx + 22, mouthY + h, mouthCx + 1, mouthY + h);
    ctx.quadraticCurveTo(mouthCx - 22, mouthY + h, mouthCx - 26, mouthY - 6);
    ctx.closePath();
    ctx.fill();

    // Muted warm tongue interior
    ctx.fillStyle = "#d46a6a";
    ctx.beginPath();
    ctx.ellipse(mouthCx + 1, mouthY + h * 0.62, 13, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (expr === "shocked") {
    ctx.beginPath();
    ctx.ellipse(mouthCx, mouthY + 4, 11, openTalk ? 18 : 15, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (expr === "panicked") {
    ctx.beginPath();
    ctx.ellipse(mouthCx, mouthY + 6, 18, openTalk ? 22 : 16, 0, 0, Math.PI * 2);
    ctx.fill();
    // Sweat drop on temple (no blush!)
    ctx.fillStyle = "#8bc8f0";
    ctx.strokeStyle = INK_PLUM;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(headCx - 84, headCy - 46);
    ctx.quadraticCurveTo(headCx - 98, headCy - 18, headCx - 84, headCy - 12);
    ctx.quadraticCurveTo(headCx - 70, headCy - 18, headCx - 84, headCy - 46);
    ctx.fill();
    ctx.stroke();
  } else if (expr === "smug") {
    if (openTalk) {
      ctx.beginPath();
      ctx.ellipse(mouthCx + 6, mouthY + 2, 15, 9, -0.1, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(mouthCx - 16, mouthY + 4);
      ctx.quadraticCurveTo(mouthCx + 8, mouthY + 8, mouthCx + 26, mouthY - 6);
      ctx.stroke();
    }
  } else if (expr === "determined") {
    if (openTalk) {
      ctx.beginPath();
      ctx.roundRect(mouthCx - 16, mouthY - 4, 32, 14, 6);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(mouthCx - 18, mouthY + 2);
      ctx.quadraticCurveTo(mouthCx, mouthY - 2, mouthCx + 20, mouthY + 2);
      ctx.stroke();
    }
  } else if (expr === "deadpan") {
    if (openTalk) {
      ctx.beginPath();
      ctx.ellipse(mouthCx, mouthY + 2, 10, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(mouthCx - 16, mouthY + 2);
      ctx.lineTo(mouthCx + 16, mouthY + 2);
      ctx.stroke();
    }
  } else {
    // calm
    if (openTalk) {
      ctx.beginPath();
      ctx.ellipse(mouthCx, mouthY + 2, 12, 8, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(mouthCx - 15, mouthY);
      ctx.quadraticCurveTo(mouthCx + 2, mouthY + 9, mouthCx + 18, mouthY - 1);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawHeadwear(
  ctx: CanvasRenderingContext2D,
  spec: CharacterVisualSpec,
  headCx: number,
  headCy: number
): void {
  ctx.save();
  ctx.strokeStyle = INK_PLUM;
  ctx.lineWidth = 6.5;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  const hatColor = spec.hatFill ?? spec.accentPrimary;

  if (spec.headwear === "gogglesCap") {
    // Vintage open-face cap hugging crown + pushed-up brass racing goggles
    ctx.fillStyle = hatColor;
    ctx.beginPath();
    ctx.moveTo(headCx - 114, headCy - 46);
    ctx.quadraticCurveTo(headCx - 98, headCy - 130, headCx + 4, headCy - 128);
    ctx.quadraticCurveTo(headCx + 106, headCy - 124, headCx + 114, headCy - 50);
    ctx.quadraticCurveTo(headCx, headCy - 68, headCx - 114, headCy - 46);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Short cap visor toward look direction (+x)
    ctx.fillStyle = "#b86b20";
    ctx.beginPath();
    ctx.moveTo(headCx + 42, headCy - 62);
    ctx.quadraticCurveTo(headCx + 118, headCy - 68, headCx + 136, headCy - 48);
    ctx.quadraticCurveTo(headCx + 90, headCy - 44, headCx + 42, headCy - 52);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Goggle strap & two pushed-up brass lenses (high enough to clear shocked brows)
    ctx.fillStyle = "#2f2735";
    ctx.fillRect(headCx - 112, headCy - 84, 224, 15);
    for (const gx of [headCx - 12, headCx + 48]) {
      ctx.fillStyle = "#d9b452";
      ctx.beginPath();
      ctx.ellipse(gx, headCy - 78, 25, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#9bc4d8";
      ctx.beginPath();
      ctx.ellipse(gx, headCy - 78, 16, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (spec.headwear === "visorHair") {
    // Swept arrogant pompadour hair + crimson/gold racing headband
    ctx.fillStyle = "#2b2030";
    ctx.beginPath();
    ctx.moveTo(headCx - 108, headCy - 54);
    ctx.quadraticCurveTo(headCx - 92, headCy - 140, headCx + 24, headCy - 142);
    ctx.quadraticCurveTo(headCx + 128, headCy - 152, headCx + 140, headCy - 96);
    ctx.quadraticCurveTo(headCx + 96, headCy - 76, headCx + 42, headCy - 74);
    ctx.quadraticCurveTo(headCx - 48, headCy - 74, headCx - 108, headCy - 54);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crimson headband with gold stripe
    ctx.fillStyle = spec.hatFill ?? "#c43a3a";
    ctx.beginPath();
    ctx.roundRect(headCx - 108, headCy - 74, 214, 19, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = spec.accentPrimary;
    ctx.fillRect(headCx - 98, headCy - 68, 194, 6);
  } else if (spec.headwear === "stewardCap") {
    // Official flat steward cap with checkered band
    ctx.fillStyle = spec.hatFill ?? "#343642";
    ctx.beginPath();
    ctx.moveTo(headCx - 114, headCy - 56);
    ctx.lineTo(headCx - 104, headCy - 122);
    ctx.quadraticCurveTo(headCx, headCy - 134, headCx + 114, headCy - 106);
    ctx.lineTo(headCx + 108, headCy - 56);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Checkered band
    ctx.fillStyle = "#f4f1ea";
    ctx.fillRect(headCx - 106, headCy - 76, 212, 20);
    ctx.fillStyle = INK_PLUM;
    for (let k = 0; k < 8; k += 2) {
      ctx.fillRect(headCx - 100 + k * 25, headCy - 76, 25, 10);
      ctx.fillRect(headCx - 75 + k * 25, headCy - 66, 25, 10);
    }
    ctx.strokeRect(headCx - 106, headCy - 76, 212, 20);

    // Visor
    ctx.fillStyle = INK_PLUM;
    ctx.beginPath();
    ctx.moveTo(headCx + 12, headCy - 58);
    ctx.quadraticCurveTo(headCx + 126, headCy - 62, headCx + 148, headCy - 42);
    ctx.quadraticCurveTo(headCx + 80, headCy - 38, headCx + 12, headCy - 48);
    ctx.closePath();
    ctx.fill();
  } else if (spec.headwear === "pitHelmet") {
    // Cobalt pit-crew helmet + comms ear cup + mic boom
    ctx.fillStyle = hatColor;
    ctx.beginPath();
    ctx.moveTo(headCx - 116, headCy - 42);
    ctx.quadraticCurveTo(headCx - 108, headCy - 132, headCx + 4, headCy - 132);
    ctx.quadraticCurveTo(headCx + 112, headCy - 128, headCx + 114, headCy - 52);
    ctx.quadraticCurveTo(headCx, headCy - 68, headCx - 116, headCy - 42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Ear cup + mic boom
    ctx.fillStyle = "#2b2d38";
    ctx.beginPath();
    ctx.ellipse(headCx - 86, headCy + 4, 20, 28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(headCx - 74, headCy + 20);
    ctx.quadraticCurveTo(headCx - 20, headCy + 48, headCx + 8, headCy + 42);
    ctx.stroke();
  } else if (spec.headwear === "racingHelmet") {
    // Open-face pro racing helmet hugging crown with center accent stripe
    ctx.fillStyle = hatColor;
    ctx.beginPath();
    ctx.moveTo(headCx - 122, headCy - 20);
    ctx.quadraticCurveTo(headCx - 118, headCy - 134, headCx + 4, headCy - 136);
    ctx.quadraticCurveTo(headCx + 120, headCy - 132, headCx + 118, headCy - 46);
    ctx.quadraticCurveTo(headCx + 4, headCy - 66, headCx - 82, headCy - 48);
    ctx.quadraticCurveTo(headCx - 98, headCy + 20, headCx - 106, headCy + 52);
    ctx.quadraticCurveTo(headCx - 126, headCy + 24, headCx - 122, headCy - 20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Raised clear visor brim
    ctx.fillStyle = spec.accentSecondary;
    ctx.beginPath();
    ctx.roundRect(headCx - 20, headCy - 78, 144, 22, 8);
    ctx.fill();
    ctx.stroke();
  } else if (spec.headwear === "backwardCap") {
    ctx.fillStyle = hatColor;
    ctx.beginPath();
    ctx.moveTo(headCx - 110, headCy - 52);
    ctx.quadraticCurveTo(headCx - 92, headCy - 128, headCx + 4, headCy - 126);
    ctx.quadraticCurveTo(headCx + 102, headCy - 122, headCx + 108, headCy - 54);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Brim facing backward (-x)
    ctx.fillStyle = "#526846";
    ctx.beginPath();
    ctx.moveTo(headCx - 76, headCy - 56);
    ctx.quadraticCurveTo(headCx - 142, headCy - 62, headCx - 156, headCy - 42);
    ctx.quadraticCurveTo(headCx - 108, headCy - 38, headCx - 72, headCy - 46);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  // "none" leaves the bean head bare

  ctx.restore();
}

/**
 * Draws the full 2D cartoon bean cutout onto a 600x1000 HTML5 Canvas2D.
 * Character faces right (+X); left-facing is handled cleanly via 3D flipX.
 */
export function renderCharacterToCanvas(
  ctx: CanvasRenderingContext2D,
  params: RenderCharacterCanvasParams,
  specOverride?: CharacterVisualSpec
): void {
  const spec = specOverride ?? CHARACTER_SPECS[params.id];
  const pose = getPoseForExpression(
    params.expression,
    params.stridePhase,
    params.talkPhase
  );

  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

  const cx = 300;
  const torsoTopY = 408 + pose.torsoDropY;
  const torsoBottomY = 665 + pose.torsoDropY;
  const hipY = torsoBottomY - 12;
  const shoulderY = torsoTopY + 46;

  // 1. Legs (1.4 head-heights = ~315px, soles planted at y = 975)
  drawNoodleLimb(
    ctx,
    cx - 34,
    hipY,
    pose.lLeg.fx,
    pose.lLeg.fy,
    pose.lLeg.bend,
    14,
    "foot"
  );
  drawNoodleLimb(
    ctx,
    cx + 34,
    hipY,
    pose.rLeg.fx,
    pose.rLeg.fy,
    pose.rLeg.bend,
    14,
    "foot"
  );

  // 2. Back Arm (left)
  drawNoodleLimb(
    ctx,
    cx - 58,
    shoulderY,
    pose.lArm.ex,
    pose.lArm.ey,
    pose.lArm.bend,
    13,
    "hand"
  );

  // 3. Torso Bean (1:2 head-to-torso+body proportions)
  const torsoPts = buildTorsoPoints(
    cx,
    torsoTopY,
    torsoBottomY,
    64,
    92,
    params.boilPhase
  );
  ctx.save();
  traceClosedSmoothPath(ctx, torsoPts);
  ctx.fillStyle = spec.torsoFill;
  ctx.fill();

  // Clip outfit details & cel shadow crescent strictly inside torso bean
  ctx.clip();
  ctx.fillStyle = spec.torsoShadow;
  ctx.beginPath();
  ctx.ellipse(cx - 72, (torsoTopY + torsoBottomY) * 0.52, 66, 150, 0.1, 0, Math.PI * 2);
  ctx.fill();
  drawOutfitDetails(ctx, spec, cx, torsoTopY, torsoBottomY);
  ctx.restore();

  drawVariableWidthOutline(ctx, torsoPts, 6, 12.5);

  // 4. Front Arm (right) + optional character prop
  drawNoodleLimb(
    ctx,
    cx + 58,
    shoulderY,
    pose.rArm.ex,
    pose.rArm.ey,
    pose.rArm.bend,
    13,
    "hand"
  );
  drawPropInHand(ctx, spec, pose.rArm.ex, pose.rArm.ey, params.expression);

  // 5. Head Bean (tucked onto torso with zero neck gap)
  const headCx = cx + 4;
  const headCy = 304 + pose.torsoDropY * 0.85;

  ctx.save();
  ctx.translate(headCx, headCy);
  ctx.rotate(pose.headTiltRad);
  ctx.translate(-headCx, -headCy);

  const headPts = buildHeadPoints(headCx, headCy, 118, 110, 1, params.boilPhase);
  ctx.save();
  traceClosedSmoothPath(ctx, headPts);
  ctx.fillStyle = spec.headFill;
  ctx.fill();
  ctx.clip();

  // Flat cel shadow crescent on back-left side of head
  ctx.fillStyle = spec.headShadow;
  ctx.beginPath();
  ctx.ellipse(headCx - 98, headCy + 16, 62, 128, 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  drawVariableWidthOutline(ctx, headPts, 5.5, 12.5);

  // 6. Facial Features + Headwear
  drawFacialFeatures(
    ctx,
    spec,
    headCx,
    headCy,
    params.expression,
    params.blink,
    params.talkPhase
  );
  drawHeadwear(ctx, spec, headCx, headCy);

  ctx.restore();
}
