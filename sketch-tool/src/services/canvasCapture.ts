import type { Stroke } from "../types";
import { SCREEN_WIDTH, SCREEN_HEIGHT } from "../types";

const DATA_URL_PREFIX = "data:image/png;base64,";

const CAPTURE_MIN_WIDTH = 3;
const CAPTURE_MAX_WIDTH = 8;

function capturePressureToWidth(pressure: number): number {
  return CAPTURE_MIN_WIDTH + pressure * (CAPTURE_MAX_WIDTH - CAPTURE_MIN_WIDTH);
}

/**
 * Render a single stroke with bolder, high-contrast settings optimised for AI
 * vision recognition (black on white, thicker lines).
 */
function renderStrokeForCapture(
  ctx: CanvasRenderingContext2D,
  stroke: Stroke
) {
  const { points } = stroke;
  if (points.length < 2) return;

  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = capturePressureToWidth(points[0]!.pressure);

  ctx.beginPath();
  ctx.moveTo(points[0]!.x, points[0]!.y);

  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1]!;
    const curr = points[i]!;

    ctx.lineWidth = capturePressureToWidth(
      (prev.pressure + curr.pressure) / 2
    );

    if (i === 1) {
      ctx.lineTo(curr.x, curr.y);
    } else {
      const midX = (prev.x + curr.x) / 2;
      const midY = (prev.y + curr.y) / 2;
      ctx.quadraticCurveTo(prev.x, prev.y, midX, midY);
    }
  }

  ctx.stroke();
}

const GRID_Y = [0, 200, 400, 600, 812];
const GRID_X = [0, 187, 375];

function renderGridGuides(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.strokeStyle = "#e0e0e0";
  ctx.lineWidth = 0.5;
  ctx.font = "9px sans-serif";
  ctx.fillStyle = "#c0c0c0";

  for (const y of GRID_Y) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(SCREEN_WIDTH, y);
    ctx.stroke();
    if (y > 0 && y < SCREEN_HEIGHT) {
      ctx.fillText(String(y), 2, y - 2);
    }
  }

  for (const x of GRID_X) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, SCREEN_HEIGHT);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Count how many vertically-separated groups of strokes exist.
 * Two strokes are in the same group if their Y ranges are within gapThreshold
 * pixels of each other. This gives the API a concrete "expected shape count"
 * hint without relying on the model to count shapes itself.
 */
export function countStrokeGroups(strokes: Stroke[], gapThreshold = 6): number {
  if (strokes.length === 0) return 0;

  const intervals = strokes
    .filter((s) => s.points.length > 0)
    .map((s) => {
      const ys = s.points.map((p) => p.y);
      return { minY: Math.min(...ys), maxY: Math.max(...ys) };
    });

  if (intervals.length === 0) return 0;

  intervals.sort((a, b) => a.minY - b.minY);

  let groups = 1;
  let currentMaxY = intervals[0]!.maxY;

  for (let i = 1; i < intervals.length; i++) {
    const { minY, maxY } = intervals[i]!;
    if (minY > currentMaxY + gapThreshold) {
      groups++;
      currentMaxY = maxY;
    } else {
      currentMaxY = Math.max(currentMaxY, maxY);
    }
  }

  return groups;
}

/**
 * Render a screen's strokes into an offscreen canvas at 1x resolution
 * (375x812) with bold black strokes for optimal AI recognition.
 */
export function captureScreenAsBase64(
  strokes: Stroke[],
  _dpr: number
): string | null {
  if (strokes.length === 0) return null;

  const canvas = document.createElement("canvas");
  canvas.width = SCREEN_WIDTH;
  canvas.height = SCREEN_HEIGHT;

  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);

  renderGridGuides(ctx);

  for (const stroke of strokes) {
    renderStrokeForCapture(ctx, stroke);
  }

  const dataUrl = canvas.toDataURL("image/png");
  if (dataUrl.startsWith(DATA_URL_PREFIX)) {
    return dataUrl.slice(DATA_URL_PREFIX.length);
  }
  return dataUrl;
}
