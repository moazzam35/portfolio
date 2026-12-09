/**
 * tween.js — promise-based requestAnimationFrame tween helper
 * Supports run-id cancellation, speed multipliers (1x / 2x / 3x), custom easing functions, and clean cleanup.
 */

let globalSpeedMultiplier = 1;

export function setGlobalSpeedMultiplier(speed) {
  const val = Number(speed);
  if (val > 0 && Number.isFinite(val)) {
    globalSpeedMultiplier = val;
  }
}

export function getGlobalSpeedMultiplier() {
  return globalSpeedMultiplier;
}

export const easings = {
  linear: (t) => t,
  easeOutQuad: (t) => t * (2 - t),
  easeOutCubic: (t) => --t * t * t + 1,
  easeInOutCubic: (t) =>
    t < 0.5 ? 4 * t * t * t : (t - 1) * (2 * t - 2) * (2 * t - 2) + 1,
  easeOutQuart: (t) => 1 - --t * t * t * t,
  easeOutExpo: (t) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t)),
};

/**
 * Animate a numeric value from `from` to `to` over `duration` ms.
 * Scaled by globalSpeedMultiplier (1x / 2x / 3x).
 * Checks `getRunId() === runId` each frame; halts immediately if cancelled.
 */
export function tween({
  from = 0,
  to = 1,
  duration = 500,
  easing = easings.easeOutCubic,
  onUpdate,
  runId,
  getRunId,
}) {
  return new Promise((resolve) => {
    const effectiveDuration = Math.max(12, duration / globalSpeedMultiplier);
    if (effectiveDuration <= 0) {
      if (onUpdate) onUpdate(to, 1);
      resolve(true);
      return;
    }

    const startTime = performance.now();

    const step = (now) => {
      if (getRunId && runId !== undefined && getRunId() !== runId) {
        // Run has been invalidated (e.g. Replay triggered)
        resolve(false);
        return;
      }

      const elapsed = now - startTime;
      const rawProgress = Math.min(1, Math.max(0, elapsed / effectiveDuration));
      const progress = easing(rawProgress);
      const value = from + (to - from) * progress;

      if (onUpdate) onUpdate(value, progress);

      if (rawProgress < 1) {
        requestAnimationFrame(step);
      } else {
        resolve(true);
      }
    };

    requestAnimationFrame(step);
  });
}

/**
 * Animate a 2D coordinate from (x0, y0) to (x1, y1)
 */
export function tween2D({
  from = { x: 0, y: 0 },
  to = { x: 0, y: 0 },
  duration = 450,
  easing = easings.easeOutCubic,
  onUpdate,
  runId,
  getRunId,
}) {
  return tween({
    from: 0,
    to: 1,
    duration,
    easing,
    runId,
    getRunId,
    onUpdate: (_val, progress) => {
      const x = from.x + (to.x - from.x) * progress;
      const y = from.y + (to.y - from.y) * progress;
      if (onUpdate) onUpdate(x, y, progress);
    },
  });
}

/**
 * Cancelable pause helper, scaled by globalSpeedMultiplier
 */
export function sleep(ms, runId, getRunId) {
  return new Promise((resolve) => {
    const effectiveMs = Math.max(0, ms / globalSpeedMultiplier);
    const startTime = performance.now();
    const check = (now) => {
      if (getRunId && runId !== undefined && getRunId() !== runId) {
        resolve(false);
        return;
      }
      if (now - startTime >= effectiveMs) {
        resolve(true);
      } else {
        requestAnimationFrame(check);
      }
    };
    requestAnimationFrame(check);
  });
}
