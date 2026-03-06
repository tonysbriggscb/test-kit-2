import type { RecognizedComponent } from "../types";
import { SYSTEM_PROMPT } from "../config/systemPrompt";

const API_PATH = "/api/anthropic/v1/messages";
const MODEL = "claude-sonnet-4-20250514";
const MAX_TOKENS = 4096;
const ANTHROPIC_VERSION = "2023-06-01";

interface AnthropicResponse {
  content: Array<{ type: string; text?: string }>;
}

export async function recognizeComponents(
  base64Image: string,
  apiKey: string,
  strokeGroupCount?: number
): Promise<RecognizedComponent[]> {
  const countHint =
    strokeGroupCount != null && strokeGroupCount > 0
      ? ` Analysis of the drawing data shows exactly ${strokeGroupCount} vertically-separated group(s) of strokes — your JSON array must contain exactly ${strokeGroupCount} component(s), one per group.`
      : "";

  const body = {
    model: MODEL,
    max_tokens: MAX_TOKENS,
    temperature: 0,
    system: SYSTEM_PROMPT,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: "image/png",
              data: base64Image,
            },
          },
          {
            type: "text",
            text: `This is a freehand UI wireframe sketch drawn on a phone screen (375×812 CSS pixels). First, count every distinct closed shape you can see and state that count explicitly. Then classify each shape as a separate component and output the JSON array. Never merge two separately-drawn shapes into one component.${countHint}`,
          },
        ],
      },
    ],
  };

  const response = await fetch(API_PATH, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": ANTHROPIC_VERSION,
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Anthropic API error (${response.status}): ${errorText}`
    );
  }

  const data: AnthropicResponse = await response.json();

  const textBlock = data.content.find((block) => block.type === "text");
  if (!textBlock?.text) {
    throw new Error("No text response from Anthropic API");
  }

  return parseComponentsFromText(textBlock.text);
}

function parseComponentsFromText(text: string): RecognizedComponent[] {
  let jsonStr = text.trim();

  const fenceMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenceMatch?.[1]) {
    jsonStr = fenceMatch[1].trim();
  }

  const bracketStart = jsonStr.indexOf("[");
  const bracketEnd = jsonStr.lastIndexOf("]");
  if (bracketStart !== -1 && bracketEnd !== -1 && bracketEnd > bracketStart) {
    jsonStr = jsonStr.slice(bracketStart, bracketEnd + 1);
  }

  const parsed: unknown = JSON.parse(jsonStr);
  if (!Array.isArray(parsed)) {
    throw new Error("Expected JSON array from AI response");
  }

  const split = splitButtonGroups(parsed as RecognizedComponent[]);
  const expanded = splitOversizedButtons(split);
  return normalizeButtonGroups(expanded);
}

// A realistic single button height range. Anything taller is almost certainly
// two (or more) buttons that the model collapsed into one.
const MAX_SINGLE_BUTTON_HEIGHT = 88;
const TYPICAL_BUTTON_HEIGHT = 52;
const BUTTON_GAP = 12;

/**
 * When the model collapses multiple stacked buttons into a single button whose
 * bounding box is taller than any real button could be, split it vertically into
 * N evenly-spaced buttons (primary at top, secondary below, tertiary after that).
 */
function splitOversizedButtons(
  components: RecognizedComponent[]
): RecognizedComponent[] {
  const result: RecognizedComponent[] = [];
  const variants = ["primary", "secondary", "tertiary"];

  for (const comp of components) {
    if (
      comp.component_type !== "button" ||
      comp.bounding_box.height <= MAX_SINGLE_BUTTON_HEIGHT
    ) {
      result.push(comp);
      continue;
    }

    const bb = comp.bounding_box;
    const count = Math.min(
      Math.max(Math.round(bb.height / (TYPICAL_BUTTON_HEIGHT + BUTTON_GAP)), 2),
      4
    );
    const totalGaps = BUTTON_GAP * (count - 1);
    const btnHeight = Math.round((bb.height - totalGaps) / count);

    for (let i = 0; i < count; i++) {
      result.push({
        ...comp,
        id: `${comp.id}_split_${i + 1}`,
        label: "Button",
        variant_hints: [variants[i] ?? "secondary"],
        bounding_box: {
          ...bb,
          y: bb.y + i * (btnHeight + BUTTON_GAP),
          height: btnHeight,
        },
        children: [],
      });
    }
  }

  return result;
}

/**
 * The model sometimes returns a single "button_group" spanning multiple stacked
 * buttons. Split each one into N individual button components so they can be
 * positioned and styled independently.
 */
function splitButtonGroups(
  components: RecognizedComponent[]
): RecognizedComponent[] {
  const result: RecognizedComponent[] = [];
  for (const comp of components) {
    if (comp.component_type !== "button_group") {
      result.push(comp);
      continue;
    }

    const count = Math.min(
      Math.max(parseInt(comp.variant_hints?.[0] ?? "2", 10) || 2, 2),
      4
    );
    const bb = comp.bounding_box;
    const gap = 8;
    const totalGap = gap * (count - 1);
    const btnHeight = Math.round((bb.height - totalGap) / count);
    const variants = ["primary", "secondary", "tertiary", "tertiary"];

    for (let i = 0; i < count; i++) {
      result.push({
        ...comp,
        id: `${comp.id}_btn_${i + 1}`,
        label: variants[i]
          ? variants[i]!.charAt(0).toUpperCase() + variants[i]!.slice(1)
          : "Button",
        component_type: "button",
        variant_hints: [variants[i] ?? "primary"],
        bounding_box: {
          x: bb.x,
          y: bb.y + i * (btnHeight + gap),
          width: bb.width,
          height: btnHeight,
        },
        children: [],
      });
    }
  }
  return result;
}

/**
 * When multiple buttons are drawn close together vertically they form a group.
 * Rules:
 *   - top → primary, bottom → secondary (for a pair); third → tertiary
 *   - 16px vertical gap between each button
 *   - horizontally aligned to the widest button in the cluster
 */
function normalizeButtonGroups(
  components: RecognizedComponent[]
): RecognizedComponent[] {
  const PROXIMITY_PX = 60;
  const GROUP_GAP = 16;

  const buttons = components.filter((c) => c.component_type === "button");
  const others = components.filter((c) => c.component_type !== "button");

  if (buttons.length < 2) return components;

  // Sort by Y position.
  const sorted = [...buttons].sort(
    (a, b) => a.bounding_box.y - b.bounding_box.y
  );

  // Cluster buttons that are within PROXIMITY_PX of each other vertically.
  const clusters: RecognizedComponent[][] = [];
  let currentCluster: RecognizedComponent[] = [sorted[0]!];
  for (let i = 1; i < sorted.length; i++) {
    const prev = currentCluster[currentCluster.length - 1]!;
    const prevBottom = prev.bounding_box.y + prev.bounding_box.height;
    const gap = sorted[i]!.bounding_box.y - prevBottom;
    if (gap <= PROXIMITY_PX) {
      currentCluster.push(sorted[i]!);
    } else {
      clusters.push(currentCluster);
      currentCluster = [sorted[i]!];
    }
  }
  clusters.push(currentCluster);

  const variants = ["primary", "secondary", "tertiary"];

  const normalized: RecognizedComponent[] = [];
  for (const cluster of clusters) {
    if (cluster.length < 2) {
      normalized.push(...cluster);
      continue;
    }

    // Align all buttons to the widest bounding box, centered on the screen.
    const SCREEN_W = 375;
    const PADDING = 24;
    const maxWidth = Math.max(...cluster.map((c) => c.bounding_box.width), SCREEN_W - PADDING * 2);
    const alignedX = (SCREEN_W - maxWidth) / 2;

    let currentY = cluster[0]!.bounding_box.y;

    for (let i = 0; i < cluster.length; i++) {
      const btn = cluster[i]!;
      const variant = variants[i] ?? "secondary";
      normalized.push({
        ...btn,
        variant_hints: [variant],
        bounding_box: {
          ...btn.bounding_box,
          x: alignedX,
          y: currentY,
          width: maxWidth,
        },
      });
      currentY += btn.bounding_box.height + GROUP_GAP;
    }
  }

  return [...others, ...normalized];
}
