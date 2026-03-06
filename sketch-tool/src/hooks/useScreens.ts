import { useState, useCallback, useRef } from "react";
import type { Screen, FlowConnection, Stroke, RecognizedComponent, Point } from "../types";
import { SCREEN_WIDTH, SCREEN_HEIGHT, SCREEN_GAP } from "../types";

type UndoEntry =
  | { type: "addStroke"; screenId: string; strokeId: string }
  | { type: "removeStroke"; screenId: string; stroke: Stroke; index: number }
  | { type: "moveStroke"; screenId: string; strokeId: string; dx: number; dy: number }
  | { type: "clearScreen"; screenId: string; strokes: Stroke[]; components: RecognizedComponent[]; acceptedIds: string[] };

let nextScreenId = 1;

function createScreen(x: number, y: number, label: string): Screen {
  return {
    id: `screen-${nextScreenId++}`,
    x,
    y,
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT,
    strokes: [],
    components: [],
    acceptedIds: [],
    label,
  };
}

export function useScreens() {
  const [screens, setScreens] = useState<Screen[]>(() => [
    createScreen(0, 0, "Screen 1"),
  ]);
  const [activeScreenId, setActiveScreenId] = useState<string>(
    () => screens[0]!.id
  );
  const [connections, setConnections] = useState<FlowConnection[]>([]);
  const undoStack = useRef<UndoEntry[]>([]);

  const activeScreen = screens.find((s) => s.id === activeScreenId) ?? screens[0]!;

  const addScreen = useCallback(() => {
    setScreens((prev) => {
      const rightmost = prev.reduce(
        (max, s) => Math.max(max, s.x + s.width),
        -Infinity
      );
      const x = rightmost + SCREEN_GAP;
      const label = `Screen ${prev.length + 1}`;
      const newScreen = createScreen(x, 0, label);
      return [...prev, newScreen];
    });
  }, []);

  const addScreenAdjacentTo = useCallback(
    (screenId: string, side: "left" | "right" | "top") => {
      setScreens((prev) => {
        const source = prev.find((s) => s.id === screenId);
        if (!source) return prev;

        let x = source.x;
        let y = source.y;

        switch (side) {
          case "right":
            x = source.x + source.width + SCREEN_GAP;
            break;
          case "left":
            x = source.x - SCREEN_WIDTH - SCREEN_GAP;
            break;
          case "top":
            y = source.y - SCREEN_HEIGHT - SCREEN_GAP;
            break;
        }

        const label = `Screen ${prev.length + 1}`;
        const newScreen = createScreen(x, y, label);
        return [...prev, newScreen];
      });
    },
    []
  );

  const removeScreen = useCallback(
    (id: string) => {
      setScreens((prev) => {
        if (prev.length <= 1) return prev;
        return prev.filter((s) => s.id !== id);
      });
      setConnections((prev) =>
        prev.filter((c) => c.fromScreenId !== id && c.toScreenId !== id)
      );
      setActiveScreenId((prevId) => {
        if (prevId !== id) return prevId;
        const remaining = screens.filter((s) => s.id !== id);
        return remaining[0]?.id ?? "";
      });
    },
    [screens]
  );

  const addStroke = useCallback((screenId: string, stroke: Stroke) => {
    const withId = stroke.id ? stroke : { ...stroke, id: `s_${Date.now()}_${Math.random().toString(36).slice(2, 7)}` };
    undoStack.current.push({ type: "addStroke", screenId, strokeId: withId.id });
    setScreens((prev) =>
      prev.map((s) =>
        s.id === screenId ? { ...s, strokes: [...s.strokes, withId] } : s
      )
    );
  }, []);

  const undo = useCallback(() => {
    const entry = undoStack.current.pop();
    if (!entry) return;

    setScreens((prev) =>
      prev.map((s) => {
        if (s.id !== entry.screenId) return s;
        switch (entry.type) {
          case "addStroke":
            return { ...s, strokes: s.strokes.filter((st) => st.id !== entry.strokeId) };
          case "removeStroke": {
            const restored = [...s.strokes];
            restored.splice(entry.index, 0, entry.stroke);
            return { ...s, strokes: restored };
          }
          case "moveStroke":
            return {
              ...s,
              strokes: s.strokes.map((st) =>
                st.id === entry.strokeId
                  ? { ...st, points: st.points.map((p) => ({ ...p, x: p.x - entry.dx, y: p.y - entry.dy })) }
                  : st
              ),
            };
          case "clearScreen":
            return { ...s, strokes: entry.strokes, components: entry.components, acceptedIds: entry.acceptedIds };
          default:
            return s;
        }
      })
    );
  }, []);

  const removeStroke = useCallback((screenId: string, strokeId: string) => {
    setScreens((prev) => {
      const screen = prev.find((s) => s.id === screenId);
      if (screen) {
        const index = screen.strokes.findIndex((st) => st.id === strokeId);
        const stroke = screen.strokes[index];
        if (stroke) {
          undoStack.current.push({ type: "removeStroke", screenId, stroke, index });
        }
      }
      return prev.map((s) =>
        s.id === screenId
          ? { ...s, strokes: s.strokes.filter((st) => st.id !== strokeId) }
          : s
      );
    });
  }, []);

  const moveStroke = useCallback((screenId: string, strokeId: string, dx: number, dy: number) => {
    setScreens((prev) =>
      prev.map((s) => {
        if (s.id !== screenId) return s;
        return {
          ...s,
          strokes: s.strokes.map((st) => {
            if (st.id !== strokeId) return st;
            return {
              ...st,
              points: st.points.map((p) => ({
                ...p,
                x: p.x + dx,
                y: p.y + dy,
              })),
            };
          }),
        };
      })
    );
  }, []);

  const commitStrokeMove = useCallback((screenId: string, strokeId: string, totalDx: number, totalDy: number) => {
    if (totalDx === 0 && totalDy === 0) return;
    undoStack.current.push({ type: "moveStroke", screenId, strokeId, dx: totalDx, dy: totalDy });
  }, []);

  const clearScreen = useCallback((screenId: string) => {
    setScreens((prev) => {
      const screen = prev.find((s) => s.id === screenId);
      if (screen && (screen.strokes.length > 0 || screen.components.length > 0)) {
        undoStack.current.push({
          type: "clearScreen",
          screenId,
          strokes: screen.strokes,
          components: screen.components,
          acceptedIds: screen.acceptedIds,
        });
      }
      return prev.map((s) =>
        s.id === screenId
          ? { ...s, strokes: [], components: [], acceptedIds: [] }
          : s
      );
    });
  }, []);

  const setScreenComponents = useCallback(
    (
      screenId: string,
      components: RecognizedComponent[],
      accepted: string[]
    ) => {
      setScreens((prev) =>
        prev.map((s) => {
          if (s.id !== screenId) return s;

          // Merge: keep existing components that the new analysis didn't
          // re-detect, as long as their bounding boxes still overlap with
          // actual strokes on the screen (i.e. the drawing hasn't been erased).
          const newIds = new Set(components.map((c) => c.id));

          const survivingOld = s.components.filter((old) => {
            if (newIds.has(old.id)) return false;

            // Check if any new component's bounding box significantly
            // overlaps with this old one — if so, the new one replaces it.
            const ob = old.bounding_box;
            const hasOverlappingNew = components.some((nc) => {
              const nb = nc.bounding_box;
              const overlapX = Math.max(0, Math.min(ob.x + ob.width, nb.x + nb.width) - Math.max(ob.x, nb.x));
              const overlapY = Math.max(0, Math.min(ob.y + ob.height, nb.y + nb.height) - Math.max(ob.y, nb.y));
              const overlapArea = overlapX * overlapY;
              const oldArea = ob.width * ob.height;
              return oldArea > 0 && overlapArea / oldArea > 0.3;
            });
            if (hasOverlappingNew) return false;

            // Keep if strokes still exist in the old component's region.
            const hasStrokes = s.strokes.some((stroke) =>
              stroke.points.some(
                (p) =>
                  p.x >= ob.x - 10 &&
                  p.x <= ob.x + ob.width + 10 &&
                  p.y >= ob.y - 10 &&
                  p.y <= ob.y + ob.height + 10
              )
            );
            return hasStrokes;
          });

          const merged = [...survivingOld, ...components];
          const allIds = new Set(merged.map((c) => c.id));
          const keptAccepted = s.acceptedIds.filter((id) => allIds.has(id));
          const mergedAccepted = [...new Set([...keptAccepted, ...accepted])];

          return { ...s, components: merged, acceptedIds: mergedAccepted };
        })
      );
    },
    []
  );

  const removeComponents = useCallback(
    (screenId: string, ids: string[]) => {
      const idSet = new Set(ids);
      setScreens((prev) =>
        prev.map((s) => {
          if (s.id !== screenId) return s;
          return {
            ...s,
            components: s.components.filter((c) => !idSet.has(c.id)),
            acceptedIds: s.acceptedIds.filter((id) => !idSet.has(id)),
          };
        })
      );
    },
    []
  );

  const restoreComponents = useCallback(
    (screenId: string, _ids: string[], comps: RecognizedComponent[]) => {
      setScreens((prev) =>
        prev.map((s) => {
          if (s.id !== screenId) return s;
          const existingIds = new Set(s.components.map((c) => c.id));
          const toRestore = comps.filter((c) => !existingIds.has(c.id));
          return {
            ...s,
            components: [...s.components, ...toRestore],
            acceptedIds: [...s.acceptedIds, ...toRestore.map((c) => c.id)],
          };
        })
      );
    },
    []
  );

  const toggleAccept = useCallback((screenId: string, compId: string) => {
    setScreens((prev) =>
      prev.map((s) => {
        if (s.id !== screenId) return s;
        const has = s.acceptedIds.includes(compId);
        return {
          ...s,
          acceptedIds: has
            ? s.acceptedIds.filter((id) => id !== compId)
            : [...s.acceptedIds, compId],
        };
      })
    );
  }, []);

  const changeComponentType = useCallback(
    (screenId: string, compId: string, newType: string) => {
      setScreens((prev) =>
        prev.map((s) => {
          if (s.id !== screenId) return s;
          return {
            ...s,
            components: s.components.map((c) =>
              c.id === compId ? { ...c, component_type: newType } : c
            ),
          };
        })
      );
    },
    []
  );

  // Creates a new screen at (x, y) and immediately connects it from fromScreenId.
  // Pre-generating the ID lets us add both the screen and the connection in the
  // same synchronous batch without extra coordination.
  const addScreenLinkedFrom = useCallback(
    (fromScreenId: string, x: number, y: number) => {
      const id = `screen-${nextScreenId++}`;
      setScreens((prev) => {
        const label = `Screen ${prev.length + 1}`;
        const newScreen: Screen = {
          id,
          x,
          y,
          width: SCREEN_WIDTH,
          height: SCREEN_HEIGHT,
          strokes: [],
          components: [],
          acceptedIds: [],
          label,
        };
        return [...prev, newScreen];
      });
      setConnections((prev) => [
        ...prev,
        { id: `conn-${Date.now()}`, fromScreenId, toScreenId: id },
      ]);
    },
    []
  );

  const replaceStrokePoints = useCallback(
    (screenId: string, strokeId: string, newPoints: Point[]) => {
      setScreens((prev) =>
        prev.map((s) => {
          if (s.id !== screenId) return s;
          return {
            ...s,
            strokes: s.strokes.map((st) =>
              st.id === strokeId ? { ...st, points: newPoints } : st
            ),
          };
        })
      );
    },
    []
  );

  const renameScreen = useCallback((id: string, label: string) => {
    setScreens((prev) =>
      prev.map((s) => (s.id === id ? { ...s, label } : s))
    );
  }, []);

  const moveScreen = useCallback((id: string, x: number, y: number) => {
    setScreens((prev) =>
      prev.map((s) => (s.id === id ? { ...s, x, y } : s))
    );
  }, []);

  const addConnection = useCallback((fromId: string, toId: string) => {
    if (fromId === toId) return;
    setConnections((prev) => {
      const exists = prev.some(
        (c) => c.fromScreenId === fromId && c.toScreenId === toId
      );
      if (exists) return prev;
      return [
        ...prev,
        { id: `conn-${Date.now()}`, fromScreenId: fromId, toScreenId: toId },
      ];
    });
  }, []);

  const removeConnection = useCallback((id: string) => {
    setConnections((prev) => prev.filter((c) => c.id !== id));
  }, []);

  const hasStrokes = activeScreen.strokes.length > 0;

  return {
    screens,
    activeScreenId,
    activeScreen,
    connections,
    hasStrokes,
    setActiveScreenId,
    addScreen,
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
    toggleAccept,
    changeComponentType,
    replaceStrokePoints,
    renameScreen,
    moveScreen,
    addConnection,
    removeConnection,
  };
}
