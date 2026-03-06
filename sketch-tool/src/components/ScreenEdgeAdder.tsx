import { useState, useRef, useEffect, useCallback } from "react";
import type { Screen } from "../types";
import type { ViewportTransform } from "../hooks/useCanvasTransform";
import { SCREEN_WIDTH, SCREEN_HEIGHT } from "../types"; // SCREEN_HEIGHT used for ghost frame sizing

interface ScreenEdgeAdderProps {
  screens: Screen[];
  transform: ViewportTransform;
  onAddAdjacentTo: (screenId: string, side: "left" | "right" | "top") => void;
  // clientX/Y of the drop point — the parent converts these to world coords.
  onLinkNewScreen: (fromScreenId: string, clientX: number, clientY: number) => void;
}

type Side = "left" | "right" | "top";
type HoveredEdge = { screenId: string; side: Side } | null;

const BUTTON_SIZE = 28;
const HOVER_ZONE = 56;
const DRAG_THRESHOLD = 8;

interface DragState {
  screenId: string;
  side: Side;
  // Viewport-local origin of the arrow (relative to the canvasWrapper).
  arrowOriginX: number;
  arrowOriginY: number;
  startClientX: number;
  startClientY: number;
  currentClientX: number;
  currentClientY: number;
  hasMoved: boolean;
}

export function ScreenEdgeAdder({
  screens,
  transform,
  onAddAdjacentTo,
  onLinkNewScreen,
}: ScreenEdgeAdderProps) {
  const [hovered, setHovered] = useState<HoveredEdge>(null);
  // dragPos drives ghost re-renders; drag logic lives entirely in the ref.
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const { panX, panY, scale } = transform;

  const toVp = (worldX: number, worldY: number) => ({
    x: worldX * scale + panX,
    y: worldY * scale + panY,
  });

  // Convert a client-space point to canvasWrapper-local coords.
  const clientToLocal = useCallback((clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x: clientX, y: clientY };
    return { x: clientX - rect.left, y: clientY - rect.top };
  }, []);

  useEffect(() => {
    if (!dragPos) return;

    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const dx = e.clientX - d.startClientX;
      const dy = e.clientY - d.startClientY;
      d.hasMoved = Math.sqrt(dx * dx + dy * dy) > DRAG_THRESHOLD;
      d.currentClientX = e.clientX;
      d.currentClientY = e.clientY;
      setDragPos({ x: e.clientX, y: e.clientY });
    };

    const onUp = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      dragRef.current = null;
      setDragPos(null);
      setHovered(null);

      if (d.hasMoved) {
        onLinkNewScreen(d.screenId, e.clientX, e.clientY);
      } else {
        onAddAdjacentTo(d.screenId, d.side);
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [dragPos, onAddAdjacentTo, onLinkNewScreen]);

  const currentLocal = dragPos ? clientToLocal(dragPos.x, dragPos.y) : null;
  const ghostVpW = SCREEN_WIDTH * scale;
  const ghostVpH = SCREEN_HEIGHT * scale;

  return (
    <div
      ref={containerRef}
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        overflow: "visible",
      }}
    >
      {/* SVG layer for the drag arrow preview */}
      {dragRef.current && currentLocal && (
        <svg
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            overflow: "visible",
            pointerEvents: "none",
            zIndex: 20,
          }}
        >
          <line
            x1={dragRef.current.arrowOriginX}
            y1={dragRef.current.arrowOriginY}
            x2={currentLocal.x}
            y2={currentLocal.y}
            stroke="#3b82f6"
            strokeWidth={2}
            strokeDasharray="6 4"
          />
          {/* Arrowhead */}
            <circle cx={currentLocal.x} cy={currentLocal.y} r={5} fill="#3b82f6" />
        </svg>
      )}

      {/* Ghost phone frame at cursor */}
      {dragRef.current?.hasMoved && currentLocal && (
        <div
          style={{
            position: "absolute",
            left: currentLocal.x - ghostVpW / 2,
            top: currentLocal.y - ghostVpH / 2,
            width: ghostVpW,
            height: ghostVpH,
            borderRadius: 44 * scale,
            border: "2px dashed #3b82f6",
            background: "rgba(59, 130, 246, 0.06)",
            pointerEvents: "none",
            zIndex: 19,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <span style={{ color: "#3b82f6", fontSize: 13 * scale, fontWeight: 500, opacity: 0.7 }}>
            New Screen
          </span>
        </div>
      )}

      {/* Edge hover zones + buttons */}
      {screens.map((screen) => {
        const tl = toVp(screen.x, screen.y);
        const br = toVp(screen.x + screen.width, screen.y + screen.height);
        const vpH = br.y - tl.y;
        const midY = tl.y + vpH / 2;

        const edges: Array<{
          side: Side;
          zoneStyle: React.CSSProperties;
          btnX: number;
          btnY: number;
          originX: number;
          originY: number;
        }> = [
          {
            side: "right",
            zoneStyle: { left: br.x, top: tl.y, width: HOVER_ZONE, height: vpH },
            btnX: br.x + 10,
            btnY: midY - BUTTON_SIZE / 2,
            originX: br.x,
            originY: midY,
          },
          {
            side: "left",
            zoneStyle: { left: tl.x - HOVER_ZONE, top: tl.y, width: HOVER_ZONE, height: vpH },
            btnX: tl.x - 10 - BUTTON_SIZE,
            btnY: midY - BUTTON_SIZE / 2,
            originX: tl.x,
            originY: midY,
          },
        ];

        return edges.map(({ side, zoneStyle, btnX, btnY, originX, originY }) => {
          const isHovered = hovered?.screenId === screen.id && hovered?.side === side;

          return (
            <div key={`${screen.id}-${side}`}>
              <div
                style={{
                  position: "absolute",
                  ...zoneStyle,
                  zIndex: 5,
                  cursor: "copy",
                  pointerEvents: "all",
                }}
                onMouseEnter={() => { if (!dragRef.current) setHovered({ screenId: screen.id, side }); }}
                onMouseLeave={() => { if (!dragRef.current) setHovered(null); }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                  dragRef.current = {
                    screenId: screen.id,
                    side,
                    arrowOriginX: originX,
                    arrowOriginY: originY,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    currentClientX: e.clientX,
                    currentClientY: e.clientY,
                    hasMoved: false,
                  };
                  setDragPos({ x: e.clientX, y: e.clientY });
                }}
              />

              {isHovered && !dragRef.current && (
                <div
                  style={{
                    position: "absolute",
                    left: btnX,
                    top: btnY,
                    width: BUTTON_SIZE,
                    height: BUTTON_SIZE,
                    borderRadius: "50%",
                    background: "#2563eb",
                    color: "#fff",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    boxShadow: "0 2px 10px rgba(37,99,235,0.5)",
                    cursor: "copy",
                    zIndex: 6,
                    pointerEvents: "none",
                    userSelect: "none",
                  }}
                >
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                    <line x1="6" y1="1" x2="6" y2="11" stroke="white" strokeWidth="2" strokeLinecap="round" />
                    <line x1="1" y1="6" x2="11" y2="6" stroke="white" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                </div>
              )}
            </div>
          );
        });
      })}
    </div>
  );
}
