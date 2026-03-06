import type { RecognizedComponent } from "../types";

interface BoundingBoxOverlayProps {
  components: RecognizedComponent[];
  highlightedId: string | null;
  onHighlight: (id: string | null) => void;
  canvasRect: { width: number; height: number } | null;
  canvasPixelSize: { width: number; height: number } | null;
}

const COLORS = [
  "#3b82f6",
  "#00b894",
  "#fdcb6e",
  "#e17055",
  "#74b9ff",
  "#60a5fa",
  "#55efc4",
  "#fab1a0",
  "#81ecec",
  "#ff7675",
];

function getColor(index: number): string {
  return COLORS[index % COLORS.length]!;
}

export function BoundingBoxOverlay({
  components,
  highlightedId,
  onHighlight,
  canvasRect,
  canvasPixelSize,
}: BoundingBoxOverlayProps) {
  if (!canvasRect || !canvasPixelSize || components.length === 0) return null;

  // viewBox uses the canvas pixel dimensions (what the AI sees in the captured image),
  // while the SVG element size uses CSS dimensions -- SVG auto-scales between the two
  return (
    <svg
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        width: canvasRect.width,
        height: canvasRect.height,
        pointerEvents: "none",
        zIndex: 2,
      }}
      viewBox={`0 0 ${canvasPixelSize.width} ${canvasPixelSize.height}`}
    >
      {components.map((comp, i) => {
        const { bounding_box: bb } = comp;
        const color = getColor(i);
        const isHighlighted = highlightedId === comp.id;
        const fillOpacity = isHighlighted ? 0.15 : 0.06;
        const strokeOpacity = isHighlighted ? 0.9 : 0.4;
        const strokeWidth = isHighlighted ? 2 : 1;

        return (
          <g
            key={comp.id}
            style={{ pointerEvents: "all", cursor: "pointer" }}
            onMouseEnter={() => onHighlight(comp.id)}
            onMouseLeave={() => onHighlight(null)}
          >
            <rect
              x={bb.x}
              y={bb.y}
              width={bb.width}
              height={bb.height}
              fill={color}
              fillOpacity={fillOpacity}
              stroke={color}
              strokeOpacity={strokeOpacity}
              strokeWidth={strokeWidth}
              rx={4}
            />
            <rect
              x={bb.x}
              y={bb.y - 18}
              width={Math.max(comp.label.length * 7 + 12, 40)}
              height={18}
              fill={color}
              fillOpacity={isHighlighted ? 0.9 : 0.7}
              rx={3}
            />
            <text
              x={bb.x + 6}
              y={bb.y - 5}
              fill="#fff"
              fontSize={11}
              fontWeight={500}
              fontFamily="-apple-system, sans-serif"
            >
              {comp.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
