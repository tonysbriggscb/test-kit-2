import { PREVIEW_GAP } from "../types";
import type { Stroke, Screen, FlowConnection, ShapeSuggestion } from "../types";

const MIN_LINE_WIDTH = 1;
const MAX_LINE_WIDTH = 6;

function pressureToWidth(pressure: number): number {
  return MIN_LINE_WIDTH + pressure * (MAX_LINE_WIDTH - MIN_LINE_WIDTH);
}

export interface RenderTransform {
  panX: number;
  panY: number;
  scale: number;
}

const IDENTITY: RenderTransform = { panX: 0, panY: 0, scale: 1 };

export function renderStroke(
  ctx: CanvasRenderingContext2D,
  stroke: Stroke,
  t: RenderTransform = IDENTITY,
  color: string = "#222"
) {
  const { points } = stroke;
  if (points.length < 2) return;

  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = color;
  ctx.lineWidth =
    pressureToWidth(points[0]!.pressure) * t.scale;

  ctx.beginPath();
  const p0x = points[0]!.x * t.scale + t.panX;
  const p0y = points[0]!.y * t.scale + t.panY;
  ctx.moveTo(p0x, p0y);

  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1]!;
    const curr = points[i]!;

    const cx = curr.x * t.scale + t.panX;
    const cy = curr.y * t.scale + t.panY;

    ctx.lineWidth =
      pressureToWidth((prev.pressure + curr.pressure) / 2) * t.scale;

    if (i === 1) {
      ctx.lineTo(cx, cy);
    } else {
      const px = prev.x * t.scale + t.panX;
      const py = prev.y * t.scale + t.panY;
      const midX = (px + cx) / 2;
      const midY = (py + cy) / 2;
      ctx.quadraticCurveTo(px, py, midX, midY);
    }
  }

  ctx.stroke();
}

// Outer device frame — large radius for a premium phone feel.
const FRAME_RADIUS = 44;
// Dark bezel thickness on left, right, and bottom.
export const BEZEL = 10;
// Dark header bar height (above the white content area) — drag handle + label.
export const NOTCH_H = 40;
// Dark frame colour.
const FRAME_COLOR = "#111827";

// The drag-handle / label region spans the full outer frame width so the user
// can grab the screen from anywhere along the top bar.
export function getNotchRect(screen: Screen) {
  return {
    x: screen.x - BEZEL,
    y: screen.y - NOTCH_H,
    width: screen.width + BEZEL * 2,
    height: NOTCH_H,
  };
}

// World-space bounding rect of the entire header bar (same as notch rect).
export function getHeaderRect(screen: Screen) {
  return getNotchRect(screen);
}

// World-space hit rect for the trash icon in the header.
export function getTrashRect(screen: Screen) {
  const outerLeft = screen.x - BEZEL;
  const outerWidth = screen.width + BEZEL * 2;
  const headerTop = screen.y - NOTCH_H;
  const iconCx = outerLeft + outerWidth - 28; // matches ix formula (without scale)
  const iconHalfSize = 10;
  return {
    x: iconCx - iconHalfSize,
    y: headerTop + NOTCH_H / 2 - iconHalfSize,
    width: iconHalfSize * 2,
    height: iconHalfSize * 2,
  };
}

// World-space hit rect for the screen label in the header.
export function getLabelRect(screen: Screen) {
  const outerLeft = screen.x - BEZEL;
  const outerWidth = screen.width + BEZEL * 2;
  const headerTop = screen.y - NOTCH_H;
  // Exclude the right ~40px where the trash icon sits.
  const trashZoneWidth = 40;
  return {
    x: outerLeft,
    y: headerTop,
    width: outerWidth - trashZoneWidth,
    height: NOTCH_H,
  };
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

export function renderScreenFrame(
  ctx: CanvasRenderingContext2D,
  screen: Screen,
  t: RenderTransform,
  _isActive: boolean,
  isHoveredTrash = false,
  isHoveredLabel = false
) {
  // Content area in canvas pixels
  const sx = screen.x * t.scale + t.panX;
  const sy = screen.y * t.scale + t.panY;
  const sw = screen.width * t.scale;
  const sh = screen.height * t.scale;

  // Outer device frame (bezel + header)
  const bz = BEZEL * t.scale;
  const nh = NOTCH_H * t.scale;
  const ox = sx - bz;           // outer left
  const oy = sy - nh;           // outer top (top of header)
  const ow = sw + bz * 2;       // outer width
  const oh = sh + nh + bz;      // outer height (header + content + bottom bezel)
  const r = FRAME_RADIUS * t.scale;

  // Drop shadow on the outer frame
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.35)";
  ctx.shadowBlur = 32 * t.scale;
  ctx.shadowOffsetY = 8 * t.scale;
  roundRect(ctx, ox, oy, ow, oh, r);
  ctx.fillStyle = FRAME_COLOR;
  ctx.fill();
  ctx.restore();

  // Outer frame (no shadow)
  roundRect(ctx, ox, oy, ow, oh, r);
  ctx.fillStyle = FRAME_COLOR;
  ctx.fill();

  // White content area — rounded corners matching the frame minus the bezel
  const cr = Math.max(0, r - bz);
  roundRect(ctx, sx, sy, sw, sh, cr);
  ctx.fillStyle = "#ffffff";
  ctx.fill();

  // Header: screen label centred, × delete icon on the right
  ctx.textBaseline = "middle";
  const headerMidY = oy + nh / 2;

  const labelSize = Math.max(9, 11 * t.scale);
  ctx.font = `500 ${labelSize}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.fillStyle = isHoveredLabel ? "#93c5fd" : "#ffffff";
  ctx.textAlign = "center";
  ctx.fillText(screen.label, ox + ow / 2, headerMidY);

  // Trash icon — drawn with canvas primitives so it scales with the viewport.
  const iconColor = isHoveredTrash ? "#93c5fd" : "#ffffff";
  const ic = 10 * t.scale;           // icon half-size reference unit
  const ix = ox + ow - 28 * t.scale; // icon centre-x
  const iy = headerMidY + 2 * t.scale; // icon centre-y
  const lw = Math.max(1, 1.25 * t.scale);

  ctx.strokeStyle = iconColor;
  ctx.lineWidth = lw;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Lid
  ctx.beginPath();
  ctx.moveTo(ix - ic * 0.65, iy - ic * 0.25);
  ctx.lineTo(ix + ic * 0.65, iy - ic * 0.25);
  ctx.stroke();

  // Handle on lid
  ctx.beginPath();
  ctx.moveTo(ix - ic * 0.25, iy - ic * 0.25);
  ctx.lineTo(ix - ic * 0.25, iy - ic * 0.55);
  ctx.lineTo(ix + ic * 0.25, iy - ic * 0.55);
  ctx.lineTo(ix + ic * 0.25, iy - ic * 0.25);
  ctx.stroke();

  // Body
  ctx.beginPath();
  ctx.moveTo(ix - ic * 0.55, iy - ic * 0.25);
  ctx.lineTo(ix - ic * 0.4, iy + ic * 0.65);
  ctx.lineTo(ix + ic * 0.4, iy + ic * 0.65);
  ctx.lineTo(ix + ic * 0.55, iy - ic * 0.25);
  ctx.stroke();

  // Centre vertical line inside body
  ctx.beginPath();
  ctx.moveTo(ix, iy - ic * 0.05);
  ctx.lineTo(ix, iy + ic * 0.5);
  ctx.stroke();

  ctx.lineCap = "butt";
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
}

export function renderScreenStrokes(
  ctx: CanvasRenderingContext2D,
  screen: Screen,
  t: RenderTransform,
  currentStroke?: Stroke,
  selectedStrokeId?: string | null,
  hoveredStrokeId?: string | null
) {
  const sx = screen.x * t.scale + t.panX;
  const sy = screen.y * t.scale + t.panY;
  const sw = screen.width * t.scale;
  const sh = screen.height * t.scale;
  const r = FRAME_RADIUS * t.scale;

  ctx.save();
  roundRect(ctx, sx, sy, sw, sh, r);
  ctx.clip();

  const strokeTransform: RenderTransform = {
    panX: screen.x * t.scale + t.panX,
    panY: screen.y * t.scale + t.panY,
    scale: t.scale,
  };

  for (const stroke of screen.strokes) {
    if (stroke.id === selectedStrokeId) {
      renderStroke(ctx, stroke, strokeTransform, "#3b82f6");
    } else {
      renderStroke(ctx, stroke, strokeTransform);
    }
  }

  if (currentStroke && currentStroke.points.length > 1) {
    renderStroke(ctx, currentStroke, strokeTransform);
  }

  const highlightId = selectedStrokeId ?? hoveredStrokeId;
  if (highlightId) {
    const stroke = screen.strokes.find((s) => s.id === highlightId);
    if (stroke && stroke.points.length > 0) {
      const PAD = 4;
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const p of stroke.points) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }

      const bx = (screen.x + minX - PAD) * t.scale + t.panX;
      const by = (screen.y + minY - PAD) * t.scale + t.panY;
      const bw = (maxX - minX + PAD * 2) * t.scale;
      const bh = (maxY - minY + PAD * 2) * t.scale;

      ctx.strokeStyle = highlightId === selectedStrokeId ? "#3b82f6" : "#93c5fd";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(bx, by, bw, bh);
      ctx.setLineDash([]);
    }
  }

  ctx.restore();
}

export function renderFlowArrow(
  ctx: CanvasRenderingContext2D,
  screens: Screen[],
  conn: FlowConnection,
  t: RenderTransform
) {
  const from = screens.find((s) => s.id === conn.fromScreenId);
  const to = screens.find((s) => s.id === conn.toScreenId);
  if (!from || !to) return;

  const fromX = (from.x + from.width) * t.scale + t.panX;
  const fromY = (from.y + from.height / 2) * t.scale + t.panY;
  const toX = to.x * t.scale + t.panX;
  const toY = (to.y + to.height / 2) * t.scale + t.panY;

  const cpOffset = Math.min(Math.abs(toX - fromX) * 0.4, 60 * t.scale);

  ctx.save();
  ctx.strokeStyle = "#3b82f6";
  ctx.lineWidth = 2 * t.scale;
  ctx.setLineDash([]);

  ctx.beginPath();
  ctx.moveTo(fromX, fromY);
  ctx.bezierCurveTo(
    fromX + cpOffset,
    fromY,
    toX - cpOffset,
    toY,
    toX,
    toY
  );
  ctx.stroke();

  // Arrowhead
  const arrowSize = 8 * t.scale;
  const angle = Math.atan2(toY - (toY), toX - (toX - cpOffset));
  ctx.fillStyle = "#2563eb";
  ctx.beginPath();
  ctx.moveTo(toX, toY);
  ctx.lineTo(
    toX - arrowSize * Math.cos(angle - Math.PI / 6),
    toY - arrowSize * Math.sin(angle - Math.PI / 6)
  );
  ctx.lineTo(
    toX - arrowSize * Math.cos(angle + Math.PI / 6),
    toY - arrowSize * Math.sin(angle + Math.PI / 6)
  );
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

/**
 * Returns the world-space Y origin for the design-preview frame that sits
 * below a given screen.
 */
export function getPreviewY(screen: Screen): number {
  return screen.y + screen.height + PREVIEW_GAP;
}

function renderPreviewFrame(
  ctx: CanvasRenderingContext2D,
  screen: Screen,
  t: RenderTransform
) {
  const previewY = getPreviewY(screen);
  const sx = screen.x * t.scale + t.panX;
  const sy = previewY * t.scale + t.panY;
  const sw = screen.width * t.scale;
  const sh = screen.height * t.scale;
  const r = FRAME_RADIUS * t.scale;

  const labelSize = Math.max(12, 13 * t.scale);
  ctx.font = `500 ${labelSize}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.fillStyle = "#2563eb";
  ctx.textAlign = "center";
  ctx.fillText(
    `${screen.label} — Design`,
    sx + sw / 2,
    sy - 28 * t.scale + labelSize
  );

  ctx.save();
  ctx.shadowColor = "rgba(37, 99, 235, 0.10)";
  ctx.shadowBlur = 24 * t.scale;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 4 * t.scale;

  roundRect(ctx, sx, sy, sw, sh, r);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.restore();

  roundRect(ctx, sx, sy, sw, sh, r);
  ctx.strokeStyle = "#3b82f6";
  ctx.lineWidth = 1.5 * t.scale;
  ctx.setLineDash([6 * t.scale, 4 * t.scale]);
  ctx.stroke();
  ctx.setLineDash([]);

  const sbH = 44 * t.scale;
  const sbY = sy + sbH * 0.55;
  const sbFontSize = Math.max(8, 11 * t.scale);
  ctx.font = `600 ${sbFontSize}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.fillStyle = "#1a1a1a";
  ctx.textAlign = "left";
  ctx.fillText("9:41", sx + 24 * t.scale, sbY);

  const homeW = 134 * t.scale;
  const homeH = 5 * t.scale;
  const homeR = homeH / 2;
  const homeX = sx + (sw - homeW) / 2;
  const homeY = sy + sh - 34 * t.scale * 0.6;
  roundRect(ctx, homeX, homeY, homeW, homeH, homeR);
  ctx.fillStyle = "#1a1a1a";
  ctx.fill();

  ctx.textAlign = "left";
}

/**
 * Draws a dashed connector line from a drawing screen down to its
 * design-preview frame.
 */
function renderPreviewConnector(
  ctx: CanvasRenderingContext2D,
  screen: Screen,
  t: RenderTransform
) {
  const cx = (screen.x + screen.width / 2) * t.scale + t.panX;
  const topY = (screen.y + screen.height) * t.scale + t.panY;
  const bottomY = getPreviewY(screen) * t.scale + t.panY;

  ctx.save();
  ctx.strokeStyle = "#93c5fd";
  ctx.lineWidth = 1.5 * t.scale;
  ctx.setLineDash([4 * t.scale, 4 * t.scale]);
  ctx.beginPath();
  ctx.moveTo(cx, topY);
  ctx.lineTo(cx, bottomY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}


export function renderShapeSuggestion(
  ctx: CanvasRenderingContext2D,
  suggestion: ShapeSuggestion,
  screen: Screen,
  t: RenderTransform
) {
  const pts = suggestion.idealPoints;
  if (pts.length < 2) return;

  ctx.save();

  const sx = screen.x * t.scale + t.panX;
  const sy = screen.y * t.scale + t.panY;
  const sw = screen.width * t.scale;
  const sh = screen.height * t.scale;
  const r = FRAME_RADIUS * t.scale;

  roundRect(ctx, sx, sy, sw, sh, r);
  ctx.clip();

  const isLive = suggestion.originalStrokeId === "__live__";

  ctx.globalAlpha = isLive ? 0.3 : 0.45;
  ctx.strokeStyle = "#3b82f6";
  ctx.lineWidth = (isLive ? 2 : 2.5) * t.scale;
  if (!isLive) {
    ctx.setLineDash([6 * t.scale, 4 * t.scale]);
  }
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (!isLive) {
    ctx.shadowColor = "rgba(59, 130, 246, 0.35)";
    ctx.shadowBlur = 6 * t.scale;
  }

  const offsetX = screen.x * t.scale + t.panX;
  const offsetY = screen.y * t.scale + t.panY;

  ctx.beginPath();
  ctx.moveTo(pts[0]!.x * t.scale + offsetX, pts[0]!.y * t.scale + offsetY);

  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i]!.x * t.scale + offsetX, pts[i]!.y * t.scale + offsetY);
  }

  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

/**
 * Full workspace redraw: fills background, renders all screen frames, strokes,
 * flow arrows, and the add-screen button.
 */
export function renderWorkspace(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  screens: Screen[],
  connections: FlowConnection[],
  activeScreenId: string,
  t: RenderTransform,
  currentStroke?: Stroke,
  currentStrokeScreenId?: string,
  selectedStrokeId?: string | null,
  hoveredStrokeId?: string | null,
  hoveredTrashScreenId?: string | null,
  hoveredLabelScreenId?: string | null,
  shapeSuggestion?: ShapeSuggestion | null,
  activeScreenHasOverlayComps?: boolean
) {
  ctx.clearRect(0, 0, canvasW, canvasH);
  ctx.fillStyle = "#f0f0f3";
  ctx.fillRect(0, 0, canvasW, canvasH);

  for (const screen of screens) {
    if (screen.id === activeScreenId) continue;
    renderScreenFrame(ctx, screen, t, false, screen.id === hoveredTrashScreenId, screen.id === hoveredLabelScreenId);
    renderScreenStrokes(ctx, screen, t);

    if (screen.components.length > 0) {
      renderPreviewConnector(ctx, screen, t);
      renderPreviewFrame(ctx, screen, t);
    }
  }

  const active = screens.find((s) => s.id === activeScreenId);
  if (active) {
    renderScreenFrame(ctx, active, t, true, active.id === hoveredTrashScreenId, active.id === hoveredLabelScreenId);
    const cs =
      currentStrokeScreenId === active.id ? currentStroke : undefined;
    renderScreenStrokes(ctx, active, t, cs, selectedStrokeId, hoveredStrokeId);

    if (active.components.length > 0 || activeScreenHasOverlayComps) {
      renderPreviewConnector(ctx, active, t);
      renderPreviewFrame(ctx, active, t);
    }
  }

  for (const conn of connections) {
    renderFlowArrow(ctx, screens, conn, t);
  }

  if (shapeSuggestion) {
    const sugScreen = screens.find((s) => s.id === shapeSuggestion.screenId);
    if (sugScreen) {
      renderShapeSuggestion(ctx, shapeSuggestion, sugScreen, t);
    }
  }
}
