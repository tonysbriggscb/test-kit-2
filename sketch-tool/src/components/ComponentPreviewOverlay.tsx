import { useState, useRef, useCallback, useEffect } from "react";
import type { RecognizedComponent } from "../types";
import { SCREEN_HEIGHT } from "../types";
import type { ViewportTransform } from "../hooks/useCanvasTransform";
import type { IconName } from "@coinbase/cds-icons";

import { Button } from "@coinbase/cds-web/buttons/Button";
import { ButtonGroup } from "@coinbase/cds-web/buttons/ButtonGroup";
import { IconButton } from "@coinbase/cds-web/buttons/IconButton";
import { Icon } from "@coinbase/cds-web/icons/Icon";
import { TextInput } from "@coinbase/cds-web/controls/TextInput";
import { Switch } from "@coinbase/cds-web/controls/Switch";
import { Checkbox } from "@coinbase/cds-web/controls/Checkbox";
import { Radio } from "@coinbase/cds-web/controls/Radio";
import { Card } from "@coinbase/cds-web/cards/Card";
import { CardBody } from "@coinbase/cds-web/cards/CardBody";
import { CardHeader } from "@coinbase/cds-web/cards/CardHeader";
import { Avatar } from "@coinbase/cds-web/media/Avatar";
import { Chip } from "@coinbase/cds-web/chips/Chip";
import { Tag } from "@coinbase/cds-web/tag/Tag";
import { Banner } from "@coinbase/cds-web/banner/Banner";
import { ListCell } from "@coinbase/cds-web/cells/ListCell";
import { Divider } from "@coinbase/cds-web/layout/Divider";
import { VStack } from "@coinbase/cds-web/layout/VStack";
import { Spinner } from "@coinbase/cds-web/loaders/Spinner";
import { TextBody } from "@coinbase/cds-web/typography/TextBody";
import { TextTitle1 } from "@coinbase/cds-web/typography/TextTitle1";
import { TextTitle3 } from "@coinbase/cds-web/typography/TextTitle3";

const CRYPTO_ASSETS = [
  {
    symbol: "BTC",
    name: "Bitcoin",
    price: "$64,230.00",
    change: "+2.4%",
    imageUrl: "https://dynamic-assets.coinbase.com/e785e0181f1a23a30d9476038d9be91e9f6c63959b538eabbc51a1abc8898940383291eede695c3b8dfaa1829a9b57f5a2d0a16b0523580346c6b8fab67af14b/asset_icons/b57ac673f06a4b0338a596817eb0a50ce16e2059f327dc117744449a47915cb2.png",
  },
  {
    symbol: "ETH",
    name: "Ethereum",
    price: "$3,456.78",
    change: "+1.8%",
    imageUrl: "https://dynamic-assets.coinbase.com/dbb4b4983bde81309ddab83eb598358eb44375b930b94687ebe38bc22e52c3b2125258ffb8477a5ef22e33d6bd72e32a506c391caa13af64c00e46613c3e5806/asset_icons/4113b082d21cc5fab17fc8f2d19fb996165bcce635e6900f7fc2d57c4ef33ae9.png",
  },
  {
    symbol: "SOL",
    name: "Solana",
    price: "$142.50",
    change: "+5.1%",
    imageUrl: "https://dynamic-assets.coinbase.com/2eefc7dfd2eba37ec1e40f2baa8e34f3ef0ca2e4e3ffb27e3efba6a2eb5e2a41e33ce27b07e9e0e4bfbe5fa7f50d4bca4a92c0107e4aeb0e53a1135e528f704e/asset_icons/ccd7742e18a34e9a65e303e4c0542c5bb5abc1bf7dc27fb860093a36c322c3cb.png",
  },
  {
    symbol: "XRP",
    name: "XRP",
    price: "$0.62",
    change: "-0.3%",
    imageUrl: "https://dynamic-assets.coinbase.com/e81509d2307f706f3a6f8999968874b50b628634abf5154fc91a7e5f7685d496a33acb4cde02265ed6f54b0a08fa54912208516e956bc5f0ffd1c9c2634099ae/asset_icons/3af4b33bde3012fd29dd1366b0ad737660f24acc91750ee30a034a0679256d0b.png",
  },
  {
    symbol: "ADA",
    name: "Cardano",
    price: "$0.45",
    change: "+0.9%",
    imageUrl: "https://dynamic-assets.coinbase.com/da39dfe3632bf7a9c26b5aff94fe72bc1a70850bc488e0c4d68ab3cf87ddac277cd1561427b94acb4b3e37479a1f73f1c37ed311c11a742d6edf512672aea7bb/asset_icons/a55046bc53c5de686bf82a2d9d280b006bd8d2aa1f3bbb4eba28f0c69c7597da.png",
  },
];

interface ComponentPreviewOverlayProps {
  components: RecognizedComponent[];
  highlightedId: string | null;
  onHighlight: (id: string | null) => void;
  onDeleteComponents?: (ids: string[]) => void;
  onRestoreComponents?: (ids: string[], comps: RecognizedComponent[]) => void;
  undoRef?: React.MutableRefObject<(() => void) | null>;
  deleteSelectedRef?: React.MutableRefObject<(() => boolean) | null>;
  hasOverlayCompsRef?: React.MutableRefObject<boolean>;
  onOverlayCompsChange?: () => void;
  transform: ViewportTransform;
  screenWorldX: number;
  screenWidth: number;
  previewWorldY: number;
}

/** Component types that should always stretch to fill the full screen width. */
const FULL_WIDTH_TYPES = new Set(["list_item", "cell", "divider", "toggle", "checkbox", "radio", "banner", "alert", "header", "button_group"]);

/**
 * Ordered list of alternative component types to cycle through when the user
 * clicks the refresh button. Each entry is [currentType, ...alternatives].
 */
const COMPONENT_ALTERNATIVES: Record<string, string[]> = {
  button:       ["icon_button", "input", "card", "chip"],
  icon_button:  ["button", "checkbox", "radio", "avatar"],
  input:        ["search_input", "textarea", "select", "button"],
  search_input: ["input", "textarea", "select"],
  textarea:     ["input", "search_input", "card"],
  select:       ["input", "search_input", "button"],
  card:         ["banner", "list_item", "image", "input"],
  list_item:    ["card", "toggle", "checkbox", "banner"],
  nav_bar:      ["tab_bar", "header", "banner"],
  tab_bar:      ["nav_bar", "banner", "header"],
  avatar:       ["image", "chip", "icon_button"],
  toggle:       ["checkbox", "radio", "list_item"],
  checkbox:     ["radio", "toggle", "list_item"],
  radio:        ["checkbox", "toggle", "list_item"],
  chip:         ["tag", "button", "icon_button"],
  tag:          ["chip", "button"],
  banner:       ["card", "list_item", "nav_bar"],
  header:       ["text", "nav_bar", "banner"],
  text:         ["header", "button", "input"],
  divider:      ["progress_bar", "banner"],
  progress_bar: ["divider", "spinner"],
  image:        ["card", "avatar", "banner"],
  spinner:      ["progress_bar", "icon_button"],
  unknown:      ["button", "card", "input", "list_item"],
};

// Vertical breathing room added above and below every button, so buttons
// never visually crowd adjacent components when snapped edge-to-edge.
const BUTTON_PADDING_Y = 8;

/**
 * CDS components with a known fixed rendered height. When the AI bounding box
 * is taller than the actual component, we clamp to this value so bounding boxes
 * don't overlap adjacent components when snapped edge-to-edge.
 */
const FIXED_HEIGHTS: Partial<Record<string, number>> = {
  list_item: 72,
  cell: 72,
  divider: 1,
  toggle: 40,
  checkbox: 40,
  radio: 40,
};

function effectiveHeight(type: string, bbHeight: number): number {
  const fixed = FIXED_HEIGHTS[type];
  // Use fixed as a minimum floor so the container is always tall enough for the content.
  return fixed != null ? Math.max(bbHeight, fixed) : bbHeight;
}

// Maps free-form AI labels to the closest available CDS IconName.
// Keyword order matters — more specific terms come first.
const ICON_KEYWORD_MAP: Array<[RegExp, IconName]> = [
  [/heart|like|love|favourite|favorite/i, "heart"],
  [/star|rating|award/i, "star"],
  [/bell|notif/i, "bell"],
  [/home/i, "home"],
  [/search|magnif/i, "magnifyingGlass"],
  [/settings|gear|config/i, "gear"],
  [/close|dismiss|remove|cancel|x\b/i, "close"],
  [/add|plus|create/i, "add"],
  [/trash|delete/i, "trashCan"],
  [/edit|pencil|write/i, "pencil"],
  [/share/i, "share"],
  [/bookmark|save/i, "bookmark"],
  [/camera|photo/i, "camera"],
  [/phone|call/i, "phone"],
  [/mail|email|message/i, "email"],
  [/lock|secure/i, "lock"],
  [/unlock/i, "unlock"],
  [/user|person|profile|account/i, "profile"],
  [/calendar|date|schedule/i, "calendar"],
  [/chart|graph|analytics/i, "chartLine"],
  [/wallet/i, "wallet"],
  [/arrow.?right|forward|next/i, "arrowRight"],
  [/arrow.?left|back/i, "arrowLeft"],
  [/arrow.?up/i, "arrowUp"],
  [/arrow.?down/i, "arrowDown"],
  [/check|tick|done/i, "checkmark"],
  [/warn|alert|caution/i, "warning"],
  [/info/i, "info"],
  [/error/i, "error"],
  [/filter/i, "filter"],
  [/sort/i, "sortDoubleArrow"],
  [/copy|clipboard/i, "copy"],
  [/refresh|reload|sync/i, "refresh"],
  [/eye|view|visible/i, "eye"],
  [/hide|hidden/i, "hiddenEye"],
  [/location|map|pin/i, "location"],
  [/globe|world|web/i, "globe"],
  [/link|url/i, "externalLink"],
  [/qr/i, "qrCode"],
  [/thumb.?up/i, "thumbsUp"],
  [/thumb.?down/i, "thumbsDown"],
  [/more|overflow|ellipsis/i, "more"],
  [/menu|hamburger/i, "menu"],
  [/download/i, "download"],
  [/upload/i, "upload"],
  [/send|paper|plane/i, "paperAirplane"],
  [/play/i, "play"],
  [/pause/i, "pause"],
  [/music|audio|sound/i, "soundOn"],
  [/mic|microphone/i, "microphone"],
  [/grid/i, "grid"],
  [/list/i, "list"],
  [/key/i, "key"],
  [/comment|chat/i, "chatBubble"],
  [/clock|time/i, "clock"],
  [/moon|dark/i, "moon"],
  [/sun|light/i, "sun"],
  [/coin|crypto/i, "singleCoin"],
];

function labelToIconName(label: string): IconName | null {
  for (const [pattern, name] of ICON_KEYWORD_MAP) {
    if (pattern.test(label)) return name;
  }
  return null;
}

function ComponentPreview({
  component,
  listIndex,
  buttonIndex,
}: {
  component: RecognizedComponent;
  listIndex: number;
  buttonIndex: number;
}) {
  const type = component.component_type;
  const hints = component.variant_hints;

  switch (type) {
    case "button": {
      const BUTTON_VARIANTS: ("primary" | "secondary" | "tertiary")[] = ["primary", "secondary", "tertiary"];
      const hintVariant = hints[0] as string | undefined;
      const variant: "primary" | "secondary" | "tertiary" =
        BUTTON_VARIANTS.includes(hintVariant as typeof BUTTON_VARIANTS[number])
          ? (hintVariant as typeof BUTTON_VARIANTS[number])
          : BUTTON_VARIANTS[Math.min(buttonIndex, BUTTON_VARIANTS.length - 1)]!;
      return (
        <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", paddingLeft: 8, paddingRight: 8, boxSizing: "border-box", pointerEvents: "none" }}>
          <Button variant={variant} block>
            {component.label.replace(/button/i, "").trim() || "Button"}
          </Button>
        </div>
      );
    }

    case "button_group": {
      const count = Math.min(Math.max(parseInt(hints[0] ?? "2", 10) || 2, 2), 3);
      const VARIANTS: ("primary" | "secondary" | "tertiary")[] = ["primary", "secondary", "tertiary"];
      return (
        <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", padding: 8, boxSizing: "border-box", pointerEvents: "none" }}>
          <ButtonGroup direction="vertical" block>
            {VARIANTS.slice(0, count).map((variant) => (
              <Button key={variant} variant={variant} block>
                {variant.charAt(0).toUpperCase() + variant.slice(1)}
              </Button>
            ))}
          </ButtonGroup>
        </div>
      );
    }

    case "icon_button":
      return (
        <div style={center}>
          <IconButton name={labelToIconName(component.label) ?? "close"} accessibilityLabel={component.label || "Icon button"} />
        </div>
      );

    case "icon":
      return (
        <div style={center}>
          <Icon name={labelToIconName(component.label) ?? "star"} size="l" color="fgPrimary" />
        </div>
      );

    case "input":
    case "search_input":
      return (
        <div style={previewBase}>
          <TextInput
            label={component.label.replace(/input|text input|field|search/i, "").trim() || "Label"}
            placeholder={type === "search_input" ? "Search..." : "Enter text..."}
            value=""
          />
        </div>
      );

    case "textarea":
      return (
        <div style={previewBase}>
          <TextInput
            label={component.label.replace(/textarea|text area/i, "").trim() || "Description"}
            placeholder="Enter text..."
          />
        </div>
      );

    case "select":
      return (
        <div style={previewBase}>
          <TextInput
            label={component.label.replace(/select|dropdown/i, "").trim() || "Select"}
            placeholder="Choose an option..."
          />
        </div>
      );

    case "card": {
      const cardTitle = component.label.replace(/card/i, "").trim() || "Card Title";
      return (
        <div style={previewBase}>
          <Card size="large">
            <CardHeader description={cardTitle} />
            <CardBody>
              <VStack gap={1}>
                <TextBody>This is a card component with sample content to demonstrate layout.</TextBody>
                <TextBody color="fgMuted">Supporting details go here.</TextBody>
              </VStack>
            </CardBody>
          </Card>
        </div>
      );
    }

    case "avatar":
      return (
        <div style={center}>
          <VStack gap={1} style={{ alignItems: "center" }}>
            <Avatar size="xl" />
            <TextBody color="fgMuted">User</TextBody>
          </VStack>
        </div>
      );

    case "toggle":
      return (
        <div style={{ ...previewBase, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 16px" }}>
          <TextBody>{component.label.replace(/toggle|switch/i, "").trim() || "Toggle"}</TextBody>
          <Switch accessibilityLabel="Toggle" checked />
        </div>
      );

    case "checkbox":
      return (
        <div style={{ ...previewBase, display: "flex", alignItems: "center", gap: 8, padding: "8px 16px" }}>
          <Checkbox accessibilityLabel="Checkbox" value="checked" checked />
          <TextBody>{component.label.replace(/checkbox|check/i, "").trim() || "Option"}</TextBody>
        </div>
      );

    case "radio":
      return (
        <div style={{ ...previewBase, display: "flex", alignItems: "center", gap: 8, padding: "8px 16px" }}>
          <Radio accessibilityLabel="Radio option" value="option" checked />
          <TextBody>{component.label.replace(/radio/i, "").trim() || "Option"}</TextBody>
        </div>
      );

    case "chip":
      return (
        <div style={center}>
          <Chip>{component.label || "Chip"}</Chip>
        </div>
      );

    case "tag":
      return (
        <div style={center}>
          <Tag>{component.label || "Tag"}</Tag>
        </div>
      );

    case "tab_bar":
      return (
        <div style={{ ...previewBase, display: "flex", alignItems: "center", borderBottom: "1px solid #e5e7eb" }}>
          <div style={{ flex: 1, textAlign: "center", padding: "12px 0", borderBottom: "2px solid #0052ff" }}>
            <TextBody as="span" color="fgPrimary">Tab 1</TextBody>
          </div>
          <div style={{ flex: 1, textAlign: "center", padding: "12px 0" }}>
            <TextBody as="span" color="fgMuted">Tab 2</TextBody>
          </div>
          <div style={{ flex: 1, textAlign: "center", padding: "12px 0" }}>
            <TextBody as="span" color="fgMuted">Tab 3</TextBody>
          </div>
        </div>
      );

    case "tab":
      return (
        <div style={center}>
          <TextBody color="fgPrimary">{component.label || "Tab"}</TextBody>
        </div>
      );

    case "nav_bar": {
      const navTitle = component.label.replace(/nav|navigation|bar/i, "").trim() || "Page Title";
      return (
        <div style={{ ...previewBase, display: "flex", alignItems: "center", padding: "8px 16px", background: "#fff", borderBottom: "1px solid #e5e7eb" }}>
          <Icon name="arrowLeft" size="m" color="fg" />
          <TextTitle3 style={{ flex: 1, textAlign: "center" }}>{navTitle}</TextTitle3>
          <div style={{ width: 24 }} />
        </div>
      );
    }

    case "list_item":
    case "cell": {
      const asset = CRYPTO_ASSETS[listIndex % CRYPTO_ASSETS.length]!;
      const isPositive = asset.change.startsWith("+");
      return (
        <div style={{ ...previewBase, justifyContent: "flex-start" }}>
          <ListCell
            media={<Avatar dangerouslySetSize={32} src={asset.imageUrl} alt={asset.name} />}
            titleNode={<span style={{ fontWeight: 500, color: "#000" }}>{asset.name}</span>}
            description={asset.symbol}
            detail={asset.price}
            subdetail={asset.change}
            variant={isPositive ? "positive" : "negative"}
          />
        </div>
      );
    }

    case "divider":
      return (
        <div style={{ ...previewBase, display: "flex", alignItems: "center" }}>
          <Divider />
        </div>
      );

    case "banner":
    case "alert": {
      const bannerVariant = (["warning", "informational", "error", "promotional"].includes(hints[0] ?? "")
        ? hints[0]
        : "informational") as "warning" | "informational" | "error" | "promotional";
      return (
        <div style={previewBase}>
          <Banner
            variant={bannerVariant}
            startIcon="info"
            title={component.label || "Notice"}
          >
            This is an informational message
          </Banner>
        </div>
      );
    }

    case "header":
      return (
        <div style={{ ...previewBase, display: "flex", alignItems: "center", padding: "0 8px" }}>
          <TextTitle1>
            {component.label.replace(/header|heading|title/i, "").trim() || "Heading"}
          </TextTitle1>
        </div>
      );

    case "text": {
      const textContent = component.label.replace(/text|paragraph|body/i, "").trim() || "Paragraph text content goes here";
      return (
        <div style={{ ...previewBase, padding: "4px 8px" }}>
          <TextBody>{textContent}</TextBody>
        </div>
      );
    }

    case "spinner":
    case "progress_bar":
      return (
        <div style={center}>
          <Spinner size={24} />
        </div>
      );

    case "modal":
      return (
        <div style={{ ...previewBase, background: "#fff", borderRadius: 12, padding: 16 }}>
          <VStack gap={2}>
            <TextTitle3>Modal Title</TextTitle3>
            <TextBody color="fgMuted">Modal content goes here</TextBody>
            <Button variant="primary" block>Confirm</Button>
          </VStack>
        </div>
      );

    case "tooltip":
    case "popover":
      return (
        <div style={{ ...previewBase, background: "#0d1117", borderRadius: 8, padding: 12, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <TextBody color="bgPrimary">Tooltip text</TextBody>
        </div>
      );

    case "image":
      return (
        <div style={{
          ...previewBase,
          background: "linear-gradient(135deg, #e8eaed 0%, #d1d5db 50%, #e8eaed 100%)",
          borderRadius: 8,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "column",
          gap: 8,
        }}>
          <Icon name="image" size="l" color="fgMuted" />
          <TextBody color="fgMuted">{component.label.replace(/image|photo|picture/i, "").trim() || "Image"}</TextBody>
        </div>
      );

    case "skeleton":
      return (
        <div style={{ ...previewBase, borderRadius: 8, padding: 16 }}>
          <VStack gap={1}>
            <div style={{ width: "60%", height: 14, background: "#e5e7eb", borderRadius: 4 }} />
            <div style={{ width: "100%", height: 14, background: "#e5e7eb", borderRadius: 4 }} />
            <div style={{ width: "80%", height: 14, background: "#e5e7eb", borderRadius: 4 }} />
          </VStack>
        </div>
      );

    default:
      return (
        <div
          style={{
            ...previewBase,
            border: "1.5px dashed #d1d5db",
            borderRadius: 8,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <TextBody color="fgMuted">{component.label || "Unknown"}</TextBody>
        </div>
      );
  }
}

export function ComponentPreviewOverlay({
  components,
  highlightedId,
  onHighlight,
  onDeleteComponents,
  onRestoreComponents,
  undoRef,
  deleteSelectedRef,
  hasOverlayCompsRef,
  onOverlayCompsChange,
  transform,
  screenWorldX,
  screenWidth,
  previewWorldY,
}: ComponentPreviewOverlayProps) {
  // Drag offsets in world CSS-pixel coordinates so they stay correct across zoom/pan.
  const [offsets, setOffsets] = useState<Record<string, { x: number; y: number }>>({});
  const offsetsRef = useRef(offsets);
  offsetsRef.current = offsets;

  type CompUndoEntry =
    | { type: "move"; id: string; prevOffset: { x: number; y: number } }
    | { type: "delete"; deletedComps: RecognizedComponent[]; prevOffsets: Record<string, { x: number; y: number }>; parentIds: string[]; dupeIds: string[] };
  const compUndoStack = useRef<CompUndoEntry[]>([]);

  // Set of selected component IDs — each shows a bolder bounding box.
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const selectedIdsRef = useRef(selectedIds);
  selectedIdsRef.current = selectedIds;
  // Set to true when a pointer-down turns into a real drag so the subsequent click is suppressed.
  const didDragRef = useRef(false);
  // Tracks which alternative index each component is currently showing (0 = original AI type).
  const [altIndex] = useState<Record<string, number>>({});
  const altIndexRef = useRef(altIndex);
  altIndexRef.current = altIndex;
  const [isDragging, setIsDragging] = useState(false);
  // True while the dragged component is being held over an occupied slot (overlap state).
  const [dragOverlap, setDragOverlap] = useState(false);
  // ID of the component currently snapped to the horizontal center.
  const [snapCenterId, setSnapCenterId] = useState<string | null>(null);
  // World-space Y of an active vertical (edge-to-edge) snap, used to draw a horizontal guide.
  const [snapEdgeY, setSnapEdgeY] = useState<number | null>(null);
  const dragRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    minOffsetX: number;
    maxOffsetX: number;
    minOffsetY: number;
    maxOffsetY: number;
    /** Offset.x value that perfectly centers this component horizontally. */
    centerSnapOffsetX: number;
    /** Component height in world pixels, for edge snapping. */
    compHeight: number;
    /**
     * Candidate Y values (in world bb-space, i.e. relative to previewWorldY) from sibling
     * bounding box edges that the dragged component's top/bottom can snap to.
     */
    snapTargetsY: number[];
    /** Other selected component IDs that should move in unison with the primary. */
    groupIds: string[];
    /** Original offsets for each grouped component, keyed by ID. */
    groupOrigOffsets: Record<string, { x: number; y: number }>;
    /** Set to true once an alt-drag dupe has been spawned from this drag. */
    dupeSpawned?: boolean;
    /** The source component, needed if we convert to dupe mid-drag. */
    comp: RecognizedComponent;
    compWidth: number;
    /** BUTTON_PADDING_Y for button components, 0 otherwise. */
    ghostBtnPad: number;
    /** [top, bottom] ranges in bb-space for every sibling, used to prevent overlap on drop. */
    siblingRanges: Array<[number, number]>;
    /** [top, bottom] VISUAL ranges (adjusted for button shift) — used for dupe ghost slot snapping. */
    visualSiblingRanges: Array<[number, number]>;
  } | null>(null);

  // Ghost(s) rendered during an alt-drag duplication.
  const [dupeGhost, setDupeGhost] = useState<{
    comp: RecognizedComponent;
    screenX: number;
    screenY: number;
    compWidth: number;
    compHeight: number;
    /** offset.x that perfectly centers this component (for snap). */
    centerSnapOffsetX: number;
    snapTargetsY: number[];
    /** Additional ghosts for the other selected components in a multi-dupe. */
    groupGhosts: Array<{
      comp: RecognizedComponent;
      baseScreenX: number;
      baseScreenY: number;
      compWidth: number;
      compHeight: number;
      screenX: number;
      screenY: number;
    }>;
  } | null>(null);
  // User-created duplicates, merged into the render list alongside AI components.
  const [localDupes, setLocalDupes] = useState<RecognizedComponent[]>([]);

  // Tracks state needed during an active dupe drag.
  const dupeRef = useRef<{
    sourceId: string;
    startClientX: number;
    startClientY: number;
    baseScreenX: number;
    baseScreenY: number;
    compWidth: number;
    compHeight: number;
    /** BUTTON_PADDING_Y for button ghosts, 0 otherwise. Used for visual alignment. */
    ghostBtnPad: number;
    centerSnapOffsetX: number;
    snapTargetsY: number[];
    /** Final committed screen position for pointerup. */
    lastScreenX: number;
    lastScreenY: number;
    lastSnappedOffsetX: number;
    lastSnappedOffsetY: number;
    /** [top, bottom] visual ranges (accounting for button shift) for slot snapping. */
    siblingRanges: Array<[number, number]>;
    /** True when the ghost is snapped to a valid (non-overlapping) slot. */
    lastSnapValid: boolean;
    /** Source component — stored here so onUp works even before ghost state propagates. */
    sourceComp: RecognizedComponent;
    /** Additional group members for multi-dupe. */
    groupGhosts: Array<{
      comp: RecognizedComponent;
      baseScreenX: number;
      baseScreenY: number;
      compWidth: number;
      compHeight: number;
    }>;
  } | null>(null);

  const onOverlayCompsChangeRef = useRef(onOverlayCompsChange);
  onOverlayCompsChangeRef.current = onOverlayCompsChange;

  const compUndoHandler = useCallback(() => {
    const entry = compUndoStack.current.pop();
    if (!entry) return;
    switch (entry.type) {
      case "move":
        setOffsets((prev) => ({ ...prev, [entry.id]: entry.prevOffset }));
        break;
      case "delete": {
        if (entry.parentIds.length > 0) {
          const parentComps = entry.deletedComps.filter((c) => entry.parentIds.includes(c.id));
          onRestoreComponents?.(entry.parentIds, parentComps);
        }
        if (entry.dupeIds.length > 0) {
          const dupeComps = entry.deletedComps.filter((c) => entry.dupeIds.includes(c.id));
          setLocalDupes((prev) => [...prev, ...dupeComps]);
          queueMicrotask(() => onOverlayCompsChangeRef.current?.());
        }
        setOffsets((prev) => ({ ...prev, ...entry.prevOffsets }));
        break;
      }
    }
  }, [onRestoreComponents]);

  if (undoRef) undoRef.current = compUndoHandler;

  const scaleRef = useRef(transform.scale);
  scaleRef.current = transform.scale;
  const transformRef = useRef(transform);
  transformRef.current = transform;

  const componentsRef = useRef(components);
  componentsRef.current = components;
  const localDupesRef = useRef(localDupes);
  localDupesRef.current = localDupes;
  const onDeleteComponentsRef = useRef(onDeleteComponents);
  onDeleteComponentsRef.current = onDeleteComponents;

  const deleteSelected = useCallback((): boolean => {
    if (selectedIdsRef.current.size === 0) return false;
    const ids = Array.from(selectedIdsRef.current);
    const prevOffsets: Record<string, { x: number; y: number }> = {};
    for (const id of ids) {
      prevOffsets[id] = offsetsRef.current[id] ?? { x: 0, y: 0 };
    }
    const parentIdSet = new Set(componentsRef.current.map((c) => c.id));
    const dupeIdSet = new Set(localDupesRef.current.map((c) => c.id));
    const parentIds = ids.filter((id) => parentIdSet.has(id));
    const dupeIds = ids.filter((id) => dupeIdSet.has(id));
    const allComps = [...componentsRef.current, ...localDupesRef.current];
    const deletedComps = ids.map((id) => allComps.find((c) => c.id === id)).filter(Boolean) as RecognizedComponent[];
    compUndoStack.current.push({ type: "delete", deletedComps, prevOffsets, parentIds, dupeIds });
    const idsToDelete = new Set(ids);
    setLocalDupes((prev) => {
      const next = prev.filter((c) => !idsToDelete.has(c.id));
      queueMicrotask(() => onOverlayCompsChangeRef.current?.());
      return next;
    });
    if (parentIds.length > 0) onDeleteComponentsRef.current?.(parentIds);
    setSelectedIds(new Set());
    setOffsets((prev) => {
      const next = { ...prev };
      for (const id of ids) delete next[id];
      return next;
    });
    return true;
  }, []);

  if (deleteSelectedRef) deleteSelectedRef.current = deleteSelected;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        (e.key === "Backspace" || e.key === "Delete") &&
        !e.metaKey && !e.ctrlKey &&
        selectedIdsRef.current.size > 0
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
        deleteSelected();
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [deleteSelected]);

  const startDrag = useCallback(
    (e: React.PointerEvent, compId: string) => {
      e.preventDefault();
      e.stopPropagation();

      const allComps = [...components, ...localDupes];
      const comp = allComps.find((c) => c.id === compId);
      if (!comp) return;

      const offset = offsets[compId] ?? { x: 0, y: 0 };
      const bb = comp.bounding_box;
      const alts = COMPONENT_ALTERNATIVES[comp.component_type] ?? [];
      const idx = altIndexRef.current[compId] ?? 0;
      const activeType: string = idx === 0 ? comp.component_type : (alts[(idx - 1) % alts.length] ?? comp.component_type);
      const compH = effectiveHeight(activeType, bb.height);
      const isButtonType = activeType === "button";
      // Padded height is the full rendered height including the above/below spacing.
      const paddedCompH = isButtonType ? compH + BUTTON_PADDING_Y * 2 : compH;
      const isFullWidth = FULL_WIDTH_TYPES.has(activeType);
      const FULL_WIDTH_PADDING = 24;
      const compWidth = isFullWidth ? screenWidth - FULL_WIDTH_PADDING * 2 : bb.width;
      const baseX = isFullWidth ? FULL_WIDTH_PADDING : bb.x;

      const centerSnapOffsetX = (screenWidth - compWidth) / 2 - baseX;

      const siblingRangesForDrag = allComps
        .filter((c) => c.id !== compId)
        .map((c): [number, number] => {
          const sibOffset = offsets[c.id] ?? { x: 0, y: 0 };
          const sibH = effectiveHeight(c.component_type, c.bounding_box.height);
          const sibPaddedH = c.component_type === "button" ? sibH + BUTTON_PADDING_Y * 2 : sibH;
          const sibTop = c.bounding_box.y + sibOffset.y;
          return [sibTop, sibTop + sibPaddedH];
        });

      // Visual sibling ranges account for the button rendering shift: buttons are shifted
      // up by BUTTON_PADDING_Y, so their visual extent differs from their logical bb range.
      // These are used exclusively by the dupe ghost slot-snap so the ghost aligns
      // pixel-perfect with the visual edges of sibling components.
      const visualSiblingRangesForDrag = allComps
        .filter((c) => c.id !== compId)
        .map((c): [number, number] => {
          const sibOffset = offsets[c.id] ?? { x: 0, y: 0 };
          const sibH = effectiveHeight(c.component_type, c.bounding_box.height);
          const sibBtnPad = c.component_type === "button" ? BUTTON_PADDING_Y : 0;
          const sibTop = c.bounding_box.y + sibOffset.y;
          // Visual top is shifted up by sibBtnPad; visual height = sibH + 2*sibBtnPad but
          // shifted up means visual extent is [sibTop - sibBtnPad, sibTop + sibH + sibBtnPad].
          return [sibTop - sibBtnPad, sibTop + sibH + sibBtnPad];
        });

      const snapTargetsY = siblingRangesForDrag.flatMap(([t, b]) => [t, b]);

      const minOffsetX = -baseX;
      const maxOffsetX = screenWidth - compWidth - baseX;
      const minOffsetY = -bb.y;
      const maxOffsetY = SCREEN_HEIGHT - compH - bb.y;

      // Collect other selected components that should move in unison.
      const sel = selectedIdsRef.current;
      const groupIds = sel.size > 1 && sel.has(compId)
        ? [...sel].filter((sid) => sid !== compId)
        : [];
      const groupOrigOffsets: Record<string, { x: number; y: number }> = {};
      for (const sid of groupIds) {
        groupOrigOffsets[sid] = offsets[sid] ?? { x: 0, y: 0 };
      }

      const effectiveComp = activeType !== comp.component_type
        ? { ...comp, component_type: activeType }
        : comp;

      dragRef.current = {
        id: compId,
        startX: e.clientX,
        startY: e.clientY,
        origX: offset.x,
        origY: offset.y,
        minOffsetX,
        maxOffsetX,
        minOffsetY,
        maxOffsetY,
        centerSnapOffsetX,
        compHeight: paddedCompH,
        ghostBtnPad: isButtonType ? BUTTON_PADDING_Y : 0,
        snapTargetsY,
        siblingRanges: siblingRangesForDrag,
        visualSiblingRanges: visualSiblingRangesForDrag,
        groupIds,
        groupOrigOffsets,
        comp: effectiveComp,
        compWidth,
      };
      didDragRef.current = false;
      setIsDragging(true);
      onHighlight(compId);
    },
    [offsets, onHighlight, components, localDupes, screenWidth, screenWorldX, previewWorldY]
  );

  useEffect(() => {
    if (!isDragging) return;

    // Snap threshold in screen pixels — feels natural regardless of zoom level.
    const SNAP_THRESHOLD_PX = 24;
    // Grid size in world pixels. 8px matches Figma's default base grid and snaps
    // to absolute canvas coordinates so components always land on clean multiples.
    const GRID = 8;

    const onMove = (e: PointerEvent) => {
      if (!dragRef.current) return;

      // Alt pressed mid-drag: convert to duplicate. Reset the original's
      // position and spawn a new clone at the current location.
      if (e.altKey && !dragRef.current.dupeSpawned) {
        dragRef.current.dupeSpawned = true;
        const d = dragRef.current;
        const { scale, panX, panY } = transformRef.current;
        const bb = d.comp.bounding_box;
        const isFullWidth = FULL_WIDTH_TYPES.has(d.comp.component_type);
        const FULL_WIDTH_PADDING = 24;
        const screenWX = screenWorldXRef.current;
        const previewWY = previewWorldYRef.current;
        // Reset the original component to its starting position.
        setOffsets((prev) => ({ ...prev, [d.id]: { x: d.origX, y: d.origY } }));

        // Use the source's resting position (d.origX/Y) in raw bb-space.
        // bottomSnapShift is applied only at render time (to the ghost div)
        // so the committed bb.y stays in raw bb-space and doesn't break the
        // render-time bottomSnapShift recalculation.
        const worldX = isFullWidth
          ? screenWX + FULL_WIDTH_PADDING + d.origX
          : screenWX + bb.x + d.origX;
        const worldY = previewWY + bb.y + d.origY;

        // Build visual sibling ranges in raw bb-space (no bottomSnapShift).
        const srcEffH = effectiveHeight(d.comp.component_type, d.comp.bounding_box.height);
        const srcBtnPad = d.comp.component_type === "button" ? BUTTON_PADDING_Y : 0;
        const srcTop = d.comp.bounding_box.y + d.origY;
        const dupeVisualSiblingRanges: Array<[number, number]> = [
          ...(d.visualSiblingRanges ?? d.siblingRanges),
          [srcTop - srcBtnPad, srcTop + srcEffH + srcBtnPad],
        ];

        // Use the original mousedown position as the pivot so the ghost
        // maintains the same grab-point offset as the source. If the user
        // clicked near the top, the ghost's top stays near the cursor; if
        // they clicked near the bottom, the ghost's bottom stays near.
        // This matches Figma's natural grab-offset behavior.
        const baseScreenX = worldX * scale + panX;
        const baseScreenY = worldY * scale + panY;
        const initGhostScreenX = baseScreenX + (e.clientX - d.startX);
        const initGhostScreenY = baseScreenY + (e.clientY - d.startY);

        // Spawn the dupe ghost.
        dupeRef.current = {
          sourceId: d.id,
          sourceComp: d.comp,
          startClientX: d.startX,
          startClientY: d.startY,
          baseScreenX,
          baseScreenY,
          compWidth: d.compWidth,
          compHeight: d.compHeight,
          ghostBtnPad: d.ghostBtnPad ?? 0,
          centerSnapOffsetX: d.centerSnapOffsetX,
          snapTargetsY: d.snapTargetsY,
          siblingRanges: dupeVisualSiblingRanges,
          lastScreenX: initGhostScreenX,
          lastScreenY: initGhostScreenY,
          lastSnappedOffsetX: 0,
          lastSnappedOffsetY: 0,
          lastSnapValid: false,
          groupGhosts: [],
        };
        setDupeGhost({
          comp: d.comp,
          screenX: initGhostScreenX,
          screenY: initGhostScreenY,
          compWidth: d.compWidth,
          compHeight: d.compHeight,
          centerSnapOffsetX: d.centerSnapOffsetX,
          snapTargetsY: d.snapTargetsY,
          groupGhosts: [],
        });
        dragRef.current = null;
        setIsDragging(false);
        setSnapCenterId(null);
        setSnapEdgeY(null);
        return;
      }

      const {
        id, startX, startY, origX, origY,
        minOffsetX, maxOffsetX, minOffsetY, maxOffsetY,
        centerSnapOffsetX, compHeight, snapTargetsY, siblingRanges,
        groupIds, groupOrigOffsets,
      } = dragRef.current;
      const rawX = origX + (e.clientX - startX) / scaleRef.current;
      const rawY = origY + (e.clientY - startY) / scaleRef.current;
      if (!didDragRef.current) {
        const dist = Math.hypot(e.clientX - startX, e.clientY - startY);
        if (dist >= 3) didDragRef.current = true;
        else return;
      }

      const thresholdWorld = SNAP_THRESHOLD_PX / scaleRef.current;

      // bbX / bbY are the component's absolute position in bb-space (relative to
      // previewWorldY). Grid snap operates on the absolute position so components
      // always land on clean GRID-multiples regardless of their starting position.
      const bbX = -minOffsetX;  // absolute X of the component's left edge
      const bbY = -minOffsetY;  // absolute Y of the component's top edge

      // Horizontal: center snap takes priority, then absolute-grid snap.
      const isNearCenter = Math.abs(rawX - centerSnapOffsetX) < thresholdWorld;
      const clampedX = Math.max(minOffsetX, Math.min(maxOffsetX, rawX));
      const snappedX = isNearCenter
        ? centerSnapOffsetX
        : Math.round((bbX + clampedX) / GRID) * GRID - bbX;

      // Vertical: edge snap takes priority, then absolute-grid snap.
      const clampedY = Math.max(minOffsetY, Math.min(maxOffsetY, rawY));
      let snappedY = Math.round((bbY + clampedY) / GRID) * GRID - bbY;
      let snapY: number | null = null;

      for (const target of snapTargetsY) {
        const snapTopOffsetY = target - bbY;
        const snapBottomOffsetY = target - bbY - compHeight;

        if (Math.abs(rawY - snapTopOffsetY) < thresholdWorld) {
          snappedY = Math.max(minOffsetY, Math.min(maxOffsetY, snapTopOffsetY));
          snapY = target;
          break;
        }
        if (Math.abs(rawY - snapBottomOffsetY) < thresholdWorld) {
          snappedY = Math.max(minOffsetY, Math.min(maxOffsetY, snapBottomOffsetY));
          snapY = target;
          break;
        }
      }

      setSnapCenterId(isNearCenter ? id : null);
      setSnapEdgeY(snapY);

      // Prevent overlap: if the resolved position overlaps any sibling, push the
      // component out to the nearest non-overlapping edge and flag the invalid state.
      const dragTop = bbY + snappedY;
      const dragBot = dragTop + compHeight;
      let overlapping = false;
      for (const [sibTop, sibBot] of siblingRanges) {
        if (dragTop < sibBot && dragBot > sibTop) {
          const pushAbove = sibTop - bbY - compHeight;
          const pushBelow = sibBot - bbY;
          snappedY = Math.abs(pushAbove - rawY) < Math.abs(pushBelow - rawY) ? pushAbove : pushBelow;
          overlapping = true;
          break;
        }
      }
      setDragOverlap(overlapping);

      // Compute the world-pixel delta from the primary component's raw movement.
      const deltaX = snappedX - origX;
      const deltaY = snappedY - origY;

      setOffsets((prev) => {
        const next = { ...prev, [id]: { x: snappedX, y: snappedY } };
        // Apply the same delta to every grouped component.
        for (const sid of groupIds) {
          const orig = groupOrigOffsets[sid] ?? { x: 0, y: 0 };
          next[sid] = { x: orig.x + deltaX, y: orig.y + deltaY };
        }
        return next;
      });
    };

    const onUp = () => {
      if (dragRef.current && didDragRef.current) {
        const { id, origX, origY } = dragRef.current;
        compUndoStack.current.push({ type: "move", id, prevOffset: { x: origX, y: origY } });
      }
      dragRef.current = null;
      setIsDragging(false);
      setDragOverlap(false);
      setSnapCenterId(null);
      setSnapEdgeY(null);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [isDragging]);

  // Stable refs so the persistent dupe listeners always see the latest values without deps.
  const previewWorldYRef = useRef(previewWorldY);
  previewWorldYRef.current = previewWorldY;
  const screenWorldXRef = useRef(screenWorldX);
  screenWorldXRef.current = screenWorldX;
  // Mirror of dupeGhost state as a ref so onUp can read it synchronously.
  const dupeGhostRef = useRef(dupeGhost);
  dupeGhostRef.current = dupeGhost;

  // Persistent dupe-drag listeners — registered once, gated on dupeRef synchronously.
  // This avoids the async React state update gap that caused events to be missed when
  // the user released the pointer before the state-gated useEffect had a chance to run.
  useEffect(() => {
    const SNAP_THRESHOLD_PX = 24;
    // 8px grid — matches the regular drag and Figma's default base grid.
    const GRID = 8;

    const onMove = (e: PointerEvent) => {
      if (!dupeRef.current) return;
      const { startClientX, startClientY, baseScreenX, baseScreenY, compWidth, compHeight, ghostBtnPad = 0, centerSnapOffsetX, siblingRanges } = dupeRef.current;
      const { scale, panX, panY } = transformRef.current;
      const thresholdWorld = SNAP_THRESHOLD_PX / scale;

      const rawOffsetX = (e.clientX - startClientX) / scale;
      const rawOffsetY = (e.clientY - startClientY) / scale;

      // bbX / bbY: ghost's base position in world space (bb-coordinate space).
      const bbX = (baseScreenX - panX) / scale;
      const bbY = (baseScreenY - panY) / scale - previewWorldYRef.current;

      // Horizontal: center snap takes priority, then absolute-grid snap.
      const isNearCenter = Math.abs(rawOffsetX - centerSnapOffsetX) < thresholdWorld;
      const snappedOffsetX = isNearCenter
        ? centerSnapOffsetX
        : Math.round((bbX + rawOffsetX) / GRID) * GRID - bbX;
      setSnapCenterId(isNearCenter ? "dupe" : null);

      // siblingRanges now stores VISUAL ranges (accounting for button shift).
      // ghostBtnPad = BUTTON_PADDING_Y for button ghosts, 0 for non-button.
      //
      // Ghost's visual extent (world-Y, relative to previewWorldY):
      //   visual top    = (bbY + rawOffsetY) - ghostBtnPad
      //   visual bottom = (bbY + rawOffsetY) - ghostBtnPad + compHeight
      //
      // Slot above: ghost visual bottom meets sib visual top  → ghostWorldY = sibTop_visual + ghostBtnPad - compHeight
      // Slot below: ghost visual top meets sib visual bottom → ghostWorldY = sibBot_visual + ghostBtnPad
      // Threshold = 75% of the ghost's height. Since the ghost is centered on
      // the cursor, its edge is compHeight/2 from the cursor. This threshold
      // means the snap fires when the cursor is just outside the source boundary.
      const dupeThresholdWorld = compHeight * 0.75;

      const ghostVisualTop = bbY + rawOffsetY - ghostBtnPad;
      const ghostVisualBot = ghostVisualTop + compHeight;

      let snappedOffsetY = Math.round((bbY + rawOffsetY) / GRID) * GRID - bbY;
      let edgeSnapTargetY: number | null = null;
      let bestSlotDist = dupeThresholdWorld;

      for (const [sibVisualTop, sibVisualBot] of siblingRanges) {
        // Slot above: ghost visual bottom aligns with sib visual top.
        const slotAboveGhostWorldY = sibVisualTop + ghostBtnPad - compHeight;
        const distAbove = Math.abs(ghostVisualBot - sibVisualTop);
        if (distAbove < bestSlotDist) {
          bestSlotDist = distAbove;
          snappedOffsetY = slotAboveGhostWorldY - bbY;
          edgeSnapTargetY = sibVisualTop + ghostBtnPad; // value for the horizontal guide line
        }
        // Slot below: ghost visual top aligns with sib visual bottom.
        const slotBelowGhostWorldY = sibVisualBot + ghostBtnPad;
        const distBelow = Math.abs(ghostVisualTop - sibVisualBot);
        if (distBelow < bestSlotDist) {
          bestSlotDist = distBelow;
          snappedOffsetY = slotBelowGhostWorldY - bbY;
          edgeSnapTargetY = sibVisualBot + ghostBtnPad;
        }
      }
      setSnapEdgeY(edgeSnapTargetY);
      dupeRef.current.lastSnapValid = edgeSnapTargetY !== null;

      const newScreenX = baseScreenX + snappedOffsetX * scale;
      const newScreenY = baseScreenY + snappedOffsetY * scale;

      dupeRef.current.lastScreenX = newScreenX;
      dupeRef.current.lastScreenY = newScreenY;
      dupeRef.current.lastSnappedOffsetX = snappedOffsetX;
      dupeRef.current.lastSnappedOffsetY = snappedOffsetY;

      setDupeGhost((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          screenX: newScreenX,
          screenY: newScreenY,
          groupGhosts: prev.groupGhosts.map((g) => ({
            ...g,
            screenX: g.baseScreenX + snappedOffsetX * scale,
            screenY: g.baseScreenY + snappedOffsetY * scale,
          })),
        };
      });
    };

    const onUp = () => {
      if (!dupeRef.current) { setDupeGhost(null); return; }

      const captured = dupeRef.current;

      const sourceComp = captured.sourceComp ?? dupeGhostRef.current?.comp;
      if (!sourceComp) { dupeRef.current = null; setDupeGhost(null); return; }

      const { scale, panX, panY } = transformRef.current;
      const snappedOffsetX = captured.lastSnappedOffsetX;
      const snappedOffsetY = captured.lastSnappedOffsetY;
      const pwy = previewWorldYRef.current;
      const swx = screenWorldXRef.current;
      const { compHeight, ghostBtnPad = 0, siblingRanges } = captured;

      // Compute where the ghost would land and check for overlap before committing.
      const bbY = (captured.baseScreenY - panY) / scale - pwy;
      const ghostWorldY = bbY + snappedOffsetY;
      const ghostVisualTop = ghostWorldY - ghostBtnPad;
      const ghostVisualBot = ghostVisualTop + compHeight;

      let overlaps = false;
      for (const [sibTop, sibBot] of siblingRanges) {
        if (ghostVisualTop < sibBot && ghostVisualBot > sibTop) {
          overlaps = true;
          break;
        }
      }

      if (overlaps) {
        dupeRef.current = null;
        setDupeGhost(null);
        setSnapCenterId(null);
        setSnapEdgeY(null);
        return;
      }

      const makeNewComp = (src: RecognizedComponent, baseSX: number, baseSY: number): RecognizedComponent => {
        const worldX = (baseSX + snappedOffsetX * scale - panX) / scale;
        const worldY = (baseSY + snappedOffsetY * scale - panY) / scale;
        return {
          ...src,
          id: `dupe_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          bounding_box: {
            ...src.bounding_box,
            x: Math.max(0, worldX - swx),
            y: Math.max(0, worldY - pwy),
          },
        };
      };

      const liveGhost = dupeGhostRef.current;
      const groupGhosts = liveGhost?.groupGhosts ?? captured.groupGhosts;
      setLocalDupes((prev) => [
        ...prev,
        makeNewComp(sourceComp, captured.baseScreenX, captured.baseScreenY),
        ...groupGhosts.map((g) => makeNewComp(g.comp, g.baseScreenX, g.baseScreenY)),
      ]);

      dupeRef.current = null;
      setDupeGhost(null);
      setSnapCenterId(null);
      setSnapEdgeY(null);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, []); // Empty deps — listeners are always active, gated by dupeRef.current internally.

  const hasComps = components.length > 0 || localDupes.length > 0;
  if (hasOverlayCompsRef) hasOverlayCompsRef.current = hasComps;
  if (!hasComps) return null;

  const { scale, panX, panY } = transform;
  const draggingId = dragRef.current?.id ?? null;

  // Screen-space X of the vertical center guide line.
  const centerGuideScreenX = (screenWorldX + screenWidth / 2) * scale + panX;
  // Screen-space X bounds of the guide lines (left/right edges of the screen).
  const guideLeft = screenWorldX * scale + panX;
  const guideRight = (screenWorldX + screenWidth) * scale + panX;
  // Compute bottomSnapShift from AI-recognized components only (not localDupes)
  // so that adding/removing dupes never changes the shift and causes jumps.
  const BOTTOM_SAFE_AREA = 34;
  const bottomThreshold = SCREEN_HEIGHT / 2;
  let bottomSnapShift = 0;
  if (components.length > 0) {
    const minYComp = Math.min(...components.map((c) => c.bounding_box.y));
    const maxBottomComp = Math.max(
      ...components.map((c) => {
        const h = effectiveHeight(c.component_type, c.bounding_box.height);
        return c.bounding_box.y + (c.component_type === "button" ? h + BUTTON_PADDING_Y * 2 : h);
      })
    );
    if (minYComp >= bottomThreshold) {
      bottomSnapShift = (SCREEN_HEIGHT - BOTTOM_SAFE_AREA) - maxBottomComp;
    }
  }

  // Screen-space Y of the horizontal edge-snap guide (includes bottomSnapShift for visual alignment).
  const snapEdgeScreenY = snapEdgeY !== null
    ? (previewWorldY + snapEdgeY + bottomSnapShift) * scale + panY
    : null;

  return (
    <div
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        zIndex: 3,
      }}
    >
      {/* Transparent hit area — clears selection when clicking empty canvas space. */}
      {selectedIds.size > 0 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "all",
            zIndex: 0,
          }}
          onClick={() => setSelectedIds(new Set())}
        />
      )}
      {snapCenterId && (
        <div
          style={{
            position: "absolute",
            left: centerGuideScreenX,
            top: 0,
            width: 1,
            height: "100%",
            background: "#3b82f6",
            opacity: 0.6,
            transform: "translateX(-0.5px)",
            pointerEvents: "none",
          }}
        />
      )}
      {snapEdgeScreenY !== null && (
        <div
          style={{
            position: "absolute",
            left: guideLeft,
            top: snapEdgeScreenY,
            width: guideRight - guideLeft,
            height: 1,
            background: "#3b82f6",
            opacity: 0.6,
            transform: "translateY(-0.5px)",
            pointerEvents: "none",
          }}
        />
      )}
      {dupeGhost && (() => {
        // Buttons are rendered BUTTON_PADDING_Y px higher than their raw bounding-box Y
        // (see the main render loop). Apply the same shift to ghosts so the ghost
        // accurately previews where the committed component will appear.
        const ghostBtnShift = (comp: RecognizedComponent) =>
          comp.component_type === "button" ? BUTTON_PADDING_Y * scale : 0;
        const ghostPaddingY = (comp: RecognizedComponent) =>
          comp.component_type === "button" ? BUTTON_PADDING_Y : 0;

        // Ghost is always visible so the user can see what they're dragging.
        // Brighter when snapped to a valid slot, dimmer when floating freely.
        const ghostOpacity = snapEdgeY !== null ? 0.7 : 0.35;

        return (
        <>
          <div
            style={{
              position: "absolute",
              left: dupeGhost.screenX,
              top: dupeGhost.screenY - ghostBtnShift(dupeGhost.comp) + bottomSnapShift * scale,
              width: dupeGhost.compWidth,
              height: dupeGhost.compHeight,
              paddingTop: ghostPaddingY(dupeGhost.comp),
              paddingBottom: ghostPaddingY(dupeGhost.comp),
              boxSizing: "border-box",
              transform: `scale(${scale})`,
              transformOrigin: "top left",
              opacity: ghostOpacity,
              outline: "2px dashed #3b82f6",
              outlineOffset: "2px",
              borderRadius: 2,
              pointerEvents: "none",
              zIndex: 20,
            }}
          >
            <ComponentPreview component={dupeGhost.comp} listIndex={0} buttonIndex={0} />
          </div>
          {dupeGhost.groupGhosts.map((g, i) => (
            <div
              key={`ghost-group-${i}`}
              style={{
                position: "absolute",
                left: g.screenX,
                top: g.screenY - ghostBtnShift(g.comp) + bottomSnapShift * scale,
                width: g.compWidth,
                height: g.compHeight,
                paddingTop: ghostPaddingY(g.comp),
                paddingBottom: ghostPaddingY(g.comp),
                boxSizing: "border-box",
                transform: `scale(${scale})`,
                transformOrigin: "top left",
                opacity: ghostOpacity,
                outline: "2px dashed #3b82f6",
                outlineOffset: "2px",
                borderRadius: 2,
                pointerEvents: "none",
                zIndex: 20,
              }}
            >
              <ComponentPreview component={g.comp} listIndex={0} buttonIndex={0} />
            </div>
          ))}
        </>
        );
      })()}
      {(() => {
        const allComps = [...components, ...localDupes];

        const paddedH = (c: typeof allComps[number]) => {
          const h = effectiveHeight(c.component_type, c.bounding_box.height);
          return c.component_type === "button" ? h + BUTTON_PADDING_Y * 2 : h;
        };

        // Pre-compute which components are alone on their row (no Y-range overlap with any sibling).
        const soloIds = new Set(
          allComps
            .filter((c) => {
              const cH = paddedH(c);
              const cTop = c.bounding_box.y - (c.component_type === "button" ? BUTTON_PADDING_Y : 0);
              return !allComps.some((other) => {
                if (other.id === c.id) return false;
                const oH = paddedH(other);
                const oTop = other.bounding_box.y - (other.component_type === "button" ? BUTTON_PADDING_Y : 0);
                return (
                  oTop < cTop + cH &&
                  oTop + oH > cTop
                );
              });
            })
            .map((c) => c.id)
        );

        const listIndexMap = new Map<string, number>();
        let listCount = 0;
        for (const c of allComps) {
          if (c.component_type === "list_item" || c.component_type === "cell") {
            listIndexMap.set(c.id, listCount++);
          }
        }

        const buttonIndexMap = new Map<string, number>();
        const buttons = allComps
          .filter((c) => c.component_type === "button")
          .sort((a, b) => a.bounding_box.y - b.bounding_box.y);
        buttons.forEach((c, i) => buttonIndexMap.set(c.id, i));

        return allComps.map((comp) => {
        const bb = comp.bounding_box;

        // Resolve the currently displayed type, cycling through alternatives on refresh.
        const alternatives = COMPONENT_ALTERNATIVES[comp.component_type] ?? [];
        const currentAltIdx = altIndex[comp.id] ?? 0;
        const effectiveType: string = currentAltIdx === 0
          ? comp.component_type
          : (alternatives[(currentAltIdx - 1) % alternatives.length] ?? comp.component_type);

        const compH = effectiveHeight(effectiveType, bb.height);
        const isButtonComp = effectiveType === "button";
        // Padded height: buttons get 8px breathing room above and below.
        const displayH = isButtonComp ? compH + BUTTON_PADDING_Y * 2 : compH;
        const offset = offsets[comp.id] ?? { x: 0, y: 0 };
        const isHighlighted = highlightedId === comp.id;
        const isBeingDragged = draggingId === comp.id;
        const isSelected = selectedIds.has(comp.id);

        const isFullWidth = FULL_WIDTH_TYPES.has(effectiveType);
        const isSolo = soloIds.has(comp.id);

        // Full-width components span the screen with 24px horizontal inset on each side.
        const FULL_WIDTH_PADDING = 24;
        // Solo components fill the full screen width; their inner padding provides visual breathing room.
        const compWidth = isFullWidth || isSolo ? screenWidth - FULL_WIDTH_PADDING * 2 : bb.width;
        const worldX = isFullWidth || isSolo
          ? screenWorldX + FULL_WIDTH_PADDING + offset.x
          : screenWorldX + bb.x + offset.x;

        // For buttons, shift the bounding box up by BUTTON_PADDING_Y so the padding
        // is equally distributed above and below the button content.
        const worldY = previewWorldY + bb.y + bottomSnapShift + offset.y - (isButtonComp ? BUTTON_PADDING_Y : 0);

        const screenX = worldX * scale + panX;
        const screenY = worldY * scale + panY;

        return (
          <div
            key={comp.id}
            style={{
              position: "absolute",
              left: screenX,
              top: screenY,
              width: compWidth,
              height: displayH,
              paddingTop: isButtonComp ? BUTTON_PADDING_Y : 0,
              paddingBottom: isButtonComp ? BUTTON_PADDING_Y : 0,
              boxSizing: "border-box",
              pointerEvents: "all",
              cursor: isBeingDragged ? "grabbing" : "grab",
              transition: isBeingDragged ? "none" : "opacity 0.2s, outline 0.15s",
              // Dim and red-outline when dragging into an occupied slot (Figma-like invalid state).
              opacity: isBeingDragged && dragOverlap ? 0.15 : 1,
              transformOrigin: "top left",
              transform: `scale(${scale})`,
              outline: isBeingDragged && dragOverlap
                ? "2px solid #ef4444"
                : isBeingDragged || isSelected
                ? `3px solid #3b82f6`
                : isHighlighted
                ? "1.5px solid #93c5fd"
                : "1.5px solid transparent",
              outlineOffset: isSelected ? "2px" : "0px",
              borderRadius: 2,
              filter: "none",
              zIndex: isBeingDragged ? 10 : isSelected ? 5 : 0,
              userSelect: "none",
            }}
            onPointerDown={(e) => startDrag(e, comp.id)}
            onClick={(e) => {
              e.stopPropagation();
              if (didDragRef.current) return;
              setSelectedIds((prev) => {
                const next = new Set(prev);
                if (e.shiftKey) {
                  next.has(comp.id) ? next.delete(comp.id) : next.add(comp.id);
                } else {
                  if (next.size === 1 && next.has(comp.id)) {
                    next.clear();
                  } else {
                    next.clear();
                    next.add(comp.id);
                  }
                }
                return next;
              });
            }}
            onMouseEnter={() => { if (!isDragging) onHighlight(comp.id); }}
            onMouseLeave={() => { if (!isDragging) onHighlight(null); }}
          >
            <ComponentPreview
              component={effectiveType !== comp.component_type ? { ...comp, component_type: effectiveType } : comp}
              listIndex={listIndexMap.get(comp.id) ?? 0}
              buttonIndex={buttonIndexMap.get(comp.id) ?? 0}
            />
            {/* Transparent overlay prevents CDS components from capturing pointer events */}
            <div style={{ position: "absolute", inset: 0, zIndex: 1 }} />
          </div>
        );
        });
      })()}
    </div>
  );
}

const previewBase: React.CSSProperties = {
  width: "100%",
  height: "100%",
  display: "flex",
  flexDirection: "column",
  justifyContent: "center",
  pointerEvents: "none",
};

const center: React.CSSProperties = {
  ...previewBase,
  alignItems: "center",
};
