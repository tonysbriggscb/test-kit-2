interface ConfidenceBadgeProps {
  confidence: number;
}

function getColor(confidence: number): string {
  if (confidence >= 0.8) return "#00b894";
  if (confidence >= 0.5) return "#fdcb6e";
  return "#e17055";
}

export function ConfidenceBadge({ confidence }: ConfidenceBadgeProps) {
  const pct = Math.round(confidence * 100);
  const color = getColor(confidence);

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        padding: "2px 8px",
        borderRadius: 10,
        fontSize: 12,
        fontWeight: 600,
        color,
        background: `${color}1a`,
        border: `1px solid ${color}33`,
        whiteSpace: "nowrap",
      }}
    >
      <span
        style={{
          width: 6,
          height: 6,
          borderRadius: "50%",
          background: color,
        }}
      />
      {pct}%
    </span>
  );
}
