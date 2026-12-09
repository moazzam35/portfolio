/**
 * measure.js — the single source of truth for *what* a cursor selects.
 *
 * Root cause this fixes
 * ---------------------
 * Every block in the page is wrapped in a `SwarmBlock` <div>. Wrappers are
 * block-level elements, so measuring the wrapper gave the cursor the width of the
 * parent column (or the whole section) instead of the visible component. That is
 * why selections stretched edge-to-edge.
 *
 * Strategy:
 *  1. `[data-swarm-target]` — explicit opt-in on the real visual element.
 *  2. First child element that actually renders a box (skips sr-only helpers and
 *     absolute text overlays).
 *  3. The wrapper itself.
 *
 * Measurements always come from `getBoundingClientRect()` of the resolved target,
 * and text blocks additionally tighten to the union of the text's client rects so
 * a heading gets a heading-sized box, not a line-sized box.
 */

/**
 * Union of all rendered line boxes for an element's visible text content.
 *
 * Screen-reader-only text (`SwarmText` keeps a full, nowrap, absolutely positioned
 * copy for SEO) is deliberately excluded: it is a single unbroken line several
 * thousand pixels wide, and including it was why long paragraphs got a selection
 * box wider than the page.
 */
export function textBounds(el) {
  if (!el) return null;
  try {
    const ranges = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();

    while (node) {
      const text = node.textContent || "";
      const parent = node.parentElement;
      const isHidden =
        !text.trim() ||
        (parent &&
          parent.closest(
            ".sr-only, [data-swarm-ignore], script, style, noscript"
          ));

      if (!isHidden) {
        const range = document.createRange();
        range.selectNodeContents(node);
        ranges.push(range);
      }
      node = walker.nextNode();
    }

    if (!ranges.length) return null;

    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;

    for (const range of ranges) {
      for (const r of Array.from(range.getClientRects())) {
        if (r.width <= 0.5 || r.height <= 0.5) continue;
        left = Math.min(left, r.left);
        top = Math.min(top, r.top);
        right = Math.max(right, r.right);
        bottom = Math.max(bottom, r.bottom);
      }
      range.detach?.();
    }

    if (!Number.isFinite(left)) return null;
    return { left, top, width: right - left, height: bottom - top };
  } catch {
    return null;
  }
}

/**
 * Resolve the meaningful visual element inside a swarm block wrapper.
 * Structural/layout-only wrappers are skipped.
 */
export function resolveVisualTarget(wrapper) {
  if (!wrapper) return null;
  if (wrapper.matches?.("[data-swarm-target]")) return wrapper;

  const explicit = wrapper.querySelector?.("[data-swarm-target]");
  if (explicit) return explicit;

  const children = wrapper.children ? Array.from(wrapper.children) : [];
  for (const child of children) {
    if (child.classList?.contains("sr-only")) continue;
    if (child.getAttribute?.("aria-hidden") === "true") continue;
    const rect = child.getBoundingClientRect();
    if (rect.width > 1 && rect.height > 1) return child;
  }

  return wrapper;
}

/**
 * Resolve the LEVEL 1 container of a section: the element one parent agent
 * selects before any child cursor may start.
 *
 * Prefers an explicit `[data-swarm-shell]` opt-in, then the largest direct child
 * that actually spans the section (so a decorative sliver or an absolutely
 * positioned helper is never mistaken for the container), and finally the
 * section element itself.
 */
export function resolveSectionShell(sectionEl) {
  if (!sectionEl) return null;

  const explicit = sectionEl.querySelector?.("[data-swarm-shell]");
  if (explicit) return explicit;

  const sectionRect = sectionEl.getBoundingClientRect();
  let best = null;

  for (const child of Array.from(sectionEl.children || [])) {
    if (child.getAttribute?.("aria-hidden") === "true") continue;
    if (child.classList?.contains("sr-only")) continue;
    const rect = child.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4) continue;
    if (rect.width < sectionRect.width * 0.55) continue;
    const area = rect.width * rect.height;
    if (!best || area > best.area) best = { el: child, area };
  }

  return best ? best.el : sectionEl;
}

function isTransformed(el) {
  try {
    const transform = window.getComputedStyle(el).transform;
    return !!transform && transform !== "none";
  } catch {
    return false;
  }
}

/**
 * Layout (untransformed) border box of an element, in viewport coordinates.
 *
 * `getBoundingClientRect()` reports the *projected* box of a transformed element.
 * The projects coverflow puts every card under `perspective` with `rotateY`,
 * `scale` and `translateZ`, so each measured rect came back skewed, wider than
 * the card and shifted off it: cursors drew their frames beside the slides, and
 * because all cards share a layout fingerprint, each copy inherited the same
 * wrong box. This returns the box the element occupies in its own slot at its
 * original size, which is what the agent is there to build.
 *
 * Offsets ignore the transform, so only its translation is added back: the
 * centring `-50%` and the slide offset live there, while the rotation, scale and
 * depth are exactly what must be ignored.
 */
function layoutRect(el) {
  if (!el || typeof window === "undefined") return null;

  const width = el.offsetWidth || 0;
  const height = el.offsetHeight || 0;
  if (width < 1 || height < 1) return null;

  // Inside a fixed container the offset chain is page-relative while the element
  // actually lives in the viewport (the navbar), so the projected rect is the
  // safer answer there.
  for (let node = el.parentElement; node; node = node.parentElement) {
    const position = window.getComputedStyle(node).position;
    if (position === "fixed") return null;
  }

  let x = 0;
  let y = 0;
  for (let node = el; node; node = node.offsetParent) {
    x += node.offsetLeft || 0;
    y += node.offsetTop || 0;
  }

  try {
    const transform = window.getComputedStyle(el).transform;
    if (transform && transform !== "none" && typeof DOMMatrixReadOnly === "function") {
      const matrix = new DOMMatrixReadOnly(transform);
      x += matrix.m41 || 0;
      y += matrix.m42 || 0;
    }
  } catch {
    /* No matrix available: the layout box is still far closer than the projection. */
  }

  return {
    left: x - (window.scrollX || 0),
    top: y - (window.scrollY || 0),
    width,
    height,
  };
}

/**
 * Measure the visible content area of a block.
 * `kind: "text"` tightens to the rendered text box; everything else uses the
 * element's own bounding box (images, cards, buttons, icons, SVG).
 */
export function measureVisualTarget(el, kind) {
  if (!el) return null;

  if (kind === "text") {
    const bounds = textBounds(el);
    if (bounds && bounds.width > 2 && bounds.height > 2) return bounds;
  }

  // Media selections must hug the actual image/drawing, not the full-width
  // wrapper a layout might place around it.
  if (kind === "image" || kind === "svg") {
    const selector = kind === "image" ? "img, picture" : "svg";
    const media =
      (el.matches?.(selector) ? el : null) || el.querySelector?.(selector);
    if (media) {
      const m = media.getBoundingClientRect();
      if (m.width > 1 && m.height > 1) {
        return { left: m.left, top: m.top, width: m.width, height: m.height };
      }
    }
  }

  // Transformed targets (the coverflow cards) must be measured at their original
  // size rather than through their 3D projection.
  const rect = isTransformed(el) ? layoutRect(el) : null;
  if (rect) return rect;

  const bounds = el.getBoundingClientRect();
  return {
    left: bounds.left,
    top: bounds.top,
    width: bounds.width,
    height: bounds.height,
  };
}

/** Border radius of the real target so the selection follows the component shape. */
export function selectionRadius(el) {
  if (!el || typeof window === "undefined") return 3;
  try {
    const cs = window.getComputedStyle(el);
    const raw =
      cs.borderTopLeftRadius || cs.borderRadius || "0px";
    const value = parseFloat(raw);
    if (!Number.isFinite(value) || value <= 0) return 3;
    if (raw.includes("%")) {
      // Circular avatars/pills: approximate the visual curve instead of 50%.
      return 12;
    }
    return Math.min(16, Math.max(2, value));
  } catch {
    return 3;
  }
}

/**
 * Convert a viewport rect into root-relative overlay coordinates with padding.
 * For `position: fixed` targets (the navbar) the root is at document origin, so
 * `rect.top - rootRect.top` still lands on the right page coordinate.
 */
export function toSelectionBox(rect, rootEl, padding = 0) {
  if (!rect || !rootEl) return null;
  const rootRect = rootEl.getBoundingClientRect();
  return {
    x: rect.left - rootRect.left - padding,
    y: rect.top - rootRect.top - padding,
    width: Math.max(rect.width + padding * 2, 14),
    height: Math.max(rect.height + padding * 2, 14),
  };
}

export function rectChanged(a, b, tolerance = 1.5) {
  if (!a || !b) return true;
  return (
    Math.abs(a.width - b.width) > tolerance ||
    Math.abs(a.height - b.height) > tolerance ||
    Math.abs(a.left - b.left) > tolerance ||
    Math.abs(a.top - b.top) > tolerance
  );
}
