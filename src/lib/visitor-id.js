// Anonymous visitor identifier, generated once per browser profile and stored
// in localStorage. Falls back to a per-session random ID if localStorage is
// unavailable.

const VISITOR_KEY = "portfolio-visitor-id";

function randomId() {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
  } catch {
    // fall through to the timestamp/random fallback
  }
  return `v-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

export function getVisitorId() {
  try {
    let id = localStorage.getItem(VISITOR_KEY);
    if (!id || typeof id !== "string" || !id.trim()) {
      id = randomId();
      localStorage.setItem(VISITOR_KEY, id);
    }
    return id;
  } catch {
    return randomId();
  }
}

/**
 * Identifier for a single review submission.
 *
 * The reviews API stores reviews with a UNIQUE `visitorId` and, on a duplicate
 * key, updates the existing row instead of inserting. Reusing the stable
 * per-browser id therefore made every later review overwrite the previous one,
 * so only one review ever existed (on the site and in the admin panel). Each
 * submission gets its own key, with the browser id kept as a prefix.
 */
export function newReviewVisitorId() {
  return `${getVisitorId()}-${randomId()}`;
}

export function clearVisitorId() {
  try {
    localStorage.removeItem(VISITOR_KEY);
  } catch {
    // best-effort only
  }
}
