import { useState, useCallback, useRef, useEffect } from "react";

const MIN_SCALE = 0.1;
const MAX_SCALE = 5;
const ZOOM_STEP = 1.08;

export interface ViewportTransform {
  panX: number;
  panY: number;
  scale: number;
}

export function useCanvasTransform() {
  const [transform, setTransform] = useState<ViewportTransform>({
    panX: 0,
    panY: 0,
    scale: 1,
  });
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{
    x: number;
    y: number;
    panX: number;
    panY: number;
  } | null>(null);

  const clampScale = (s: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, s));

  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      e.preventDefault();

      if (e.ctrlKey || e.metaKey) {
        const rect = e.currentTarget.getBoundingClientRect();
        const cx = e.clientX - rect.left;
        const cy = e.clientY - rect.top;

        setTransform((prev) => {
          const factor = e.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP;
          const newScale = clampScale(prev.scale * factor);
          const ratio = newScale / prev.scale;
          return {
            scale: newScale,
            panX: cx - (cx - prev.panX) * ratio,
            panY: cy - (cy - prev.panY) * ratio,
          };
        });
      } else {
        setTransform((prev) => ({
          ...prev,
          panX: prev.panX - e.deltaX,
          panY: prev.panY - e.deltaY,
        }));
      }
    },
    []
  );

  const zoomIn = useCallback(() => {
    setTransform((prev) => ({
      ...prev,
      scale: clampScale(prev.scale * ZOOM_STEP),
    }));
  }, []);

  const zoomOut = useCallback(() => {
    setTransform((prev) => ({
      ...prev,
      scale: clampScale(prev.scale / ZOOM_STEP),
    }));
  }, []);

  const resetView = useCallback(() => {
    setTransform({ panX: 0, panY: 0, scale: 1 });
  }, []);

  const [isActivePan, setIsActivePan] = useState(false);

  const startPan = useCallback(
    (e: React.PointerEvent) => {
      setIsActivePan(true);
      panStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        panX: transform.panX,
        panY: transform.panY,
      };
    },
    [transform.panX, transform.panY]
  );

  const onPanMove = useCallback((e: React.PointerEvent) => {
    if (!panStartRef.current) return;
    const { x, y, panX, panY } = panStartRef.current;
    setTransform((prev) => ({
      ...prev,
      panX: panX + (e.clientX - x),
      panY: panY + (e.clientY - y),
    }));
  }, []);

  const endPan = useCallback(() => {
    panStartRef.current = null;
    setIsActivePan(false);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space" && !e.repeat) {
        e.preventDefault();
        setIsPanning(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        setIsPanning(false);
        panStartRef.current = null;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  return {
    transform,
    setTransform,
    isPanning,
    isActivePan,
    handleWheel,
    zoomIn,
    zoomOut,
    resetView,
    startPan,
    onPanMove,
    endPan,
  };
}
