import { useState, useCallback, useEffect, useRef } from "react";
import { useDrawing } from "./hooks/useDrawing";
import { useScreens } from "./hooks/useScreens";
import { useCanvasTransform } from "./hooks/useCanvasTransform";

import { useApiKey } from "./hooks/useApiKey";
import { captureScreenAsBase64, countStrokeGroups } from "./services/canvasCapture";
import { recognizeComponents } from "./services/anthropic";
import { SketchCanvas } from "./components/SketchCanvas";
import { Toolbar } from "./components/Toolbar";
import { ComponentPreviewOverlay } from "./components/ComponentPreviewOverlay";
import { SettingsModal } from "./components/SettingsModal";
import { ScreenEdgeAdder } from "./components/ScreenEdgeAdder";
import { SCREEN_WIDTH, SCREEN_HEIGHT, PREVIEW_GAP } from "./types";
import type { AssistMode } from "./types";
import { NOTCH_H, BEZEL } from "./utils/strokeRenderer";
import { ThemeProvider } from "@coinbase/cds-web/system/ThemeProvider";
import { PortalProvider } from "@coinbase/cds-web/overlays/PortalProvider";
import { coinbaseTheme } from "@coinbase/cds-web/themes/coinbaseTheme";

export function App() {
  const { apiKey, setApiKey, hasApiKey } = useApiKey();
  const {
    transform,
    isPanning,
    isActivePan,
    handleWheel,
    zoomIn,
    zoomOut,
    resetView,
    startPan,
    onPanMove,
    endPan,
    setTransform,
  } = useCanvasTransform();
  const {
    screens,
    activeScreenId,
    activeScreen,
    connections,
    hasStrokes,
    setActiveScreenId,
    addScreenAdjacentTo,
    addScreenLinkedFrom,
    removeScreen,
    addStroke,
    undo,
    removeStroke,
    moveStroke,
    commitStrokeMove,
    clearScreen,
    setScreenComponents,
    removeComponents,
    restoreComponents,
    moveScreen,
    renameScreen,
    addConnection,
  } = useScreens();

  const [editingScreenId, setEditingScreenId] = useState<string | null>(null);
  const [editingLabel, setEditingLabel] = useState("");
  const editInputRef = useRef<HTMLInputElement>(null);

  const [assistMode, setAssistMode] = useState<AssistMode>("smooth+suggest");

  const cycleAssistMode = useCallback(() => {
    setAssistMode((prev) => {
      if (prev === "off") return "smooth";
      if (prev === "smooth") return "smooth+suggest";
      return "off";
    });
  }, []);

  const {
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
  } = useDrawing({
    transform,
    screens,
    activeScreenId,
    connections,
    assistMode,
    onAddStroke: addStroke,
    onMoveStroke: moveStroke,
    onCommitStrokeMove: commitStrokeMove,
    onActivateScreen: setActiveScreenId,
    onMoveScreen: moveScreen,
    onRenameScreen: (screenId) => {
      const screen = screens.find((s) => s.id === screenId);
      if (!screen) return;
      setEditingScreenId(screenId);
      setEditingLabel(screen.label);
    },
  });

  const cursorZoneRef = useRef<"drawing" | "preview" | null>(null);
  const compUndoRef = useRef<(() => void) | null>(null);
  const deleteSelectedRef = useRef<(() => boolean) | null>(null);
  const hasOverlayCompsRef = useRef(false);
  const transformRef = useRef(transform);
  transformRef.current = transform;
  const activeScreenRef = useRef(activeScreen);
  activeScreenRef.current = activeScreen;

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const { scale, panX, panY } = transformRef.current;
      const worldX = (e.clientX - rect.left - panX) / scale;
      const worldY = (e.clientY - rect.top - panY) / scale;

      const s = activeScreenRef.current;
      if (!s) { cursorZoneRef.current = null; return; }

      const previewTop = s.y + SCREEN_HEIGHT + PREVIEW_GAP;
      const previewBottom = previewTop + SCREEN_HEIGHT;

      if (worldX >= s.x && worldX <= s.x + s.width) {
        if (worldY >= s.y && worldY <= s.y + SCREEN_HEIGHT) {
          cursorZoneRef.current = "drawing";
          return;
        }
        if (worldY >= previewTop && worldY <= previewBottom) {
          cursorZoneRef.current = "preview";
          return;
        }
      }
      cursorZoneRef.current = null;
    };
    window.addEventListener("mousemove", onMouseMove);
    return () => window.removeEventListener("mousemove", onMouseMove);
  }, [canvasRef]);

  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [overlayTick, setOverlayTick] = useState(0);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [isConnectMode, setIsConnectMode] = useState(false);
  const [connectSourceId, setConnectSourceId] = useState<string | null>(null);

  // Auto-focus the rename input whenever it appears.
  useEffect(() => {
    if (editingScreenId) {
      requestAnimationFrame(() => {
        editInputRef.current?.select();
      });
    }
  }, [editingScreenId]);

  const commitRename = useCallback(() => {
    if (!editingScreenId) return;
    const trimmed = editingLabel.trim();
    if (trimmed) renameScreen(editingScreenId, trimmed);
    setEditingScreenId(null);
  }, [editingScreenId, editingLabel, renameScreen]);

  const canvasContainerRef = useRef<HTMLDivElement>(null);
  const analyzedCountRef = useRef<Record<string, number>>({});
  const initialCenterDone = useRef(false);
  // Synchronous guard — avoids the async-state-update window where a stale
  // `isAnalyzing=false` closure could let a second API call slip through.
  const isAnalyzingRef = useRef(false);
  // Always-current ref for the active screen so analyze() doesn't need to be
  // recreated every time activeScreen changes (which would destabilise onIdle).
  const activeScreenForAnalysisRef = useRef(activeScreen);
  activeScreenForAnalysisRef.current = activeScreen;

  // Center the first screen in the viewport on initial load.
  useEffect(() => {
    if (initialCenterDone.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    initialCenterDone.current = true;
    setTransform({
      panX: (rect.width - SCREEN_WIDTH) / 2,
      panY: (rect.height - SCREEN_HEIGHT) / 2,
      scale: 1,
    });
  }, [canvasRef, setTransform]);

  // Re-render the workspace on any relevant change.
  useEffect(() => {
    const frameId = requestAnimationFrame(() => {
      redrawAll(transform, screens, connections, activeScreenId, selectedStrokeId, hoveredStrokeId, hoveredTrashScreenId, hoveredLabelScreenId, null, hasOverlayCompsRef.current);
    });
    return () => cancelAnimationFrame(frameId);
  }, [transform, screens, connections, activeScreenId, selectedStrokeId, hoveredStrokeId, hoveredTrashScreenId, hoveredLabelScreenId, overlayTick, redrawAll]);

  useEffect(() => {
    const handleResize = () =>
      redrawAll(transform, screens, connections, activeScreenId, selectedStrokeId, hoveredStrokeId, hoveredTrashScreenId, hoveredLabelScreenId, null, hasOverlayCompsRef.current);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [transform, screens, connections, activeScreenId, selectedStrokeId, hoveredStrokeId, hoveredTrashScreenId, hoveredLabelScreenId, overlayTick, redrawAll]);

  const analyze = useCallback(async () => {
    if (!hasApiKey || isAnalyzingRef.current) return;
    const screen = activeScreenForAnalysisRef.current;
    if (!screen || screen.strokes.length === 0) return;

    const prevCount = analyzedCountRef.current[screen.id] ?? 0;
    const newStrokes = screen.strokes.slice(prevCount);
    if (newStrokes.length === 0) return;

    const base64 = captureScreenAsBase64(screen.strokes, 1);
    if (!base64) return;

    const strokeGroupCount = countStrokeGroups(screen.strokes);

    // Set ref synchronously so any concurrent call is blocked immediately,
    // before the async API call begins and before React re-renders.
    isAnalyzingRef.current = true;
    setIsAnalyzing(true);
    setError(null);

    try {
      const results = await recognizeComponents(base64, apiKey, strokeGroupCount);
      analyzedCountRef.current[screen.id] = screen.strokes.length;

      const accepted = results
        .filter((c) => c.confidence >= 0.5)
        .map((c) => c.id);

      setScreenComponents(screen.id, results, accepted);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analysis failed");
    } finally {
      isAnalyzingRef.current = false;
      setIsAnalyzing(false);
    }
  }, [hasApiKey, apiKey, setScreenComponents]);


  const handleUndo = useCallback(() => {
    undo();
    clearCommittedBridge();
  }, [undo, clearCommittedBridge]);

  const handleClear = useCallback(() => {
    clearScreen(activeScreenId);
    clearCommittedBridge();
    analyzedCountRef.current[activeScreenId] = 0;
    setError(null);
  }, [activeScreenId, clearScreen, clearCommittedBridge]);

  const handleLinkNewScreen = useCallback(
    (fromScreenId: string, clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const worldX = (clientX - rect.left - transform.panX) / transform.scale - SCREEN_WIDTH / 2;
      const worldY = (clientY - rect.top - transform.panY) / transform.scale - SCREEN_HEIGHT / 2;
      addScreenLinkedFrom(fromScreenId, worldX, worldY);
    },
    [canvasRef, transform, addScreenLinkedFrom]
  );

  // Connect mode: clicking on screens creates arrows
  const handleConnectClick = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!isConnectMode) return;

      const canvas = canvasRef.current;
      if (!canvas) return;

      const rect = canvas.getBoundingClientRect();
      const worldX = (e.clientX - rect.left - transform.panX) / transform.scale;
      const worldY = (e.clientY - rect.top - transform.panY) / transform.scale;

      const hit = screens.find(
        (s) =>
          worldX >= s.x &&
          worldX <= s.x + s.width &&
          worldY >= s.y &&
          worldY <= s.y + s.height
      );

      if (!hit) return;

      if (!connectSourceId) {
        setConnectSourceId(hit.id);
      } else {
        if (hit.id !== connectSourceId) {
          addConnection(connectSourceId, hit.id);
        }
        setConnectSourceId(null);
        setIsConnectMode(false);
      }
    },
    [
      isConnectMode,
      canvasRef,
      transform,
      screens,
      connectSourceId,
      addConnection,
    ]
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isConnectMode) {
        setIsConnectMode(false);
        setConnectSourceId(null);
        return;
      }

      if (e.metaKey || e.ctrlKey) {
        if (e.key === "z") {
          e.preventDefault();
          const zone = cursorZoneRef.current;
          if (zone === "preview" && compUndoRef.current) {
            compUndoRef.current();
          } else {
            handleUndo();
          }
        } else if (e.key === "=" || e.key === "+") {
          e.preventDefault();
          zoomIn();
        } else if (e.key === "-") {
          e.preventDefault();
          zoomOut();
        } else if (e.key === "0") {
          e.preventDefault();
          resetView();
        }
      }

      if (
        (e.key === "Delete" || e.key === "Backspace") &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.defaultPrevented
      ) {
        const deletedComp = deleteSelectedRef.current?.();
        if (deletedComp) {
          e.preventDefault();
        } else if (selectedStrokeId) {
          e.preventDefault();
          removeStroke(activeScreenId, selectedStrokeId);
          clearStrokeSelection();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    handleUndo,
    zoomIn,
    zoomOut,
    resetView,
    isConnectMode,
    activeScreenId,
    screens,
    removeScreen,
    selectedStrokeId,
    removeStroke,
    clearStrokeSelection,
  ]);

  const wrappedPointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (isConnectMode) {
        handleConnectClick(e);
        return;
      }
      handlePointerDown(e);
    },
    [isConnectMode, handleConnectClick, handlePointerDown]
  );

  return (
    <div style={styles.root}>
      <Toolbar
        onAnalyze={analyze}
        onUndo={handleUndo}
        onClear={handleClear}
        onSettings={() => setShowSettings(true)}
        isAnalyzing={isAnalyzing}
        hasStrokes={hasStrokes}
        hasApiKey={hasApiKey}
        onZoomIn={zoomIn}
        onZoomOut={zoomOut}
        onResetView={resetView}
        zoomPercent={Math.round(transform.scale * 100)}
        isConnectMode={isConnectMode}
        onToggleConnectMode={() => {
          setIsConnectMode((p) => !p);
          setConnectSourceId(null);
        }}
        activeScreenLabel={activeScreen.label}
        connectSourceId={connectSourceId}
        assistMode={assistMode}
        onCycleAssistMode={cycleAssistMode}
      />

      {error && (
        <div style={styles.errorBanner}>
          {error}
          <button style={styles.errorDismiss} onClick={() => setError(null)}>
            &times;
          </button>
        </div>
      )}

      <div style={styles.main}>
        <div style={styles.canvasArea} ref={canvasContainerRef}>
          <div
            style={{
              ...styles.canvasWrapper,
              cursor: isConnectMode
                ? "crosshair"
                : isPanning
                  ? isActivePan
                    ? "grabbing"
                    : "grab"
                  : undefined,
            }}
            onWheel={handleWheel}
            onPointerDown={isPanning ? startPan : undefined}
            onPointerMove={isPanning ? onPanMove : undefined}
            onPointerUp={isPanning ? endPan : undefined}
            onPointerLeave={isPanning ? endPan : undefined}
          >
            <SketchCanvas
              canvasRef={canvasRef}
              onPointerDown={isPanning ? undefined : wrappedPointerDown}
              onPointerMove={
                isPanning || isConnectMode ? undefined : handlePointerMove
              }
              onPointerUp={
                isPanning || isConnectMode ? undefined : handlePointerUp
              }
              onStrokeActivity={undefined}
              onDoubleClick={isPanning || isConnectMode ? undefined : handleDoubleClick}
              cursor={canvasCursor}
            />
            <PortalProvider>
              <ThemeProvider theme={coinbaseTheme} activeColorScheme="light">
                <ComponentPreviewOverlay
                  components={activeScreen.components}
                  highlightedId={highlightedId}
                  onHighlight={setHighlightedId}
                  onDeleteComponents={(ids) => removeComponents(activeScreenId, ids)}
                  onRestoreComponents={(ids, comps) => restoreComponents(activeScreenId, ids, comps)}
                  undoRef={compUndoRef}
                    deleteSelectedRef={deleteSelectedRef}
                    hasOverlayCompsRef={hasOverlayCompsRef}
                    onOverlayCompsChange={() => setOverlayTick((t) => t + 1)}
                    transform={transform}
                  screenWorldX={activeScreen.x}
                  screenWidth={activeScreen.width}
                  previewWorldY={activeScreen.y + SCREEN_HEIGHT + PREVIEW_GAP}
                />
              </ThemeProvider>
            </PortalProvider>

            {!isConnectMode && (
              <ScreenEdgeAdder
                screens={screens}
                transform={transform}
                onAddAdjacentTo={addScreenAdjacentTo}
                onLinkNewScreen={handleLinkNewScreen}
              />
            )}

            {/* Transparent delete hit-area over the × drawn in the canvas header */}
            {screens.length > 1 && screens.map((screen) => {
              const notchH = NOTCH_H * transform.scale;
              const bezelVp = BEZEL * transform.scale;
              // Outer frame right edge (content right + bezel)
              const frameRight = (screen.x + screen.width) * transform.scale + transform.panX + bezelVp;
              const notchTop = screen.y * transform.scale + transform.panY - notchH;
              const hitW = notchH; // square touch target
              return (
                <button
                  key={screen.id}
                  onClick={() => removeScreen(screen.id)}
                  title="Delete screen"
                  style={{
                    position: "absolute",
                    left: frameRight - hitW,
                    top: notchTop,
                    width: hitW,
                    height: notchH,
                    border: "none",
                    background: "transparent",
                    cursor: "pointer",
                    zIndex: 7,
                    padding: 0,
                  }}
                />
              );
            })}

            {/* Inline rename input — floats over the notch of the editing screen */}
            {editingScreenId && (() => {
              const screen = screens.find((s) => s.id === editingScreenId);
              if (!screen) return null;
              const notchH = NOTCH_H * transform.scale;
              const bezelVp = BEZEL * transform.scale;
              const notchLeft = screen.x * transform.scale + transform.panX - bezelVp;
              const notchTop = screen.y * transform.scale + transform.panY - notchH;
              const notchW = screen.width * transform.scale + bezelVp * 2;
              return (
                <input
                  ref={editInputRef}
                  value={editingLabel}
                  onChange={(e) => setEditingLabel(e.target.value)}
                  onBlur={commitRename}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") commitRename();
                    if (e.key === "Escape") setEditingScreenId(null);
                  }}
                  style={{
                    position: "absolute",
                    left: notchLeft,
                    top: notchTop,
                    width: notchW,
                    height: notchH,
                    border: "none",
                    outline: "none",
                    // Solid frame colour so the input fully covers the canvas-drawn label.
                    background: "#111827",
                    color: "#bfdbfe",
                    fontSize: Math.max(11, 11 * transform.scale),
                    fontWeight: 500,
                    fontFamily: "-apple-system, BlinkMacSystemFont, sans-serif",
                    textAlign: "center",
                    borderRadius: `${(44 + 10) * transform.scale}px ${(44 + 10) * transform.scale}px 0 0`,
                    zIndex: 20,
                    padding: "0 8px",
                    boxSizing: "border-box",
                  }}
                />
              );
            })()}
          </div>

        </div>
      </div>

      {showSettings && (
        <SettingsModal
          apiKey={apiKey}
          onApiKeyChange={setApiKey}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  root: {
    display: "flex",
    flexDirection: "column",
    height: "100vh",
    background: "#0d1117",
  },
  main: {
    display: "flex",
    flex: 1,
    overflow: "hidden",
  },
  canvasArea: {
    display: "flex",
    flexDirection: "column",
    flex: 1,
    position: "relative",
    minWidth: 0,
    overflow: "hidden",
  },
  canvasWrapper: {
    position: "relative",
    flex: 1,
    minHeight: 0,
    overflow: "hidden",
  },
  errorBanner: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: "8px 16px",
    background: "#e17055",
    color: "#fff",
    fontSize: 13,
    fontWeight: 500,
    flexShrink: 0,
  },
  errorDismiss: {
    background: "none",
    border: "none",
    color: "#fff",
    fontSize: 18,
    cursor: "pointer",
    padding: "0 4px",
  },
};
