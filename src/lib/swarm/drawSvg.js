/**
 * drawSvg.js — stroke-by-stroke SVG and border drawing with real-time cursor pen-tip tracking.
 *
 * Implements:
 * - Draws each stroke using stroke-dasharray and stroke-dashoffset down to 0 like a vector pen tool
 * - Cursor tip tracks getPointAtLength with viewBox coordinate transformation
 * - Fades fill in and stroke to outline upon completion
 * - Scaled by globalSpeedMultiplier
 */

import { tween, getGlobalSpeedMultiplier } from "./tween";

export async function drawSvg({
  svgEl,
  rootEl,
  onCursorMove,
  duration = 850,
  runId,
  getRunId,
}) {
  if (!svgEl || !rootEl) return;

  const drawableElements = Array.from(
    svgEl.querySelectorAll("path, circle, rect, polygon, polyline, ellipse, line")
  ).filter((el) => typeof el.getTotalLength === "function");

  if (drawableElements.length === 0) return;

  const speed = getGlobalSpeedMultiplier();
  const effectiveDuration = Math.max(180, duration / speed);

  const svgRect = svgEl.getBoundingClientRect();
  const rootRect = rootEl.getBoundingClientRect();
  const vb = svgEl.viewBox?.baseVal;
  const hasVb = vb && vb.width > 0 && vb.height > 0;
  const scaleX = hasVb ? svgRect.width / vb.width : 1;
  const scaleY = hasVb ? svgRect.height / vb.height : 1;
  const vbX = hasVb ? vb.x : 0;
  const vbY = hasVb ? vb.y : 0;

  // Initialize elements with dashed offset and hide the fill while drawing.
  // Filled-only icons (like the footer social links) have no stroke of their
  // own, so the dash animation drew nothing while the icon sat there already
  // formed. They get a temporary stroke in their own colour so the pen visibly
  // traces the outline, then the fill fades back in.
  const elementsData = drawableElements.map((el) => {
    let len = 100;
    try {
      len = el.getTotalLength() || 100;
    } catch {
      len = 100;
    }
    const computed = typeof window !== "undefined" ? window.getComputedStyle(el) : null;
    const hasStroke = computed?.stroke && computed.stroke !== "none" && computed.stroke !== "transparent";

    el.style.strokeDasharray = `${len} ${len}`;
    el.style.strokeDashoffset = `${len}`;
    el.style.fillOpacity = "0";

    if (!hasStroke) {
      el.style.stroke = "currentColor";
      el.style.strokeWidth = "1.6";
      el.style.strokeLinejoin = "round";
      el.style.strokeLinecap = "round";
    }

    return { el, len, hasStroke };
  });

  const restoreAll = () => {
    elementsData.forEach((item) => {
      item.el.style.strokeDashoffset = "0";
      item.el.style.strokeDasharray = "";
      item.el.style.fillOpacity = "1";
      if (item.hasStroke) {
        item.el.style.strokeOpacity = "0.7";
      } else {
        // Drop the temporary pen outline so the icon ends exactly as authored.
        item.el.style.strokeOpacity = "";
        item.el.style.stroke = "";
        item.el.style.strokeWidth = "";
        item.el.style.strokeLinejoin = "";
        item.el.style.strokeLinecap = "";
      }
    });
  };

  try {
    const stagger = Math.round(effectiveDuration * 0.28);

    const drawOne = (item, delayMs) => {
      return new Promise((resolve) => {
        const startDraw = () => {
          if (getRunId && runId !== undefined && getRunId() !== runId) {
            resolve(false);
            return;
          }

          tween({
            from: item.len,
            to: 0,
            duration: effectiveDuration,
            runId,
            getRunId,
            onUpdate: (val) => {
              item.el.style.strokeDashoffset = `${val}`;
              try {
                const currentLength = Math.max(0, Math.min(item.len, item.len - val));
                const pt = item.el.getPointAtLength(currentLength);
                if (pt && onCursorMove) {
                  const screenX = svgRect.left + (pt.x - vbX) * scaleX;
                  const screenY = svgRect.top + (pt.y - vbY) * scaleY;
                  onCursorMove(screenX - rootRect.left, screenY - rootRect.top);
                }
              } catch {
                // Graceful fallback
              }
            },
          }).then(() => {
            if (getRunId && runId !== undefined && getRunId() !== runId) {
              resolve(false);
              return;
            }
            item.el.style.strokeDashoffset = "0";
            item.el.style.transition =
              "fill-opacity 0.45s ease, stroke-opacity 0.45s ease";
            item.el.style.fillOpacity = "1";
            item.el.style.strokeOpacity = item.hasStroke ? "0.7" : "0";
            resolve(true);
          });
        };

        if (delayMs > 0) {
          setTimeout(startDraw, delayMs);
        } else {
          startDraw();
        }
      });
    };

    // Draw all paths with stagger
    await Promise.all(
      elementsData.map((item, idx) => drawOne(item, idx * stagger))
    );
  } finally {
    // A cancelled draw (the cursor left its section, e.g. the user scrolled away)
    // or completed draw must always leave all elements fully visible.
    restoreAll();
  }
}
