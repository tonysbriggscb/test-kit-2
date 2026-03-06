import { useCallback, useRef, useState } from "react";
import type { Point, Stroke, Screen, FlowConnection, AssistMode, ShapeSuggestion } from "../types";
import { renderWorkspace, getNotchRect, getTrashRect, getLabelRect } from "../utils/strokeRenderer";
import type { ViewportTransform } from "./useCanvasTransform";
import { smoothPointRealtime, smoothPoints, detectShape, detectShapeLive } from "../utils/strokeSmoothing";

const DEFAULT_PRESSURE = 0.5;
const MIN_LINE_WIDTH = 1;
const MAX_LINE_WIDTH = 6;

function pressureToWidth(pressure: number): number {
  return MIN_LINE_WIDTH + pressure * (MAX_LINE_WIDTH - MIN_LINE_WIDTH);
}


interface UseDrawingConfig {
  transform: ViewportTransform;
  screens: Screen[];
  activeScreenId: string;
  connections: FlowConnection[];
  assistMode: AssistMode;
  onAddStroke: (screenId: string, stroke: Stroke) => void;
  onMoveStroke: (screenId: string, strokeId: string, dx: number, dy: number) => void;
  onCommitStrokeMove: (screenId: string, strokeId: string, totalDx: number, totalDy: number) => void;
  onActivateScreen: (id: string) => void;
  onMoveScreen: (id: string, x: number, y: number) => void;
  onRenameScreen?: (screenId: string) => void;
  onShapeSuggestion?: (suggestion: ShapeSuggestion | null) => void;
}

const HIT_TOLERANCE = 8;

function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function hitTestStroke(stroke: Stroke, localX: number, localY: number, tolerance: number): boolean {
  const pts = stroke.points;
  for (let i = 1; i < pts.length; i++) {
    if (distToSegment(localX, localY, pts[i - 1]!.x, pts[i - 1]!.y, pts[i]!.x, pts[i]!.y) <= tolerance) {
      return true;
    }
  }
  return false;
}

export function useDrawing(config: UseDrawingConfig) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const currentStrokeRef = useRef<Point[]>([]);
  const rawPointsRef = useRef<Point[]>([]);
  const isDrawingRef = useRef(false);
  const liveGhostRef = useRef<ShapeSuggestion | null>(null);
  const lastDetectTimeRef = useRef(0);
  const committedBridgeRef = useRef<Stroke | undefined>(undefined);
  const [canvasCursor, setCanvasCursor] = useState<string | undefined>(undefined);
  const [selectedStrokeId, setSelectedStrokeId] = useState<string | null>(null);
  const [hoveredStrokeId, setHoveredStrokeId] = useState<string | null>(null);
  const [hoveredTrashScreenId, setHoveredTrashScreenId] = useState<string | null>(null);
  const [hoveredLabelScreenId, setHoveredLabelScreenId] = useState<string | null>(null);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const strokeDragRef = useRef<{
    strokeId: string;
    screenId: string;
    startLocalX: number;
    startLocalY: number;
    lastDx: number;
    lastDy: number;
  } | null>(null);
  const screenDragRef = useRef<{
    screenId: string;
    startWorldX: number;
    startWorldY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const configRef = useRef(config);
  configRef.current = config;

  const screenToWorld = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>): Point => {
      const canvas = canvasRef.current;
      if (!canvas) return { x: 0, y: 0, pressure: DEFAULT_PRESSURE };

      const rect = canvas.getBoundingClientRect();
      const t = configRef.current.transform;

      return {
        x: (e.clientX - rect.left - t.panX) / t.scale,
        y: (e.clientY - rect.top - t.panY) / t.scale,
        pressure: e.pressure > 0 ? e.pressure : DEFAULT_PRESSURE,
      };
    },
    []
  );

  function hitTestScreen(worldX: number, worldY: number): Screen | null {
    const { screens } = configRef.current;
    for (const s of screens) {
      if (
        worldX >= s.x &&
        worldX <= s.x + s.width &&
        worldY >= s.y &&
        worldY <= s.y + s.height
      ) {
        return s;
      }
    }
    return null;
  }

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      e.preventDefault();
      const canvas = canvasRef.current;
      if (!canvas) return;

      const world = screenToWorld(e);

      // Check notches first — they sit above screen bounds, so hitTestScreen won't catch them.
      for (const screen of configRef.current.screens) {
        const notch = getNotchRect(screen);
        if (
          world.x >= notch.x &&
          world.x <= notch.x + notch.width &&
          world.y >= notch.y &&
          world.y <= notch.y + notch.height
        ) {
          canvas.setPointerCapture(e.pointerId);
          setCanvasCursor("grabbing");
          configRef.current.onActivateScreen(screen.id);
          screenDragRef.current = {
            screenId: screen.id,
            startWorldX: world.x,
            startWorldY: world.y,
            origX: screen.x,
            origY: screen.y,
          };
          return;
        }
      }

      const hitScreen = hitTestScreen(world.x, world.y);
      if (!hitScreen) {
        setSelectedStrokeId(null);
        return;
      }

      configRef.current.onActivateScreen(hitScreen.id);

      const localX = world.x - hitScreen.x;
      const localY = world.y - hitScreen.y;

      const hitStroke = [...hitScreen.strokes].reverse().find(
        (s) => hitTestStroke(s, localX, localY, HIT_TOLERANCE)
      );

      if (hitStroke) {
        canvas.setPointerCapture(e.pointerId);
        setCanvasCursor("grabbing");
        setSelectedStrokeId(hitStroke.id);
        strokeDragRef.current = {
          strokeId: hitStroke.id,
          screenId: hitScreen.id,
          startLocalX: localX,
          startLocalY: localY,
          lastDx: 0,
          lastDy: 0,
        };
        pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
        return;
      }

      const localPoint: Point = {
        x: localX,
        y: localY,
        pressure: world.pressure,
      };

      pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
      isDrawingRef.current = true;
      currentStrokeRef.current = [localPoint];
      rawPointsRef.current = [localPoint];

      configRef.current.onShapeSuggestion?.(null);
      liveGhostRef.current = null;
      committedBridgeRef.current = undefined;
    },
    [screenToWorld]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (strokeDragRef.current) {
        const world = screenToWorld(e);
        const d = strokeDragRef.current;
        const screen = configRef.current.screens.find((s) => s.id === d.screenId);
        if (!screen) return;
        const localX = world.x - screen.x;
        const localY = world.y - screen.y;
        const dx = localX - d.startLocalX;
        const dy = localY - d.startLocalY;
        const incrementDx = dx - d.lastDx;
        const incrementDy = dy - d.lastDy;
        d.lastDx = dx;
        d.lastDy = dy;
        configRef.current.onMoveStroke(d.screenId, d.strokeId, incrementDx, incrementDy);
        return;
      }

      if (screenDragRef.current) {
        const world = screenToWorld(e);
        const d = screenDragRef.current;
        configRef.current.onMoveScreen(
          d.screenId,
          d.origX + (world.x - d.startWorldX),
          d.origY + (world.y - d.startWorldY)
        );
        return;
      }

      if (!isDrawingRef.current) {
        const world = screenToWorld(e);

        const hitTrashScreen = configRef.current.screens.find((screen) => {
          const r = getTrashRect(screen);
          return world.x >= r.x && world.x <= r.x + r.width && world.y >= r.y && world.y <= r.y + r.height;
        });
        const hitLabelScreen = !hitTrashScreen && configRef.current.screens.find((screen) => {
          const r = getLabelRect(screen);
          return world.x >= r.x && world.x <= r.x + r.width && world.y >= r.y && world.y <= r.y + r.height;
        });

        setHoveredTrashScreenId(hitTrashScreen?.id ?? null);
        setHoveredLabelScreenId(hitLabelScreen ? hitLabelScreen.id : null);

        const overHeader = hitTrashScreen != null || hitLabelScreen != null;
        const overDragHandle = !overHeader && configRef.current.screens.some((screen) => {
          const n = getNotchRect(screen);
          return world.x >= n.x && world.x <= n.x + n.width && world.y >= n.y && world.y <= n.y + n.height;
        });

        if (hitTrashScreen || hitLabelScreen) {
          setCanvasCursor("pointer");
          setHoveredStrokeId(null);
        } else if (overDragHandle) {
          setCanvasCursor("grab");
          setHoveredStrokeId(null);
        } else {
          const { screens, activeScreenId } = configRef.current;
          const screen = screens.find((s) => s.id === activeScreenId);
          if (screen) {
            const localX = world.x - screen.x;
            const localY = world.y - screen.y;
            const inBounds = localX >= 0 && localX <= screen.width && localY >= 0 && localY <= screen.height;
            if (inBounds) {
              const hit = [...screen.strokes].reverse().find((s) => hitTestStroke(s, localX, localY, HIT_TOLERANCE));
              setHoveredStrokeId(hit?.id ?? null);
              setCanvasCursor(hit ? "pointer" : undefined);
            } else {
              setHoveredStrokeId(null);
              setCanvasCursor(undefined);
            }
          } else {
            setHoveredStrokeId(null);
            setCanvasCursor(undefined);
          }
        }
      }

      if (!isDrawingRef.current) return;

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (!ctx) return;

      const world = screenToWorld(e);
      const { activeScreenId, screens, transform: t } = configRef.current;
      const active = screens.find((s) => s.id === activeScreenId);
      if (!active) return;

      // Clamp to screen bounds
      const clampedX = Math.max(0, Math.min(active.width, world.x - active.x));
      const clampedY = Math.max(0, Math.min(active.height, world.y - active.y));

      const localPoint: Point = {
        x: clampedX,
        y: clampedY,
        pressure: world.pressure,
      };

      rawPointsRef.current.push(localPoint);

      const assist = configRef.current.assistMode;
      if (assist !== "off") {
        const smoothed = smoothPointRealtime(rawPointsRef.current, 4);
        currentStrokeRef.current.push(smoothed);
      } else {
        currentStrokeRef.current.push(localPoint);
      }

      if (assist === "smooth+suggest" && rawPointsRef.current.length >= 10) {
        const now = Date.now();
        if (now - lastDetectTimeRef.current > 80) {
          lastDetectTimeRef.current = now;
          liveGhostRef.current = detectShapeLive(
            rawPointsRef.current,
            configRef.current.activeScreenId
          );
        }
      }

      const points = currentStrokeRef.current;
      if (points.length >= 2) {
        const dpr = window.devicePixelRatio || 1;
        const cw = canvas!.width / dpr;
        const ch = canvas!.height / dpr;
        const inProgress = { id: "__in_progress__", points };
        renderWorkspace(
          ctx, cw, ch,
          configRef.current.screens,
          configRef.current.connections,
          activeScreenId, t,
          inProgress, activeScreenId,
          null, null, null, null,
          assist === "smooth+suggest" ? liveGhostRef.current : null
        );
      }
    },
    [screenToWorld]
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (strokeDragRef.current) {
        const canvas = canvasRef.current;
        if (canvas) canvas.releasePointerCapture(e.pointerId);
        setCanvasCursor("pointer");

        const downPos = pointerDownPosRef.current;
        pointerDownPosRef.current = null;
        const dx = downPos ? e.clientX - downPos.x : 0;
        const dy = downPos ? e.clientY - downPos.y : 0;
        const wasClick = Math.hypot(dx, dy) < 4;

        if (wasClick) {
          setSelectedStrokeId(strokeDragRef.current.strokeId);
        }

        const { screenId, strokeId, lastDx, lastDy } = strokeDragRef.current;
        configRef.current.onCommitStrokeMove(screenId, strokeId, lastDx, lastDy);

        strokeDragRef.current = null;
        return;
      }

      if (screenDragRef.current) {
        const canvas = canvasRef.current;
        if (canvas) canvas.releasePointerCapture(e.pointerId);
        setCanvasCursor(undefined);
        screenDragRef.current = null;
        return;
      }

      if (!isDrawingRef.current) return;

      const canvas = canvasRef.current;
      if (canvas) {
        canvas.releasePointerCapture(e.pointerId);
      }

      isDrawingRef.current = false;
      const smoothedPts = [...currentStrokeRef.current];
      const actualRawPts = [...rawPointsRef.current];
      currentStrokeRef.current = [];
      rawPointsRef.current = [];

      const downPos = pointerDownPosRef.current;
      pointerDownPosRef.current = null;
      const dx = downPos ? e.clientX - downPos.x : 0;
      const dy = downPos ? e.clientY - downPos.y : 0;
      const isClick = Math.hypot(dx, dy) < 4;

      if (isClick) {
        const world = screenToWorld(e);
        const { screens, activeScreenId } = configRef.current;
        const screen = screens.find((s) => s.id === activeScreenId);
        if (screen) {
          const localX = world.x - screen.x;
          const localY = world.y - screen.y;
          const hit = [...screen.strokes].reverse().find((s) => hitTestStroke(s, localX, localY, HIT_TOLERANCE));
          setSelectedStrokeId(hit?.id ?? null);
        }
        return;
      }

      const ptsForCommit = actualRawPts.length > 1 ? actualRawPts : smoothedPts;
      if (ptsForCommit.length > 1) {
        setSelectedStrokeId(null);

        const assist = configRef.current.assistMode;
        const smoothed = assist !== "off" ? smoothPoints(ptsForCommit, 1) : ptsForCommit;

        let finalPoints = smoothed;
        if (assist === "smooth+suggest") {
          const suggestion = detectShape(
            ptsForCommit,
            "__commit__",
            configRef.current.activeScreenId
          );
          if (suggestion) {
            finalPoints = suggestion.idealPoints;
          } else if (liveGhostRef.current) {
            finalPoints = liveGhostRef.current.idealPoints;
          }
          liveGhostRef.current = null;
        }

        const strokeId = `s_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        committedBridgeRef.current = { id: strokeId, points: finalPoints };

        configRef.current.onAddStroke(
          configRef.current.activeScreenId,
          { id: strokeId, points: finalPoints }
        );
      }
    },
    [screenToWorld]
  );

  const getCssDimensions = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return { w: 0, h: 0 };
    const dpr = window.devicePixelRatio || 1;
    return { w: canvas.width / dpr, h: canvas.height / dpr };
  }, []);

  const redrawAll = useCallback(
    (
      t: ViewportTransform,
      screens: Screen[],
      connections: FlowConnection[],
      activeScreenId: string,
      selStrokeId?: string | null,
      hoverStrokeId?: string | null,
      hoverTrashScreenId?: string | null,
      hoverLabelScreenId?: string | null,
      shapeSuggestion?: ShapeSuggestion | null,
      activeHasOverlayComps?: boolean
    ) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (!ctx) return;

      const { w, h } = getCssDimensions();

      if (committedBridgeRef.current && !isDrawingRef.current) {
        const activeScreen = screens.find((s) => s.id === activeScreenId);
        if (activeScreen?.strokes.some((s) => s.id === committedBridgeRef.current!.id)) {
          committedBridgeRef.current = undefined;
        }
      }

      const inProgressStroke =
        currentStrokeRef.current.length > 1
          ? { id: "__in_progress__", points: currentStrokeRef.current }
          : committedBridgeRef.current;

      const effectiveSuggestion = isDrawingRef.current
        ? liveGhostRef.current
        : shapeSuggestion;

      renderWorkspace(
        ctx,
        w,
        h,
        screens,
        connections,
        activeScreenId,
        t,
        inProgressStroke,
        activeScreenId,
        selStrokeId,
        hoverStrokeId,
        hoverTrashScreenId,
        hoverLabelScreenId,
        effectiveSuggestion,
        activeHasOverlayComps
      );
    },
    [getCssDimensions]
  );

  const handleDoubleClick = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const t = configRef.current.transform;
      const worldX = (e.clientX - rect.left - t.panX) / t.scale;
      const worldY = (e.clientY - rect.top - t.panY) / t.scale;

      for (const screen of configRef.current.screens) {
        const n = getNotchRect(screen);
        if (
          worldX >= n.x &&
          worldX <= n.x + n.width &&
          worldY >= n.y &&
          worldY <= n.y + n.height
        ) {
          configRef.current.onRenameScreen?.(screen.id);
          return;
        }
      }
    },
    []
  );

  const clearStrokeSelection = useCallback(() => setSelectedStrokeId(null), []);

  const clearCommittedBridge = useCallback(() => {
    committedBridgeRef.current = undefined;
  }, []);

  return {
    canvasRef,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handleDoubleClick,
    redrawAll,
    canvasCursor,
    selectedStrokeId,
    clearStrokeSelection,
    clearCommittedBridge,
    hoveredStrokeId,
    hoveredTrashScreenId,
    hoveredLabelScreenId,
  };
}
