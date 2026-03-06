import { useState } from "react";
import type { RecognizedComponent, ComponentMap } from "../types";
import { ConfidenceBadge } from "./ConfidenceBadge";

interface ComponentCardProps {
  component: RecognizedComponent;
  componentMap: ComponentMap;
  accepted: boolean;
  onToggleAccept: () => void;
  onChangeType: (newType: string) => void;
  highlighted: boolean;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
}

export function ComponentCard({
  component,
  componentMap,
  accepted,
  onToggleAccept,
  onChangeType,
  highlighted,
  onMouseEnter,
  onMouseLeave,
}: ComponentCardProps) {
  const [showSwap, setShowSwap] = useState(false);
  const mapEntry = componentMap[component.component_type];
  const displayName = mapEntry?.displayName ?? component.label;
  const isLowConfidence = component.confidence < 0.5;

  return (
    <div
      style={{
        ...styles.card,
        borderColor: highlighted
          ? "#3b82f6"
          : accepted
            ? "#1e3a5f"
            : "#1a2540",
        opacity: accepted ? 1 : 0.5,
      }}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <div style={styles.header}>
        <div style={styles.titleRow}>
          <span style={styles.name}>{displayName}</span>
          <ConfidenceBadge confidence={component.confidence} />
        </div>
        <button
          onClick={onToggleAccept}
          style={{
            ...styles.acceptBtn,
            background: accepted ? "#3b82f6" : "transparent",
            borderColor: accepted ? "#3b82f6" : "#1e3a5f",
            color: accepted ? "#fff" : "#888",
          }}
        >
          {accepted ? "\u2713" : "\u2717"}
        </button>
      </div>

      <div style={styles.meta}>
        <span style={styles.typeLabel}>{component.component_type}</span>
        {component.variant_hints.length > 0 && (
          <span style={styles.variants}>
            {component.variant_hints.join(", ")}
          </span>
        )}
      </div>

      {isLowConfidence && (
        <div style={styles.warning}>Low confidence -- review manually</div>
      )}

      {component.notes && (
        <div style={styles.notes}>{component.notes}</div>
      )}

      {mapEntry?.cdsImport && (
        <div style={styles.cdsSection}>
          <div style={styles.cdsSectionHeader}>CDS Component</div>
          <div style={styles.cdsImportRow}>
            <code style={styles.cdsCode}>
              {`import { ${mapEntry.cdsComponentName} } from "${mapEntry.cdsImport}";`}
            </code>
          </div>
          {mapEntry.cdsUsage && (
            <div style={styles.cdsUsageRow}>
              <code style={styles.cdsUsageCode}>{mapEntry.cdsUsage}</code>
            </div>
          )}
        </div>
      )}

      {!mapEntry?.cdsImport && component.component_type !== "unknown" && (
        <div style={styles.cdsNoMatch}>
          No CDS component mapped for this type
        </div>
      )}

      <div style={styles.footer}>
        <button
          onClick={() => setShowSwap(!showSwap)}
          style={styles.swapBtn}
        >
          {showSwap ? "Close" : "Swap"}
        </button>
        {component.approximate_match && (
          <span style={styles.approxBadge}>approx. match</span>
        )}
      </div>

      {showSwap && (
        <div style={styles.swapPanel}>
          {Object.entries(componentMap).map(([key, entry]) => (
            <button
              key={key}
              onClick={() => {
                onChangeType(key);
                setShowSwap(false);
              }}
              style={{
                ...styles.swapOption,
                background:
                  key === component.component_type ? "#1e3a5f" : "transparent",
              }}
            >
              {entry.displayName}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  card: {
    background: "#0f1a2d",
    borderRadius: 8,
    border: "1px solid #1e3a5f",
    padding: 14,
    transition: "border-color 0.15s, opacity 0.15s",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 8,
  },
  titleRow: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap" as const,
  },
  name: {
    fontSize: 14,
    fontWeight: 600,
    color: "#e0e0e0",
  },
  acceptBtn: {
    width: 28,
    height: 28,
    borderRadius: 6,
    border: "1px solid #1e3a5f",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    cursor: "pointer",
    fontSize: 14,
    flexShrink: 0,
  },
  meta: {
    display: "flex",
    gap: 8,
    marginTop: 8,
    flexWrap: "wrap" as const,
  },
  typeLabel: {
    fontSize: 11,
    color: "#888",
    background: "#1a2540",
    padding: "2px 6px",
    borderRadius: 4,
    fontFamily: "monospace",
  },
  variants: {
    fontSize: 11,
    color: "#3b82f6",
  },
  warning: {
    marginTop: 8,
    fontSize: 12,
    color: "#e17055",
    padding: "4px 8px",
    background: "#e170551a",
    borderRadius: 4,
  },
  notes: {
    marginTop: 8,
    fontSize: 12,
    color: "#888",
    fontStyle: "italic",
  },
  footer: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    marginTop: 10,
  },
  swapBtn: {
    padding: "4px 10px",
    borderRadius: 4,
    border: "1px solid #1e3a5f",
    background: "transparent",
    color: "#aaa",
    fontSize: 12,
    cursor: "pointer",
  },
  approxBadge: {
    fontSize: 11,
    color: "#fdcb6e",
    border: "1px solid #fdcb6e33",
    padding: "2px 6px",
    borderRadius: 4,
  },
  swapPanel: {
    marginTop: 10,
    maxHeight: 160,
    overflowY: "auto" as const,
    display: "flex",
    flexWrap: "wrap" as const,
    gap: 4,
  },
  swapOption: {
    padding: "4px 8px",
    borderRadius: 4,
    border: "1px solid #1e3a5f",
    color: "#ccc",
    fontSize: 11,
    cursor: "pointer",
  },
  cdsSection: {
    marginTop: 10,
    padding: 10,
    background: "#080f1e",
    borderRadius: 6,
    border: "1px solid #1a2540",
  },
  cdsSectionHeader: {
    fontSize: 10,
    fontWeight: 600,
    color: "#3b82f6",
    textTransform: "uppercase" as const,
    letterSpacing: "0.05em",
    marginBottom: 6,
  },
  cdsImportRow: {
    marginBottom: 6,
  },
  cdsCode: {
    fontSize: 11,
    fontFamily: "'SF Mono', 'Fira Code', monospace",
    color: "#74b9ff",
    wordBreak: "break-all" as const,
    lineHeight: 1.5,
  },
  cdsUsageRow: {
    borderTop: "1px solid #1a2540",
    paddingTop: 6,
  },
  cdsUsageCode: {
    fontSize: 11,
    fontFamily: "'SF Mono', 'Fira Code', monospace",
    color: "#55efc4",
    wordBreak: "break-all" as const,
    lineHeight: 1.5,
  },
  cdsNoMatch: {
    marginTop: 8,
    fontSize: 11,
    color: "#666",
    fontStyle: "italic",
  },
};
