/**
 * scanReveal.js — raster image live scanline reveal helper
 *
 * Implements Rule 3 (Raster Images):
 * - Reveals images via top-to-bottom clip-path inset
 * - Progressively sharpens and restores saturation from blurred & desaturated
 * - Moves cursor along the scanning frontier in a dynamic horizontal zig-zag
 * - Leaves original styling and layout untouched when completed
 */

import { tween, easings } from "./tween";

export async function scanReveal({
  imgEl,
  rootEl,
  onCursorMove,
  duration = 900,
  runId,
  getRunId,
}) {
  if (!imgEl || !rootEl) return;

  const imgRect = imgEl.getBoundingClientRect();
  const rootRect = rootEl.getBoundingClientRect();

  const startX = imgRect.left - rootRect.left;
  const startY = imgRect.top - rootRect.top;
  const width = Math.max(imgRect.width, 24);
  const height = Math.max(imgRect.height, 24);

  // Set initial hidden and desaturated state
  imgEl.style.clipPath = "inset(0 0 100% 0)";
  imgEl.style.filter = "blur(12px) grayscale(100%)";
  imgEl.style.opacity = "1";

  await tween({
    from: 0,
    to: 1,
    duration,
    easing: easings.linear,
    runId,
    getRunId,
    onUpdate: (_val, progress) => {
      // Reveal percentage from top to bottom
      const bottomInset = (1 - progress) * 100;
      imgEl.style.clipPath = `inset(0 0 ${bottomInset.toFixed(2)}% 0)`;

      // Unblur and restore colors
      const blurPx = (1 - progress) * 12;
      const grayPct = (1 - progress) * 100;
      imgEl.style.filter = `blur(${blurPx.toFixed(1)}px) grayscale(${grayPct.toFixed(0)}%)`;

      // Cursor follows the scan line in a horizontal zig-zag across width
      if (onCursorMove) {
        const curY = startY + progress * height;
        // 5-6 full sweeps across the width
        const zigFactor = (Math.sin(progress * Math.PI * 10) + 1) / 2;
        const curX = startX + zigFactor * width;
        onCursorMove(curX, curY);
      }
    },
  });

  // Final cleanup: remove inline overrides so CSS classes dictate display.
  // This also runs when the tween was cancelled (cursor left the section): an
  // interrupted scan must leave the image fully revealed, never clipped away.
  imgEl.style.clipPath = "";
  imgEl.style.filter = "";
}

