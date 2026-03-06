import type { Point, ShapeSuggestion } from "../types";

/**
 * Chaikin's corner-cutting algorithm for post-stroke smoothing.
 * Each iteration replaces every interior segment with two new points at 25%/75%,
 * preserving the start and end points exactly.
 */
export function smoothPoints(points: Point[], iterations: number = 1): Point[] {
  if (points.length < 3) return points;

  let result = points;
  for (let iter = 0; iter < iterations; iter++) {
    const next: Point[] = [result[0]!];

    for (let i = 0; i < result.length - 1; i++) {
      const a = result[i]!;
      const b = result[i + 1]!;

      if (i > 0) {
        next.push({
          x: a.x * 0.75 + b.x * 0.25,
          y: a.y * 0.75 + b.y * 0.25,
          pressure: a.pressure * 0.75 + b.pressure * 0.25,
        });
      }

      if (i < result.length - 2) {
        next.push({
          x: a.x * 0.25 + b.x * 0.75,
          y: a.y * 0.25 + b.y * 0.75,
          pressure: a.pressure * 0.25 + b.pressure * 0.75,
        });
      }
    }

    next.push(result[result.length - 1]!);
    result = next;
  }

  return result;
}

/**
 * Returns a smoothed position for the most recent point using a moving average
 * over the tail of the raw buffer. Keeps the stroke feeling responsive while
 * dampening high-frequency jitter.
 */
export function smoothPointRealtime(
  rawBuffer: Point[],
  windowSize: number = 4
): Point {
  const len = rawBuffer.length;
  if (len === 0) return { x: 0, y: 0, pressure: 0.5 };
  if (len === 1) return rawBuffer[0]!;

  const start = Math.max(0, len - windowSize);
  const count = len - start;

  let sx = 0, sy = 0, sp = 0;
  for (let i = start; i < len; i++) {
    const p = rawBuffer[i]!;
    sx += p.x;
    sy += p.y;
    sp += p.pressure;
  }

  return {
    x: sx / count,
    y: sy / count,
    pressure: sp / count,
  };
}

// ---------------------------------------------------------------------------
// Shape classification
// ---------------------------------------------------------------------------

interface ShapeCandidate {
  type: "line" | "rectangle" | "circle" | "ellipse";
  confidence: number;
  idealPoints: Point[];
}

function avgPressure(points: Point[]): number {
  if (points.length === 0) return 0.5;
  return points.reduce((s, p) => s + p.pressure, 0) / points.length;
}

function pathLength(points: Point[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    const dx = points[i]!.x - points[i - 1]!.x;
    const dy = points[i]!.y - points[i - 1]!.y;
    len += Math.hypot(dx, dy);
  }
  return len;
}

function closureGap(points: Point[]): number {
  if (points.length < 2) return Infinity;
  const first = points[0]!;
  const last = points[points.length - 1]!;
  return Math.hypot(last.x - first.x, last.y - first.y);
}

// ---------------------------------------------------------------------------
// Stage 1 helper: line detection (for open strokes)
// ---------------------------------------------------------------------------

function detectLine(points: Point[]): ShapeCandidate | null {
  if (points.length < 2) return null;

  const first = points[0]!;
  const last = points[points.length - 1]!;
  const lineLen = Math.hypot(last.x - first.x, last.y - first.y);

  if (lineLen < 15) return null;

  const dx = last.x - first.x;
  const dy = last.y - first.y;

  let maxDev = 0;
  for (const p of points) {
    const t = ((p.x - first.x) * dx + (p.y - first.y) * dy) / (lineLen * lineLen);
    const projX = first.x + t * dx;
    const projY = first.y + t * dy;
    const dev = Math.hypot(p.x - projX, p.y - projY);
    if (dev > maxDev) maxDev = dev;
  }

  const ratio = maxDev / lineLen;
  if (ratio > 0.12) return null;

  const confidence = Math.max(0, Math.min(1, 1 - ratio / 0.12));
  const press = avgPressure(points);

  return {
    type: "line",
    confidence,
    idealPoints: [
      { x: first.x, y: first.y, pressure: press },
      { x: last.x, y: last.y, pressure: press },
    ],
  };
}

// ---------------------------------------------------------------------------
// Stage 2: classify a closed stroke as circle/ellipse vs rectangle
// using curvature uniformity as the single decisive metric.
// ---------------------------------------------------------------------------

/**
 * Compute the coefficient of variation (stddev / mean) of local curvatures
 * sampled along the stroke.
 *
 * - Circle: curvature is roughly constant -> low CV
 * - Rectangle (even with rounded corners): curvature is ~0 on edges and
 *   spikes at corners -> high CV
 */
function curvatureCV(points: Point[]): number {
  const N_SAMPLES = 40;
  const step = Math.max(1, Math.floor(points.length / N_SAMPLES));

  const curvatures: number[] = [];

  for (let i = step; i < points.length - step; i += step) {
    const prev = points[i - step]!;
    const curr = points[i]!;
    const next = points[i + step]!;

    const dx1 = curr.x - prev.x;
    const dy1 = curr.y - prev.y;
    const dx2 = next.x - curr.x;
    const dy2 = next.y - curr.y;

    const len1 = Math.hypot(dx1, dy1);
    const len2 = Math.hypot(dx2, dy2);
    if (len1 < 0.5 || len2 < 0.5) continue;

    const cross = dx1 * dy2 - dy1 * dx2;
    const dot = dx1 * dx2 + dy1 * dy2;
    const angle = Math.abs(Math.atan2(cross, dot));

    const arcLen = (len1 + len2) / 2;
    curvatures.push(angle / arcLen);
  }

  if (curvatures.length < 4) return 999;

  let sum = 0;
  for (const k of curvatures) sum += k;
  const mean = sum / curvatures.length;
  if (mean < 1e-9) return 999;

  let varSum = 0;
  for (const k of curvatures) varSum += (k - mean) * (k - mean);
  const stddev = Math.sqrt(varSum / curvatures.length);

  return stddev / mean;
}

function classifyClosedShape(points: Point[]): ShapeCandidate {
  const press = avgPressure(points);

  // Bounding box (used for both circle and rectangle ideal points).
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const bbW = maxX - minX;
  const bbH = maxY - minY;

  const cv = curvatureCV(points);

  // Low curvature CV => circle/ellipse (uniform bending).
  // Threshold 0.8 cleanly separates hand-drawn circles (~0.3-0.5)
  // from rectangles (~1.2+). Rounded-corner rectangles still have
  // long straight sections that push CV well above 0.8.
  if (cv < 0.8) {
    // Compute centroid and radii.
    let cx = 0, cy = 0;
    for (const p of points) { cx += p.x; cy += p.y; }
    cx /= points.length;
    cy /= points.length;

    const aspect = Math.min(bbW, bbH) / Math.max(bbW, bbH || 1);

    // Decide circle vs ellipse based on bounding box aspect ratio.
    if (aspect > 0.8) {
      // Circle: use average radius for a clean circle.
      let sumR = 0;
      for (const p of points) sumR += Math.hypot(p.x - cx, p.y - cy);
      const avgR = sumR / points.length;

      let rVar = 0;
      for (const p of points) {
        const r = Math.hypot(p.x - cx, p.y - cy);
        rVar += (r - avgR) * (r - avgR);
      }
      const rCV = Math.sqrt(rVar / points.length) / avgR;
      const confidence = Math.max(0.35, Math.min(1, 1 - rCV / 0.25));

      const numPts = 48;
      const idealPoints: Point[] = [];
      for (let i = 0; i <= numPts; i++) {
        const a = (i / numPts) * Math.PI * 2;
        idealPoints.push({ x: cx + avgR * Math.cos(a), y: cy + avgR * Math.sin(a), pressure: press });
      }
      return { type: "circle", confidence, idealPoints };
    } else {
      // Ellipse: use half-widths from bounding box.
      const rx = bbW / 2;
      const ry = bbH / 2;
      const confidence = Math.max(0.35, Math.min(1, 1 - cv / 0.8));

      const numPts = 48;
      const idealPoints: Point[] = [];
      for (let i = 0; i <= numPts; i++) {
        const a = (i / numPts) * Math.PI * 2;
        idealPoints.push({ x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a), pressure: press });
      }
      return { type: "ellipse", confidence, idealPoints };
    }
  }

  // High curvature CV => rectangle. Snap to axis-aligned bounding box.
  const confidence = Math.max(0.5, Math.min(1, 1 - 0.8 / cv));
  return {
    type: "rectangle",
    confidence,
    idealPoints: [
      { x: minX, y: minY, pressure: press },
      { x: maxX, y: minY, pressure: press },
      { x: maxX, y: maxY, pressure: press },
      { x: minX, y: maxY, pressure: press },
      { x: minX, y: minY, pressure: press },
    ],
  };
}

// ---------------------------------------------------------------------------
// Main classifier
// ---------------------------------------------------------------------------

const MIN_CONFIDENCE = 0.3;
const LIVE_MIN_CONFIDENCE = 0.2;

function classifyStroke(points: Point[]): ShapeCandidate | null {
  if (points.length < 5) return null;

  const pLen = pathLength(points);
  if (pLen < 20) return null;

  const gap = closureGap(points);
  const gapRatio = gap / pLen;

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const bbW = maxX - minX;
  const bbH = maxY - minY;

  // For strokes with a meaningful gap, try line detection first.
  if (gapRatio > 0.3) {
    const line = detectLine(points);
    if (line) return line;
  }

  if (bbW < 15 || bbH < 15) return null;

  // Truly open freeform stroke — don't snap to a shape.
  if (gapRatio > 0.85) return null;

  // Classify as circle/ellipse vs rectangle.
  // The previous 0.5 threshold was too strict — trackpad strokes often
  // have a "lift tail" that pushes the end point away, and users frequently
  // draw 3-3.5 sides of a rectangle without perfectly closing it.
  const shape = classifyClosedShape(points);

  // Penalize confidence for strokes with a significant gap so that
  // freeform-ish open strokes don't snap with full confidence.
  if (gapRatio > 0.5) {
    shape.confidence *= Math.max(0.5, 1 - (gapRatio - 0.5));
  }

  return shape;
}

// ---------------------------------------------------------------------------
// Public API (unchanged signatures)
// ---------------------------------------------------------------------------

/**
 * Analyzes a completed stroke and returns a shape suggestion if the stroke
 * closely resembles a common geometric shape. Returns null for freeform strokes.
 */
export function detectShape(
  points: Point[],
  strokeId: string,
  screenId: string
): ShapeSuggestion | null {
  const best = classifyStroke(points);
  if (!best || best.confidence < MIN_CONFIDENCE) return null;

  return {
    type: best.type,
    idealPoints: best.idealPoints,
    confidence: best.confidence,
    originalStrokeId: strokeId,
    screenId,
  };
}

/**
 * Lightweight live-preview variant with a lower confidence threshold so the
 * ghost shape starts appearing earlier while the user is still drawing.
 */
export function detectShapeLive(
  points: Point[],
  screenId: string
): ShapeSuggestion | null {
  const best = classifyStroke(points);
  if (!best || best.confidence < LIVE_MIN_CONFIDENCE) return null;

  return {
    type: best.type,
    idealPoints: best.idealPoints,
    confidence: best.confidence,
    originalStrokeId: "__live__",
    screenId,
  };
}
