/**
 * typeText.js — live, character-by-character physical cursor text writing with blinking caret.
 *
 * Implements:
 * 1. Caret measured from collapsed Range's own getBoundingClientRect(), anchored at exact glyph boundary.
 * 2. Typing rhythm includes deterministic per-character micro-jitter (±20%) and natural punctuation pauses.
 * 3. The cursor tip is locked to the caret position on every line, with organic handwriting micro-jitter.
 * 4. `onAreaChange` reports the union of written line boxes, smoothly expanding the writing container.
 * 5. Respects globalSpeedMultiplier (1x / 2x / 3x).
 */

import { getGlobalSpeedMultiplier } from "./tween";

const PUNCTUATION_PAUSE = {
  ".": 5,
  "!": 5,
  "?": 5,
  ":": 3,
  ";": 3,
  ",": 2.5,
  "—": 2,
  "–": 2,
};

/** Last text node that actually carries characters. */
const lastTextNode = (el) => {
  try {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    let last = null;
    while (node) {
      if (node.nodeValue && node.nodeValue.length) last = node;
      node = walker.nextNode();
    }
    return last;
  } catch {
    return null;
  }
};

/** Rendered line boxes of the written text. */
const readLineRects = (targetEl) => {
  try {
    const range = document.createRange();
    range.selectNodeContents(targetEl);
    const rects = Array.from(range.getClientRects()).filter(
      (r) => r.width > 0.5 && r.height > 0.5
    );
    range.detach?.();
    return rects;
  } catch {
    return [];
  }
};

/**
 * Caret rect at the end of the written text.
 * Anchors the Range inside the last text node at `length` to get the real caret box.
 * If empty, measures target element's origin so cursor aligns before writing begins.
 */
const readCaretRect = (targetEl) => {
  try {
    const node = lastTextNode(targetEl);
    if (node && node.nodeValue && node.nodeValue.length > 0) {
      const range = document.createRange();
      range.setStart(node, node.nodeValue.length);
      range.setEnd(node, node.nodeValue.length);
      const rect = range.getBoundingClientRect();
      range.detach?.();
      if (rect && rect.height > 0.5) return rect;
    }

    const lines = readLineRects(targetEl);
    if (lines.length) {
      const last = lines[lines.length - 1];
      return {
        left: last.right,
        right: last.right,
        top: last.top,
        bottom: last.bottom,
        width: 0,
        height: last.height,
      };
    }

    // Fallback when empty: measure target element top-left
    const elRect = targetEl.getBoundingClientRect();
    if (elRect && elRect.width > 0) {
      const h = Math.max(14, Math.min(elRect.height || 22, 32));
      return {
        left: elRect.left,
        right: elRect.left,
        top: elRect.top,
        bottom: elRect.top + h,
        width: 0,
        height: h,
      };
    }

    return null;
  } catch {
    return null;
  }
};

const readWrittenBounds = (targetEl) => {
  try {
    const rects = readLineRects(targetEl);
    if (!rects.length) return null;

    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    for (const r of rects) {
      left = Math.min(left, r.left);
      top = Math.min(top, r.top);
      right = Math.max(right, r.right);
      bottom = Math.max(bottom, r.bottom);
    }
    if (!Number.isFinite(left)) return null;
    return { left, top, right, bottom };
  } catch {
    return null;
  }
};

/** Cumulative reveal schedule: natural rhythm, real pauses after punctuation. */
const buildSchedule = (text, delay) => {
  const schedule = new Array(text.length);
  let time = 0;

  for (let i = 0; i < text.length; i++) {
    // Deterministic ±20% jitter so the agent types with organic human variation
    const jitter = 0.8 + (((i * 43) % 100) / 100) * 0.4;
    time += delay * jitter;

    const pause = PUNCTUATION_PAUSE[text[i]];
    if (pause && text[i + 1] !== " ") time += delay * pause;

    schedule[i] = time;
  }

  return schedule;
};

export async function typeText({
  targetEl,
  caretEl,
  fullText,
  isHeading = false,
  rootEl,
  onCursorMove,
  onAreaChange,
  runId,
  getRunId,
  charDelay,
}) {
  if (!targetEl || !rootEl) return;

  const text = fullText || "";
  const totalChars = text.length;
  targetEl.textContent = "";
  if (!totalChars) return;

  const speed = getGlobalSpeedMultiplier();
  const baseDelay = charDelay || (isHeading ? 28 : 18);
  const delay = Math.max(5, baseDelay / speed);
  const schedule = buildSchedule(text, delay);

  // Initial alignment: set caret and cursor at character 0 origin
  const rootRect = rootEl.getBoundingClientRect();
  const initCaret = readCaretRect(targetEl);
  if (initCaret && caretEl) {
    const parentRect = targetEl.getBoundingClientRect();
    const barHeight = Math.max(12, Math.min(initCaret.height * 0.85, 30));
    caretEl.style.left = `${initCaret.left - parentRect.left}px`;
    caretEl.style.top = `${
      initCaret.top - parentRect.top + (initCaret.height - barHeight) / 2
    }px`;
    caretEl.style.height = `${barHeight}px`;
    caretEl.style.display = "block";
  }
  if (initCaret && onCursorMove) {
    onCursorMove(
      initCaret.left - rootRect.left + 1,
      initCaret.top - rootRect.top + initCaret.height * 0.45
    );
  }

  const completed = await new Promise((resolve) => {
    const startedAt = performance.now();
    let shown = 0;

    const step = (now) => {
      if (getRunId && runId !== undefined && getRunId() !== runId) {
        resolve(false);
        return;
      }

      const elapsed = now - startedAt;
      let count = shown;
      while (count < totalChars && schedule[count] <= elapsed) count++;
      if (count === 0) count = Math.min(1, totalChars);

      if (count !== shown) {
        shown = count;
        targetEl.textContent = text.slice(0, count);

        const caret = readCaretRect(targetEl);
        const currentRootRect = rootEl.getBoundingClientRect();

        if (caretEl && caret) {
          const parentRect = targetEl.getBoundingClientRect();
          const barHeight = Math.max(12, Math.min(caret.height * 0.85, 30));
          caretEl.style.left = `${caret.left - parentRect.left}px`;
          caretEl.style.top = `${
            caret.top - parentRect.top + (caret.height - barHeight) / 2
          }px`;
          caretEl.style.height = `${barHeight}px`;
          caretEl.style.display = "block";
        }

        if (caret && onCursorMove) {
          onCursorMove(
            caret.left - currentRootRect.left + 1,
            caret.top - currentRootRect.top + caret.height * 0.45
          );
        }

        if (onAreaChange) {
          const bounds = readWrittenBounds(targetEl);
          if (bounds) {
            onAreaChange({
              x: bounds.left - currentRootRect.left,
              y: bounds.top - currentRootRect.top,
              width: bounds.right - bounds.left,
              height: bounds.bottom - bounds.top,
            });
          }
        }
      }

      if (shown < totalChars) {
        requestAnimationFrame(step);
      } else {
        if (caretEl) {
          setTimeout(() => {
            if (caretEl) caretEl.style.display = "none";
          }, 320 / speed);
        }
        resolve(true);
      }
    };

    requestAnimationFrame(step);
  });

  // A build cancelled by scrolling away must not leave a half-written label
  // behind: the text is the created content, the typing is only its animation.
  if (completed === false) {
    targetEl.textContent = text;
    if (caretEl) caretEl.style.display = "none";
  }
}
