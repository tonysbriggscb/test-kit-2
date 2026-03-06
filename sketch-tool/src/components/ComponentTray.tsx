import { useCallback, useState } from "react";
import type { RecognizedComponent, ComponentMap } from "../types";
import { ComponentCard } from "./ComponentCard";

interface ComponentTrayProps {
  components: RecognizedComponent[];
  componentMap: ComponentMap;
  acceptedIds: Set<string>;
  onToggleAccept: (id: string) => void;
  onChangeType: (id: string, newType: string) => void;
  highlightedId: string | null;
  onHighlight: (id: string | null) => void;
  isAnalyzing: boolean;
  error: string | null;
  onExport: () => void;
}

export function ComponentTray({
  components,
  componentMap,
  acceptedIds,
  onToggleAccept,
  onChangeType,
  highlightedId,
  onHighlight,
  isAnalyzing,
  error,
  onExport,
}: ComponentTrayProps) {
  const acceptedCount = acceptedIds.size;
  const [minimized, setMinimized] = useState(false);

  const handleExport = useCallback(() => {
    onExport();
  }, [onExport]);

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <h2 style={styles.title}>Components</h2>
        <div style={styles.headerRight}>
          {components.length > 0 && !minimized && (
            <span style={styles.count}>
              {acceptedCount}/{components.length}
            </span>
          )}
          <button
            style={styles.minimizeBtn}
            onClick={() => setMinimized((m) => !m)}
            title={minimized ? "Expand" : "Minimize"}
          >
            {minimized ? "▲" : "▼"}
          </button>
        </div>
      </div>

      {!minimized && (
        <>
          <div style={styles.body}>
            {isAnalyzing && (
              <div style={styles.status}>
                <div style={styles.spinner} />
                <span>Analyzing sketch...</span>
              </div>
            )}

            {error && <div style={styles.error}>{error}</div>}

            {!isAnalyzing && !error && components.length === 0 && (
              <div style={styles.empty}>
                Draw something on the canvas. Components will appear here after
                analysis.
              </div>
            )}

            <div style={styles.list}>
              {components.map((comp) => (
                <ComponentCard
                  key={comp.id}
                  component={comp}
                  componentMap={componentMap}
                  accepted={acceptedIds.has(comp.id)}
                  onToggleAccept={() => onToggleAccept(comp.id)}
                  onChangeType={(newType) => onChangeType(comp.id, newType)}
                  highlighted={highlightedId === comp.id}
                  onMouseEnter={() => onHighlight(comp.id)}
                  onMouseLeave={() => onHighlight(null)}
                />
              ))}
            </div>
          </div>

          {components.length > 0 && (
            <div style={styles.footer}>
              <button
                onClick={handleExport}
                style={styles.exportBtn}
                disabled={acceptedCount === 0}
              >
                Export JSON ({acceptedCount})
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    display: "flex",
    flexDirection: "column",
    maxHeight: 420,
    background: "#0a0e18",
    borderRadius: 10,
    border: "1px solid #1a2540",
    boxShadow: "0 8px 32px rgba(0, 0, 0, 0.5)",
    overflow: "hidden",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "12px 12px 12px 16px",
    borderBottom: "1px solid #1a2540",
    flexShrink: 0,
    cursor: "default",
  },
  headerRight: {
    display: "flex",
    alignItems: "center",
    gap: 10,
  },
  title: {
    margin: 0,
    fontSize: 14,
    fontWeight: 600,
    color: "#e0e0e0",
  },
  count: {
    fontSize: 12,
    color: "#888",
  },
  minimizeBtn: {
    background: "none",
    border: "none",
    color: "#888",
    cursor: "pointer",
    fontSize: 11,
    padding: "2px 6px",
    borderRadius: 4,
    lineHeight: 1,
  },
  body: {
    flex: 1,
    overflowY: "auto",
    padding: 12,
    maxHeight: 320,
  },
  list: {
    display: "flex",
    flexDirection: "column",
    gap: 10,
  },
  status: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    padding: 16,
    color: "#aaa",
    fontSize: 14,
  },
  spinner: {
    width: 16,
    height: 16,
    border: "2px solid #1e3a5f",
    borderTopColor: "#3b82f6",
    borderRadius: "50%",
    animation: "spin 0.8s linear infinite",
  },
  error: {
    padding: 12,
    borderRadius: 6,
    background: "#e170551a",
    color: "#e17055",
    fontSize: 13,
    marginBottom: 12,
  },
  empty: {
    padding: 20,
    color: "#666",
    fontSize: 13,
    textAlign: "center",
    lineHeight: 1.5,
  },
  footer: {
    padding: 12,
    borderTop: "1px solid #1a2540",
  },
  exportBtn: {
    width: "100%",
    padding: "10px 16px",
    borderRadius: 6,
    border: "none",
    background: "#3b82f6",
    color: "#fff",
    fontSize: 14,
    fontWeight: 500,
    cursor: "pointer",
  },
};
