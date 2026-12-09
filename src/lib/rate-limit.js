/* ============================================================
   rate-limit.js — frontend cooldown for public forms.

   The site is fully static, so there is no server to enforce a
   rate limit. This keeps a rolling timestamp history in
   localStorage so submissions are throttled per browser even
   across page reloads. It's best-effort (a determined user can
   clear storage), but it stops rapid spam/accidental double
   submits from the frontend.
   ============================================================ */

const NS = "portfolio-form-";

/**
 * Check whether a form can be submitted right now.
 * @param {string} formId        Unique form id, e.g. "review" | "contact"
 * @param {number} [maxSubmits]  How many submissions allowed in the window
 * @param {number} [windowMs]    Rolling window in milliseconds
 * @returns {{ allowed: boolean, remaining: number, retryAfterMs: number }}
 */
export function checkRateLimit(formId, maxSubmits = 3, windowMs = 10 * 60 * 1000) {
  try {
    const key = `${NS}${formId}`;
    const now = Date.now();
    const raw = JSON.parse(localStorage.getItem(key) || "[]");
    const timestamps = Array.isArray(raw)
      ? raw.filter((t) => typeof t === "number" && now - t < windowMs)
      : [];

    if (timestamps.length >= maxSubmits) {
      const oldest = Math.min(...timestamps);
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs: oldest + windowMs - now,
      };
    }

    return {
      allowed: true,
      remaining: maxSubmits - timestamps.length,
      retryAfterMs: 0,
    };
  } catch {
    // Storage unavailable (private mode etc.) — never block the form.
    return { allowed: true, remaining: maxSubmits, retryAfterMs: 0 };
  }
}

/**
 * Record a submission for a form. Call only after a real submit.
 * @param {string} formId Unique form id
 * @param {number} [windowMs] Rolling window in milliseconds
 */
export function recordSubmit(formId, windowMs = 10 * 60 * 1000) {
  try {
    const key = `${NS}${formId}`;
    const now = Date.now();
    const raw = JSON.parse(localStorage.getItem(key) || "[]");
    const timestamps = Array.isArray(raw)
      ? raw.filter((t) => typeof t === "number" && now - t < windowMs)
      : [];
    timestamps.push(now);
    localStorage.setItem(key, JSON.stringify(timestamps));
  } catch {
    // Storage unavailable — submission still goes through.
  }
}

/**
 * Human-friendly cooldown message, e.g. "Try again in 2m 05s".
 * @param {number} ms Milliseconds remaining
 * @returns {string}
 */
export function formatRetry(ms) {
  if (ms <= 0) return "you can try again now";
  const totalSec = Math.ceil(ms / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  if (min > 0) return `try again in ${min}m ${String(sec).padStart(2, "0")}s`;
  return `try again in ${sec}s`;
}
