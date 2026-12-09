/**
 * SwarmBlock.jsx — Content block that a design-team cursor selects and constructs.
 *
 * Construction pipeline
 * ---------------------
 * 1. RESOLVE + MEASURE — Measures visual target with padding and radius.
 * 2. LIVE TEXT WRITING — Caret-tracked character typing with blinking caret and micro-jitter.
 * 3. CONTAINER RESIZING — Phased 4-step drag from crosshairs with live size badge ("320 × 180")
 *    and ruler guide line snapping.
 * 4. INTELLIGENT CLONING — Alt-drag component duplication for reusable cards/nav links.
 * 5. BORDERS & MEDIA — SVG pen tool stroke drawing and image scan reveals.
 */

import { useRef, useEffect, useLayoutEffect, useCallback } from "react";
import { useSwarmOptional } from "./useSwarm";
import { tween, sleep, easings, getGlobalSpeedMultiplier } from "../../lib/swarm/tween";
import { scanReveal } from "../../lib/swarm/scanReveal";
import { drawSvg } from "../../lib/swarm/drawSvg";
import { typeText } from "../../lib/swarm/typeText";
import { aimCursor, clearCursorTarget, waitForCursor } from "../../lib/swarm/spring";
import {
  resolveVisualTarget,
  measureVisualTarget,
  selectionRadius,
  toSelectionBox,
} from "../../lib/swarm/measure";
import {
  layoutFingerprint,
  claimLayout,
  markTemplateReady,
} from "../../lib/swarm/layoutTemplates";
import {
  constructContainerFrame,
  createWritingFrame,
} from "../../lib/swarm/resizeBuild";
import { CURSOR_STATES, SWARM_TIMINGS } from "../../lib/swarm/constants";
import "./agent-swarm.css";

/**
 * findOwnedField — the input/textarea this block actually owns. A block that
 * merely contains other blocks (like a whole form) must not type into the first
 * field it happens to wrap.
 */
function findOwnedField(el, target) {
  if (!el) return null;
  if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") return el;
  const owned = Array.from(el.querySelectorAll("input, textarea")).find(
    (field) => field.closest("[data-swarm-block]") === el
  );
  if (owned) return owned;
  if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) {
    return target;
  }
  return null;
}

/**
 * typeIntoField — live character-by-character writing inside a real text field,
 * then hands the field back empty so its placeholder returns. Writing through
 * the native value setter keeps React's controlled state untouched.
 */
async function typeIntoField({
  fieldEl,
  text,
  box,
  cursor,
  runId,
  getRunId,
  runActive,
}) {
  const value = text || "";
  const proto =
    fieldEl.tagName === "TEXTAREA"
      ? window.HTMLTextAreaElement?.prototype
      : window.HTMLInputElement?.prototype;
  const setValue = proto && Object.getOwnPropertyDescriptor(proto, "value")?.set;
  if (!value || typeof setValue !== "function") return;

  const speed = getGlobalSpeedMultiplier ? getGlobalSpeedMultiplier() : 1;
  const delay = Math.max(4, (SWARM_TIMINGS.typingSpeedBody || 22) / speed);

  for (let i = 1; i <= value.length; i++) {
    if (!runActive()) break;
    setValue.call(fieldEl, value.slice(0, i));
    const progress = i / value.length;
    aimCursor(
      cursor,
      box.x + 10 + Math.max(0, box.width - 28) * progress,
      box.y + box.height / 2,
      { stiffness: 620, damping: 44, standoff: 0 }
    );
    await sleep(delay, runId, getRunId);
  }

  if (runActive()) setValue.call(fieldEl, "");
  clearCursorTarget(cursor);
}

export default function SwarmBlock({
  id,
  section,
  order = 0,
  wave = 0,
  kind = "box", // 'text' | 'image' | 'svg' | 'box'
  className = "",
  style = {},
  isShortMarquee = false,
  isHeading = false,
  fullText = "",
  initialVisible = false,
  targetSelector = "",
  resolveTarget = null,
  build: customBuild,
  children,
}) {
  const blockRef = useRef(null);
  const isInitiallyVisible = initialVisible;

  // SwarmBlock is also used on pages without a SwarmProvider (e.g. /reviews),
  // where it degrades to a plain wrapper with no build animation.
  const swarm = useSwarmOptional();
  const {
    registerBlock,
    unregisterBlock,
    isBlockRevealed,
    markBlockRevealed,
    addSelection,
    updateSelection,
    fadeSelection,
    settleSelection,
    addGuide,
    removeGuide,
    reducedMotion = false,
    isSectionCompleted,
  } = swarm || {};

  const isSectionDone = isSectionCompleted ? isSectionCompleted(section) : false;
  const revealed = !swarm || isBlockRevealed(id) || isSectionDone;

  // ── construction task ─────────────────────────────────────────────────────
  const build = useCallback(
    async (cursor, rootEl, getRunId, runId, onTextBlockDone) => {
      const el = blockRef.current;
      if (!el || !rootEl) return;

      const runActive = () =>
        !(getRunId && runId !== undefined && getRunId() !== runId);

      const reveal = () => {
        if (!el) return;
        el.style.opacity = "1";
        el.classList.add("swarm-block--revealed");
        const caret = el.querySelector(".swarm-caret");
        if (caret) caret.style.display = "none";
        el.querySelectorAll("path, circle, rect, polygon, polyline, ellipse, line").forEach((shape) => {
          shape.style.strokeDasharray = "";
          shape.style.strokeDashoffset = "";
          shape.style.fillOpacity = "";
          shape.style.strokeOpacity = "";
        });
        markBlockRevealed(id);
      };

      if (typeof customBuild === "function") {
        try {
          await customBuild(cursor, rootEl, getRunId, runId, onTextBlockDone);
        } finally {
          reveal();
        }
        return;
      }

      let frameId = null;

      try {
        if (cursor.startDelay > 0) {
          await sleep(cursor.startDelay, runId, getRunId);
          cursor.startDelay = 0;
          if (!runActive()) return;
        }

        // 1. Resolve + measure the real visible element.
        const explicit = targetSelector
          ? el.querySelector(targetSelector)
          : null;
        let target = (typeof resolveTarget === "function" ? await resolveTarget(el) : null) ||
          explicit || resolveVisualTarget(el);
        let rect = target ? measureVisualTarget(target, kind) : null;

        // Requirement 5: If a block is on screen but can't be measured yet, retry for up to 2 animation frames
        if ((!rect || rect.width < 1 || rect.height < 1) && el && el.isConnected) {
          const elRect = el.getBoundingClientRect();
          const onScreen =
            elRect.bottom > 0 &&
            elRect.top < window.innerHeight &&
            elRect.right > 0 &&
            elRect.left < window.innerWidth;

          if (onScreen) {
            await new Promise((r) => requestAnimationFrame(r));
            if (!runActive()) return;
            const res1 = typeof resolveTarget === "function" ? await resolveTarget(el) : null;
            target = res1 || explicit || resolveVisualTarget(el);
            rect = target ? measureVisualTarget(target, kind) : null;

            if (!rect || rect.width < 1 || rect.height < 1) {
              await new Promise((r) => requestAnimationFrame(r));
              if (!runActive()) return;
              const res2 = typeof resolveTarget === "function" ? await resolveTarget(el) : null;
              target = res2 || explicit || resolveVisualTarget(el);
              rect = target ? measureVisualTarget(target, kind) : null;
            }
          }
        }

        if (!target || !rect || rect.width < 1 || rect.height < 1) {
          reveal();
          return;
        }

        const box = toSelectionBox(rect, rootEl, SWARM_TIMINGS.selectionPadding);
        const radius = selectionRadius(target);

        // ════════════════════════════════════════════════════════════════════
        // CASE A: LIVE TEXT WRITING (Character-by-character with caret)
        // ════════════════════════════════════════════════════════════════════
        if (kind === "text") {
          el.style.opacity = "1";
          cursor.state = CURSOR_STATES.CREATING;

          const textLayer = el.querySelector(".swarm-text-visible");
          const caretEl = el.querySelector(".swarm-caret");
          const str =
            fullText ||
            el.querySelector(".sr-only")?.textContent ||
            el.querySelector(".swarm-text-ghost")?.textContent ||
            el.textContent ||
            "";

          if (str && runActive()) {
            aimCursor(cursor, box.x, box.y + Math.min(box.height * 0.45, 18), {
              stiffness: (cursor.k || 120) * 1.15,
              damping: cursor.damping || 15,
              standoff: 0,
            });
            await waitForCursor(cursor, {
              maxMs: 400,
              threshold: 16,
              runId,
              getRunId,
            });
            if (!runActive()) return;

            const writingId = await createWritingFrame({
              box,
              idPrefix: `write-${id}`,
              addSelection,
              updateSelection,
              runId,
              getRunId,
            });
            frameId = writingId;
            if (!runActive()) {
              if (writingId) fadeSelection(writingId);
              return;
            }

            if (caretEl) caretEl.style.display = "block";

            const followWriting = (x, y) =>
              aimCursor(cursor, x, y, {
                stiffness: 950,
                damping: 55,
                standoff: 0,
                isWriting: true,
              });

            const resolvedTargetEl =
              textLayer ||
              el.querySelector("span:not([aria-hidden='true']), p, h1, h2, h3, h4, h5, h6") ||
              el;

            await typeText({
              targetEl: resolvedTargetEl,
              caretEl,
              fullText: str,
              isHeading,
              rootEl,
              onCursorMove: followWriting,
              onAreaChange: (area) => {
                updateSelection(
                  writingId,
                  area.width + 8,
                  area.height + 4,
                  area.x - 4,
                  area.y - 2
                );
              },
              runId,
              getRunId,
              charDelay: isHeading ? 28 : 18,
            });

            clearCursorTarget(cursor);
            cursor.isWriting = false;

            if (caretEl) caretEl.style.display = "none";
            fadeSelection(writingId);
            frameId = null;
          }

          if (runActive() && onTextBlockDone) onTextBlockDone(id);
        } else {
          // ════════════════════════════════════════════════════════════════════
          // CASE B: CONTAINER RESIZING, DRAGGING & INTELLIGENT CLONING
          // ════════════════════════════════════════════════════════════════════
          const fingerprint = layoutFingerprint(target, kind);
          const claim = fingerprint
            ? claimLayout(fingerprint, id, box, radius)
            : { isSource: true, template: null, templateId: null };
          const isTemplate = !claim.isSource;

          const frame = await constructContainerFrame({
            cursor,
            box,
            radius,
            idPrefix: id,
            mode: isTemplate ? "template" : "full",
            template: claim.template,
            addSelection,
            updateSelection,
            addGuide,
            removeGuide,
            runId,
            getRunId,
          });
          // Capture the frame before the run check: if scrolling cancels the
          // run, `finally` must still fade this selection or it stays stuck on
          // screen as a leftover box over the component.
          frameId = frame?.ok ? frame.selectionId : null;
          if (!runActive()) return;

          if (claim.isSource && fingerprint) {
            markTemplateReady(fingerprint, box, radius);
          }

          el.style.opacity = "1";
          cursor.state = CURSOR_STATES.CREATING;
          if (frameId) settleSelection(frameId);

          const follow = (x, y) =>
            aimCursor(cursor, x, y, {
              stiffness: 340,
              damping: 27,
              standoff: 0,
            });

          // Text fields: the agent types the field's own placeholder, then
          // leaves the field empty and ready for the visitor.
          const fieldEl = findOwnedField(el, target);

          if (fieldEl) {
            await typeIntoField({
              fieldEl,
              text: fullText || fieldEl.getAttribute("placeholder") || "",
              box,
              cursor,
              runId,
              getRunId,
              runActive,
            });
          } else if (kind === "image") {
            const imgEl =
              target?.tagName === "IMG"
                ? target
                : target?.querySelector?.("img") ||
                  (el.tagName === "IMG" ? el : el.querySelector("img"));
            if (imgEl) {
              await scanReveal({
                imgEl,
                rootEl,
                onCursorMove: follow,
                duration: isShortMarquee ? 320 : 780,
                runId,
                getRunId,
              });
            }
          } else if (kind === "svg") {
            const svgEl = el.tagName === "svg" ? el : el.querySelector("svg");
            if (svgEl) {
              await drawSvg({
                svgEl,
                rootEl,
                onCursorMove: follow,
                duration: 780,
                runId,
                getRunId,
              });
            }
          } else {
            // Container / Card / Box: construct any owned images/SVGs
            const ownedImage = Array.from(el.querySelectorAll("img")).find(
              (img) => img.closest("[data-swarm-block]") === el
            );
            const ownedSvg = Array.from(el.querySelectorAll("svg")).find(
              (svg) => svg.closest("[data-swarm-block]") === el
            );

            if (ownedImage) {
              await scanReveal({
                imgEl: ownedImage,
                rootEl,
                onCursorMove: follow,
                duration: 620,
                runId,
                getRunId,
              });
            } else if (ownedSvg) {
              await drawSvg({
                svgEl: ownedSvg,
                rootEl,
                onCursorMove: follow,
                duration: 620,
                runId,
                getRunId,
              });
            } else {
              await tween({
                from: 0,
                to: 1,
                duration: 110,
                easing: easings.easeOutQuad,
                runId,
                getRunId,
              });
            }
          }
        }
      } finally {
        if (frameId) fadeSelection(frameId);
        reveal();
      }
    },
    [
      id,
      kind,
      isHeading,
      fullText,
      isShortMarquee,
      targetSelector,
      resolveTarget,
      customBuild,
      addSelection,
      updateSelection,
      fadeSelection,
      settleSelection,
      addGuide,
      removeGuide,
      markBlockRevealed,
    ]
  );

  const buildRef = useRef(build);
  useEffect(() => {
    buildRef.current = build;
  }, [build]);

  const reset = useCallback(() => {
    const el = blockRef.current;
    if (!el) return;
    el.style.opacity = isInitiallyVisible || reducedMotion ? "1" : "0";
    el.classList.remove("swarm-block--revealed");

    const textLayer = el.querySelector(".swarm-text-visible");
    if (textLayer) textLayer.textContent = "";
    const caret = el.querySelector(".swarm-caret");
    if (caret) caret.style.display = "none";

    el.querySelectorAll("img").forEach((img) => {
      img.style.clipPath = "";
      img.style.filter = "";
    });

    el.querySelectorAll("path, circle, rect, polygon, polyline, ellipse, line").forEach((shape) => {
      shape.style.strokeDasharray = "";
      shape.style.strokeDashoffset = "";
      shape.style.fillOpacity = "";
      shape.style.strokeOpacity = "";
    });
  }, [isInitiallyVisible, reducedMotion]);

  const resetRef = useRef(reset);
  useEffect(() => {
    resetRef.current = reset;
  }, [reset]);

  // Mark the text wrappers this block owns with its own reveal state. The CSS
  // used to key off `.swarm-block--revealed` descendants, which also matched
  // text nested in *other* blocks — so a container block (the footer banner)
  // revealing first hid the typing layer and caret of the text blocks inside it
  // and showed their text already written.
  useLayoutEffect(() => {
    const el = blockRef.current;
    if (!el) return;
    el.querySelectorAll(".swarm-text-wrapper").forEach((wrapper) => {
      if (wrapper.closest("[data-swarm-block]") === el) {
        wrapper.classList.toggle("swarm-text-revealed", revealed);
      }
    });
  }, [revealed]);

  useEffect(() => {
    if (!registerBlock || !unregisterBlock) return;
    registerBlock({
      id,
      section,
      order,
      wave,
      kind,
      isShortMarquee,
      initialVisible: isInitiallyVisible,
      getEl: () => blockRef.current,
      build: (...args) => buildRef.current(...args),
      reset: () => resetRef.current(),
    });
    return () => unregisterBlock(id);
  }, [
    id,
    section,
    order,
    wave,
    kind,
    isShortMarquee,
    isInitiallyVisible,
    registerBlock,
    unregisterBlock,
  ]);

  return (
    <div
      ref={blockRef}
      id={`swarm-block-${id}`}
      data-swarm-block={id}
      data-kind={kind}
      data-wave={wave}
      data-order={order}
      className={`swarm-block ${
        revealed ? "swarm-block--revealed" : ""
      } ${className}`}
      style={{
        opacity: isInitiallyVisible || revealed || reducedMotion ? 1 : 0,
        transition: reducedMotion
          ? "none"
          : "opacity 320ms cubic-bezier(0.16, 1, 0.3, 1)",
        ...style,
      }}
    >
      {children}
    </div>
  );
}
