import { useEffect, useCallback } from "react";

interface SketchCanvasProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  onPointerDown?: (e: React.PointerEvent<HTMLCanvasElement>) => void;
  onPointerMove?: (e: React.PointerEvent<HTMLCanvasElement>) => void;
  onPointerUp?: (e: React.PointerEvent<HTMLCanvasElement>) => void;
  onStrokeActivity?: () => void;
  onDoubleClick?: (e: React.MouseEvent<HTMLCanvasElement>) => void;
  cursor?: string;
}

export function SketchCanvas({
  canvasRef,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onStrokeActivity,
  onDoubleClick,
  cursor,
}: SketchCanvasProps) {
  const initCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const parent = canvas.parentElement;
    if (!parent) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = parent.getBoundingClientRect();

    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${rect.height}px`;

    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.scale(dpr, dpr);
      ctx.fillStyle = "#f0f0f3";
      ctx.fillRect(0, 0, rect.width, rect.height);
    }
  }, [canvasRef]);

  useEffect(() => {
    initCanvas();

    const handleResize = () => initCanvas();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [initCanvas]);

  const handleDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      onPointerDown?.(e);
      onStrokeActivity?.();
    },
    [onPointerDown, onStrokeActivity]
  );

  const handleMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      onPointerMove?.(e);
      if (e.pressure > 0) {
        onStrokeActivity?.();
      }
    },
    [onPointerMove, onStrokeActivity]
  );

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={onPointerDown ? handleDown : undefined}
      onPointerMove={onPointerMove ? handleMove : undefined}
      onPointerUp={onPointerUp}
      onPointerLeave={onPointerUp}
      onDoubleClick={onDoubleClick}
      style={{
        display: "block",
        cursor: cursor ?? (onPointerDown ? "crosshair" : "inherit"),
        touchAction: "none",
      }}
    />
  );
}
