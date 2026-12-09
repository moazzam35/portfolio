/**
 * resizeBuild.js — the phased "designer resizes a component" frame, live size badges,
 * guide snapping & Alt-drag layout cloning.
 *
 * Implements:
 * 1. LIVE SIZE BADGES & CROSSHAIRS (Design Tool Rectangle Drag):
 *    A crosshair appears at the origin. As the cursor drags out the box, a live
 *    size badge (e.g. "320 × 180") updates on every frame. When released, the box
 *    fills in with its real background.
 *
 * 2. RULER GUIDE SNAPPING:
 *    Thin colored ruler guide lines are dragged in to align components, snapping
 *    them into position with a quick elastic settle.
 *
 * 3. INTELLIGENT LAYOUT CLONING (Alt-Drag Duplication):
 *    Carries duplicate ghost frames across sections, morphing dimensions and stamping.
 */

import { aimCursor, waitForCursor } from "./spring";
import { tween, tween2D, sleep, easings } from "./tween";
import { waitForTemplateReady } from "./layoutTemplates";
import { CURSOR_STATES } from "./constants";

let frameSeq = 0;
let guideSeq = 0;

export const nextFrameId = (prefix) => `sel-${prefix}-${++frameSeq}`;
export const nextGuideId = () => `guide-${++guideSeq}`;

function viewportBounds() {
  if (typeof window === "undefined") return null;
  const sx = window.scrollX || 0;
  const sy = window.scrollY || 0;
  return {
    left: sx,
    top: sy,
    right: sx + window.innerWidth,
    bottom: sy + window.innerHeight,
    width: window.innerWidth,
    height: window.innerHeight,
  };
}

function resizeDuration(from, to) {
  const delta = Math.abs(to - from);
  return Math.round(Math.min(580, Math.max(220, 180 + Math.sqrt(delta) * 8.5)));
}

export function clampToViewport(x, y, padX = 18, padY = 18) {
  const v = viewportBounds();
  if (!v) return { x, y };
  return {
    x: Math.min(Math.max(x, v.left + padX), v.right - padX),
    y: Math.min(Math.max(y, v.top + padY), v.bottom - padY),
  };
}

function resolveCloneOrigin(srcBox) {
  const v = viewportBounds();
  if (!v) return srcBox;

  const padY = Math.min(90, v.height * 0.14);
  const visible =
    srcBox.y >= v.top + padY &&
    srcBox.y <= v.bottom - padY * 2 &&
    srcBox.x >= v.left - 80 &&
    srcBox.x <= v.right + 80;

  if (visible) return srcBox;

  return {
    ...srcBox,
    x: Math.min(Math.max(srcBox.x, v.left + 24), v.right - 160),
    y: Math.min(Math.max(srcBox.y, v.top + padY), v.bottom - padY * 2),
  };
}

export async function constructContainerFrame({
  cursor,
  box,
  radius = 3,
  idPrefix,
  mode = "full",
  template = null,
  addSelection,
  updateSelection,
  addGuide,
  removeGuide,
  runId,
  getRunId,
  approach = true,
}) {
  if (!cursor || !box) return { ok: false, selectionId: null };

  const isTemplate = mode === "template";
  const active = () =>
    !(getRunId && runId !== undefined && getRunId() !== runId);
  const jitter = cursor.personality?.jitter ?? 8;
  const stiffness = cursor.k || 120;
  const damping = cursor.damping || 15;

  cursor.state = CURSOR_STATES.MOVING;
  cursor.labelVisible = true;

  // ════════════════════════════════════════════════════════════════════════
  // 1. INTELLIGENT LAYOUT CLONING (Design Tool Alt-Drag Duplication)
  // ════════════════════════════════════════════════════════════════════════
  if (isTemplate && template) {
    if (!template.sourceBox && template.readyPromise) {
      await waitForTemplateReady(template, 600);
      if (!active()) return { ok: false, selectionId: null };
    }

    const srcBox = template.sourceBox
      ? resolveCloneOrigin(template.sourceBox)
      : null;

    const isDistinct =
      srcBox &&
      (Math.abs(srcBox.x - box.x) > 12 || Math.abs(srcBox.y - box.y) > 12);

    const cloneDistance = srcBox
      ? Math.hypot(box.x - srcBox.x, box.y - srcBox.y)
      : 0;
    const cloneDuration = Math.round(
      Math.min(500, Math.max(220, 160 + cloneDistance * 0.25))
    );
    const cloneArc = Math.min(42, 16 + cloneDistance * 0.05);

    if (isDistinct) {
      // Step A: Fly to source template to pick up layout
      aimCursor(
        cursor,
        srcBox.x + Math.min(srcBox.width * 0.5, 120),
        srcBox.y + Math.min(srcBox.height * 0.5, 60),
        {
          stiffness: stiffness * 1.15,
          damping: damping * 1.05,
          standoff: 0,
        }
      );
      await waitForCursor(cursor, {
        maxMs: 360,
        threshold: 28,
        runId,
        getRunId,
      });
      if (!active()) return { ok: false, selectionId: null };

      // Step B: Pick up duplicate frame
      const selectionId = nextFrameId(idPrefix);
      cursor.state = CURSOR_STATES.SELECTING;

      addSelection({
        id: selectionId,
        startX: srcBox.x,
        startY: srcBox.y,
        width: srcBox.width,
        height: srcBox.height,
        radius: template.sourceRadius || radius,
        template: true,
        isCloning: true,
        isDragging: true,
        settled: false,
        fading: false,
      });

      await sleep(35, runId, getRunId);
      if (!active()) return { ok: false, selectionId };

      // Step C: Drag duplicate frame across canvas to target
      await tween2D({
        from: { x: srcBox.x, y: srcBox.y },
        to: { x: box.x, y: box.y },
        duration: cloneDuration,
        easing: easings.easeOutCubic,
        runId,
        getRunId,
        onUpdate: (curX, curY, progress) => {
          const curW = srcBox.width + (box.width - srcBox.width) * progress;
          const curH = srcBox.height + (box.height - srcBox.height) * progress;
          const arcY = curY - Math.sin(progress * Math.PI) * cloneArc;
          updateSelection(selectionId, curW, curH, curX, arcY);

          aimCursor(cursor, curX + curW, arcY + curH, {
            stiffness: 450,
            damping: 28,
            standoff: 0,
          });
        },
      });

      if (!active()) return { ok: false, selectionId };

      // Step D: Stamp snap & settle into target position
      updateSelection(selectionId, box.width, box.height, box.x, box.y);
      await tween({
        from: 0,
        to: 1,
        duration: 85,
        easing: easings.easeOutQuad,
        runId,
        getRunId,
        onUpdate: (_v, p) => {
          const overshoot = Math.sin(p * Math.PI) * 1.2;
          updateSelection(
            selectionId,
            box.width + overshoot,
            box.height + overshoot
          );
        },
      });

      updateSelection(selectionId, box.width, box.height, box.x, box.y);
      return { ok: true, selectionId };
    }
  }

  // ════════════════════════════════════════════════════════════════════════
  // 2. STANDARD 4-PHASE PROGRESSIVE RESIZE (Unique & Master Components)
  // Crosshair at origin + Live size badge while dragging + Ruler guide snap
  // ════════════════════════════════════════════════════════════════════════

  // Phase 1: Approach origin
  if (approach) {
    const approachPoint = clampToViewport(
      box.x + box.width + 12 + jitter,
      box.y - 9
    );
    aimCursor(cursor, approachPoint.x, approachPoint.y, {
      stiffness: stiffness * 0.85,
      damping,
      standoff: 0,
    });
    await waitForCursor(cursor, {
      maxMs: isTemplate ? 220 : 440,
      threshold: isTemplate ? 36 : 24,
      runId,
      getRunId,
    });
    if (!active()) return { ok: false, selectionId: null };
  }

  const startPoint = clampToViewport(box.x - 1, box.y - 1, 24, 24);
  aimCursor(cursor, startPoint.x, startPoint.y, {
    stiffness: stiffness * 1.15,
    damping: damping * 1.05,
    standoff: 0,
  });
  await waitForCursor(cursor, {
    maxMs: isTemplate ? 160 : 350,
    threshold: isTemplate ? 16 : 8,
    runId,
    getRunId,
  });
  if (!active()) return { ok: false, selectionId: null };

  cursor.state = CURSOR_STATES.SELECTING;
  const selectionId = nextFrameId(idPrefix);
  const startSize = Math.max(4, Math.min(8, box.width, box.height));

  // Spawn ruler guide line from screen edge to align element (Rule 6)
  let activeGuideId = null;
  if (typeof addGuide === "function" && Math.random() < 0.6) {
    activeGuideId = nextGuideId();
    addGuide({
      id: activeGuideId,
      orientation: "h",
      pos: box.y,
      color: cursor.color || "#06B6D4",
      label: `Y: ${Math.round(box.y)}px`,
    });
  }

  addSelection({
    id: selectionId,
    startX: startPoint.x,
    startY: startPoint.y,
    width: startSize,
    height: startSize,
    radius,
    template: isTemplate,
    isDragging: true, // triggers live size badge (e.g. "320 × 180")
    settled: false,
    fading: false,
  });

  await sleep(20, runId, getRunId);
  if (!active()) return { ok: false, selectionId };
  updateSelection(selectionId, startSize, startSize);

  // Phase 2: Width Expansion — cursor drags right edge to target width
  await tween({
    from: startSize,
    to: box.width,
    duration: resizeDuration(startSize, box.width) * (isTemplate ? 0.7 : 1),
    easing: easings.easeInOutCubic,
    runId,
    getRunId,
    onUpdate: (width) => {
      updateSelection(selectionId, width, startSize);
      const grip = clampToViewport(
        startPoint.x + width,
        startPoint.y + startSize * 0.5
      );
      aimCursor(cursor, grip.x, grip.y, {
        stiffness: 380,
        damping: 28,
        standoff: 0,
      });
    },
  });
  if (!active()) return { ok: false, selectionId };

  // Phase 3: Height Expansion — cursor drags bottom edge to target height
  await tween({
    from: startSize,
    to: box.height,
    duration: resizeDuration(startSize, box.height) * (isTemplate ? 0.7 : 1),
    easing: easings.easeInOutCubic,
    runId,
    getRunId,
    onUpdate: (height, progress) => {
      const x = startPoint.x + (box.x - startPoint.x) * progress;
      const y = startPoint.y + (box.y - startPoint.y) * progress;
      updateSelection(selectionId, box.width, height, x, y);
      const grip = clampToViewport(x + box.width - 1, y + height);
      aimCursor(cursor, grip.x, grip.y, {
        stiffness: 380,
        damping: 28,
        standoff: 0,
      });
    },
  });
  if (!active()) return { ok: false, selectionId };

  // Phase 4: Corner Adjustment & Snap Settle (fills in with real background)
  await tween({
    from: 0,
    to: 1,
    duration: isTemplate ? 75 : 120,
    easing: easings.easeOutQuad,
    runId,
    getRunId,
    onUpdate: (_value, progress) => {
      const overshoot = Math.sin(progress * Math.PI) * 1.5;
      updateSelection(
        selectionId,
        box.width + overshoot,
        box.height + overshoot
      );
      const corner = clampToViewport(
        box.x + box.width + overshoot - 1.5,
        box.y + box.height + overshoot - 1.5
      );
      aimCursor(cursor, corner.x, corner.y, {
        stiffness: 400,
        damping: 30,
        standoff: 0,
      });
    },
  });

  // Fade out guide line once element is snapped into place
  if (activeGuideId && typeof removeGuide === "function") {
    removeGuide(activeGuideId);
  }

  if (!active()) return { ok: false, selectionId };

  updateSelection(selectionId, box.width, box.height);
  return { ok: true, selectionId };
}

/**
 * A growing "writing area" frame for live text writing.
 */
export async function createWritingFrame({
  box,
  idPrefix,
  addSelection,
  updateSelection,
  runId,
  getRunId,
}) {
  const selectionId = nextFrameId(idPrefix);
  const initialWidth = 14;
  const initialHeight = Math.max(16, Math.min(box.height, 32));

  addSelection({
    id: selectionId,
    startX: box.x,
    startY: box.y,
    width: initialWidth,
    height: initialHeight,
    radius: 3,
    template: false,
    isWriting: true,
    isDragging: false,
    settled: false,
    fading: false,
  });

  await sleep(10, runId, getRunId);
  updateSelection(selectionId, initialWidth, initialHeight, box.x, box.y);

  return selectionId;
}
