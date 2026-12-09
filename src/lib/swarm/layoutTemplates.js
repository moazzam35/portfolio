/**
 * layoutTemplates.js — visual layout recognition and template reuse.
 *
 * What "cloning" means here
 * -------------------------
 * The swarm never clones DOM nodes or React elements. Every component keeps its
 * own identity, content, keys, event handlers and responsive CSS. What is shared
 * is the *construction recipe*: the layout fingerprint of the first completed
 * component becomes a template, and later components with the same fingerprint are
 * "stamped" with it — the agent traces a fast, dashed layout frame that adapts to
 * the target's real measured box, then only constructs that component's own
 * content (text, images, icons, chips).
 *
 * Fingerprint inputs (structure, never content)
 * ---------------------------------------------
 *  - tag, display, flex direction, justification/alignment,
 *  - grid column/row track counts,
 *  - gap, padding, border radius/width buckets (spacing rhythm),
 *  - typography size bucket,
 *  - direct-child count and each child's tag/display/flex signature,
 *  - aspect-ratio bucket of the measured box.
 *
 * Deliberately excluded: text, colors, images, ids, exact pixel sizes. Two
 * elements with the same size but a different structure therefore never share a
 * template, and changing copy can never change an element's template.
 *
 * First-claim-wins
 * ----------------
 * `claimLayout` is synchronous, so among parallel agents the first one to reach a
 * given structure becomes the template source (solid, precise construction) and
 * every later match reuses it. Clones never register new templates, which is what
 * prevents cloning loops and template chains.
 */

const templates = new Map(); // fingerprint -> template record
let templateSeq = 0;

const bucket = (value, step = 4) => {
  const n = parseFloat(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n / step) * step;
};

const trackCount = (value) =>
  !value || value === "none" ? 0 : String(value).trim().split(/\s+/).length;

/** FNV-1a — tiny, stable, dependency free. */
function hashString(value) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

function styleSignature(el) {
  const cs = window.getComputedStyle(el);
  const gap = parseFloat(cs.columnGap) || parseFloat(cs.gap) || 0;
  return [
    el.tagName,
    cs.display,
    cs.flexDirection,
    cs.justifyContent,
    cs.alignItems,
    cs.flexWrap,
    trackCount(cs.gridTemplateColumns),
    trackCount(cs.gridTemplateRows),
    bucket(gap),
    bucket(cs.paddingTop),
    bucket(cs.paddingLeft),
    bucket(cs.paddingRight),
    bucket(cs.borderTopLeftRadius, 2),
    bucket(cs.borderTopWidth, 1),
    cs.borderTopStyle,
    bucket(cs.fontSize, 2),
  ].join(",");
}

/**
 * A stable structural fingerprint of an element's layout.
 * Returns null when the element cannot be measured.
 */
export function layoutFingerprint(el, kind) {
  if (!el || typeof window === "undefined") return null;

  try {
    const rect = el.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return null;

    const children = Array.from(el.children || []).slice(0, 8);
    const childSignature = children
      .map((child) => {
        const cs = window.getComputedStyle(child);
        return `${child.tagName}:${cs.display}:${cs.flexDirection}`;
      })
      .join(">");

    const aspect = Math.round((rect.width / rect.height) * 10) / 10;

    const signature = [
      kind,
      styleSignature(el),
      `kids:${children.length}`,
      `child:${childSignature}`,
      `aspect:${aspect}`,
    ].join("~");

    return `${kind}-${hashString(signature)}`;
  } catch {
    return null;
  }
}

/**
 * Claim a layout fingerprint for this run.
 * First caller becomes the source; every later caller is a template reuse.
 *
 * `sourceBox` is recorded the moment the source is claimed, not when its frame
 * finishes. A copy in the next section can therefore pick the layout up straight
 * away instead of racing the source build (the old behaviour silently degraded a
 * clone into a second full construction whenever the source was still drawing).
 */
export function claimLayout(
  fingerprint,
  blockId,
  sourceBox = null,
  sourceRadius = 3
) {
  if (!fingerprint) return { isSource: true, template: null };

  const existing = templates.get(fingerprint);
  if (existing) {
    existing.reuseCount += 1;
    return { isSource: false, template: existing };
  }

  templateSeq += 1;
  let resolveReady = null;
  const readyPromise = new Promise((resolve) => {
    resolveReady = resolve;
  });

  const template = {
    id: `tpl-${templateSeq}`,
    fingerprint,
    sourceBlockId: blockId,
    sourceBox: sourceBox ? { ...sourceBox } : null,
    sourceRadius,
    ready: false,
    readyPromise,
    resolveReady,
    reuseCount: 0,
    createdAt: performance.now(),
  };
  templates.set(fingerprint, template);

  return { isSource: true, template };
}

/**
 * Mark a template's visual frame as fully designed and ready for reuse/cloning.
 */
export function markTemplateReady(fingerprint, box, radius = 3) {
  if (!fingerprint) return;
  const template = templates.get(fingerprint);
  if (template) {
    // Never throw away a usable early box: that box is what makes a copy in a
    // later section start from the right place.
    if (box) template.sourceBox = { ...box };
    if (Number.isFinite(radius)) template.sourceRadius = radius;
    template.ready = true;
    if (template.resolveReady) {
      template.resolveReady();
    }
  }
}

/**
 * Wait for a template's master frame to be ready before initiating an Alt-drag clone.
 */
export async function waitForTemplateReady(template, timeoutMs = 350) {
  if (!template || template.ready) return true;
  if (!template.readyPromise) return false;
  return Promise.race([
    template.readyPromise.then(() => true),
    new Promise((resolve) => setTimeout(() => resolve(false), timeoutMs)),
  ]);
}

export function getLayoutTemplate(fingerprint) {
  return fingerprint ? templates.get(fingerprint) || null : null;
}

/** Replay: forget every template so the page is genuinely rebuilt from scratch. */
export function resetLayoutTemplates() {
  templates.clear();
  templateSeq = 0;
}

export function layoutTemplateStats() {
  let reused = 0;
  templates.forEach((t) => {
    reused += t.reuseCount;
  });
  return { templates: templates.size, reused };
}
