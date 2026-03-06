export const SCREEN_WIDTH = 375;
export const SCREEN_HEIGHT = 812;
export const SCREEN_GAP = 120;
export const PREVIEW_GAP = 60;

export interface Point {
  x: number;
  y: number;
  pressure: number;
}

export interface Stroke {
  id: string;
  points: Point[];
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RecognizedComponent {
  id: string;
  label: string;
  component_type: string;
  confidence: number;
  bounding_box: BoundingBox;
  variant_hints: string[];
  children: RecognizedComponent[];
  notes: string;
  approximate_match?: boolean;
}

export interface Screen {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  strokes: Stroke[];
  components: RecognizedComponent[];
  acceptedIds: string[];
  label: string;
}

export interface FlowConnection {
  id: string;
  fromScreenId: string;
  toScreenId: string;
}

export interface ComponentMapEntry {
  displayName: string;
  variants: string[];
  cdsImport?: string;
  cdsComponentName?: string;
  cdsUsage?: string;
}

export type ComponentMap = Record<string, ComponentMapEntry>;

export type AssistMode = "off" | "smooth" | "smooth+suggest";

export interface ShapeSuggestion {
  type: "line" | "rectangle" | "circle" | "ellipse";
  idealPoints: Point[];
  confidence: number;
  originalStrokeId: string;
  screenId: string;
}
