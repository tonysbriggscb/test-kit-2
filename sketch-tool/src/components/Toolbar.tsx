import type { AssistMode } from "../types";

interface ToolbarProps {
  onAnalyze: () => void;
  onUndo: () => void;
  onClear: () => void;
  onSettings: () => void;
  isAnalyzing: boolean;
  hasStrokes: boolean;
  hasApiKey: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetView: () => void;
  zoomPercent: number;
  isConnectMode: boolean;
  onToggleConnectMode: () => void;
  activeScreenLabel: string;
  connectSourceId: string | null;
  assistMode: AssistMode;
  onCycleAssistMode: () => void;
}

export function Toolbar({
  onAnalyze,
  onUndo,
  onClear,
  onSettings,
  isAnalyzing,
  hasStrokes,
  hasApiKey,
  onZoomIn,
  onZoomOut,
  onResetView,
  zoomPercent,
  isConnectMode,
  onToggleConnectMode,
  activeScreenLabel,
  connectSourceId,
  assistMode,
  onCycleAssistMode,
}: ToolbarProps) {
  const assistLabel =
    assistMode === "off"
      ? "Assist Off"
      : assistMode === "smooth"
        ? "Smooth"
        : "Smooth + Suggest";
  return (
    <div style={styles.bar}>
      <div style={styles.left}>
        <span style={styles.logo}>Sketch to Design</span>
        <div style={styles.separator} />
        <span style={styles.screenLabel}>{activeScreenLabel}</span>
      </div>

      <div style={styles.center}>
        <button
          onClick={onUndo}
          disabled={!hasStrokes || isAnalyzing}
          style={styles.btn}
          title="Undo last stroke (Ctrl+Z)"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="1 4 1 10 7 10" />
            <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
          </svg>
          <span>Undo</span>
        </button>

        <button
          onClick={onClear}
          disabled={!hasStrokes || isAnalyzing}
          style={styles.btn}
          title="Clear current screen"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="3 6 5 6 21 6" />
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
          </svg>
          <span>Clear</span>
        </button>

        <div style={styles.separator} />

        <button
          onClick={onAnalyze}
          disabled={!hasStrokes || isAnalyzing || !hasApiKey}
          style={{
            ...styles.btn,
            ...styles.analyzeBtn,
            opacity: !hasStrokes || isAnalyzing || !hasApiKey ? 0.4 : 1,
          }}
          title={
            !hasApiKey
              ? "Set API key in settings first"
              : "Analyze current screen"
          }
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <span>{isAnalyzing ? "Analyzing..." : "Analyze Screen"}</span>
        </button>

        <div style={styles.separator} />

        <button
          onClick={onToggleConnectMode}
          style={{
            ...styles.btn,
            ...(isConnectMode ? styles.activeModeBtn : {}),
          }}
          title={
            isConnectMode
              ? connectSourceId
                ? "Click target screen (ESC to cancel)"
                : "Click source screen (ESC to cancel)"
              : "Connect screens with flow arrows"
          }
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="5" y1="12" x2="19" y2="12" />
            <polyline points="12 5 19 12 12 19" />
          </svg>
          <span>{isConnectMode ? (connectSourceId ? "Select target..." : "Select source...") : "Connect"}</span>
        </button>

        <div style={styles.separator} />

        <button
          onClick={onCycleAssistMode}
          style={{
            ...styles.btn,
            ...(assistMode !== "off" ? styles.activeModeBtn : {}),
          }}
          title="Cycle drawing assist: Off → Smooth → Smooth + Suggest"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 16.8l-6.2 4.5 2.4-7.4L2 9.4h7.6z" />
          </svg>
          <span>{assistLabel}</span>
        </button>

        <div style={styles.separator} />

        <button
          onClick={onZoomOut}
          style={styles.btn}
          title="Zoom out (Ctrl+-)"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
        </button>

        <button
          onClick={onResetView}
          style={styles.zoomLabel}
          title="Reset view (Ctrl+0)"
        >
          {zoomPercent}%
        </button>

        <button
          onClick={onZoomIn}
          style={styles.btn}
          title="Zoom in (Ctrl+=)"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
        </button>
      </div>

      <div style={styles.right}>
        {!hasApiKey && (
          <span style={styles.keyWarning}>No API key</span>
        )}
        <button
          onClick={onSettings}
          style={styles.btn}
          title="Settings"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        </button>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  bar: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    height: 48,
    padding: "0 16px",
    background: "#0a0e18",
    borderBottom: "1px solid #1a2540",
    flexShrink: 0,
  },
  left: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    minWidth: 200,
  },
  logo: {
    fontSize: 14,
    fontWeight: 700,
    color: "#3b82f6",
    letterSpacing: "-0.02em",
  },
  screenLabel: {
    fontSize: 12,
    fontWeight: 500,
    color: "#6b7a99",
  },
  center: {
    display: "flex",
    alignItems: "center",
    gap: 4,
  },
  right: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    minWidth: 160,
    justifyContent: "flex-end",
  },
  btn: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    padding: "6px 12px",
    borderRadius: 6,
    border: "1px solid #1e3a5f",
    background: "transparent",
    color: "#ccc",
    fontSize: 13,
    cursor: "pointer",
    transition: "background 0.12s",
  },
  analyzeBtn: {
    background: "#2563eb",
    borderColor: "#2563eb",
    color: "#fff",
    fontWeight: 500,
  },
  activeModeBtn: {
    background: "rgba(59, 130, 246, 0.2)",
    borderColor: "#3b82f6",
    color: "#93c5fd",
  },
  separator: {
    width: 1,
    height: 20,
    background: "#1a2540",
    margin: "0 8px",
  },
  zoomLabel: {
    display: "flex",
    alignItems: "center",
    padding: "6px 8px",
    borderRadius: 6,
    border: "1px solid #1e3a5f",
    background: "transparent",
    color: "#ccc",
    fontSize: 12,
    fontWeight: 500,
    cursor: "pointer",
    minWidth: 48,
    justifyContent: "center",
    fontVariantNumeric: "tabular-nums",
  },
  keyWarning: {
    fontSize: 12,
    color: "#e17055",
  },
};
