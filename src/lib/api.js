// Shared API layer — ALL backend calls go through this file.
// Base URL is read from VITE_API_URL env variable (no hardcoded URLs).
// Only /api/public/* endpoints are allowed.

// VITE_API_URL is inlined at build time. `.env.development` is not loaded by
// production builds, so a local `vite build`/`vite preview` would otherwise
// have no API base and review submissions failed with "Backend not configured".
// Resolve that at runtime for localhost only; a deployed build still gets an
// empty base until VITE_API_URL is configured at build time.
function resolveApiBase() {
  const configured = (import.meta.env.VITE_API_URL || "").trim().replace(/\/+$/, "");
  if (configured) return configured;

  if (typeof window !== "undefined") {
    const { protocol, hostname } = window.location;
    if (hostname === "localhost" || hostname === "127.0.0.1") {
      return `${protocol}//${hostname}:3000`;
    }
  }

  return "";
}

export const API_BASE = resolveApiBase();

// Public API helpers — these are the ONLY endpoints the frontend may call.
export function publicUrl(path = "") {
  const base = API_BASE || "";
  if (!base) return "";
  const cleanBase = base.endsWith("/") ? base.slice(0, -1) : base;
  const cleanPath = path.startsWith("/") ? path.slice(1) : path;
  return `${cleanBase}/api/public/${cleanPath}`;
}

// Projects: public list.
// Returns an array on success (including a genuinely empty list), and null when
// the backend is unavailable/unconfigured. Callers use null to fall back to the
// bundled showcase, while an empty array means "no published projects" and must
// NOT bring the hardcoded projects back.
export async function fetchProjects() {
  const url = publicUrl("projects");
  if (!url) {
    // VITE_API_URL not set — there is nothing to fetch.
    return null;
  }
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    if (!res.ok) {
      return null;
    }
    const data = await res.json().catch(() => null);
    if (!data) return null;
    if (Array.isArray(data)) return data;
    if (Array.isArray(data.projects)) return data.projects;
    return null;
  } catch {
    clearTimeout(timeoutId);
    // Network error / backend down — silent fallback, no blank screen
    return null;
  }
}

// Reviews: public list.
// Failures throw instead of resolving to []: an empty list is
// indistinguishable from "no reviews yet", which makes reviews that are still
// in the database look deleted whenever the API or database is unreachable.
// Callers render their own error state and retry button.
export async function fetchReviews() {
  const url = publicUrl("reviews");
  if (!url) {
    // Backend not configured at all (deploy without VITE_API_URL) — nothing to
    // fetch, and that is not an outage.
    return [];
  }
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      throw new Error(
        data?.error || `Reviews request failed (HTTP ${res.status}).`
      );
    }
    const data = await res.json().catch(() => null);
    if (!data) return [];
    if (Array.isArray(data)) return data;
    if (Array.isArray(data.reviews)) return data.reviews;
    return [];
  } catch (err) {
    clearTimeout(timeoutId);
    if (err?.name === "AbortError") {
      throw new Error("Reviews request timed out. The reviews database is not responding.");
    }
    throw err;
  }
}

// Reviews: POST a new review
export async function submitReview(payload) {
  const url = publicUrl("reviews");
  if (!url) {
    throw new Error("Backend not configured");
  }
  const controller = new AbortController();
  // Slightly longer than the API's own retry budget (connect_timeout 5s + one
  // retry), so a database outage returns a real message instead of an abort.
  const timeoutId = setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    return data;
  } catch (err) {
    clearTimeout(timeoutId);
    // Never surface the raw "signal is aborted without reason" / "Failed to
    // fetch" text — it tells the visitor nothing about what happened.
    if (err?.name === "AbortError") {
      throw new Error(
        "The reviews database is not responding right now, so your review was not saved. Please try again shortly."
      );
    }
    if (err instanceof TypeError) {
      throw new Error(
        "Could not reach the reviews API. Check that the backend is running, then try again."
      );
    }
    throw err;
  }
}

// Contact form: POST to public contact endpoint
export async function submitContact(payload) {
  const url = publicUrl("contact");
  if (!url) {
    return { success: false, error: "Backend not configured" };
  }
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        success: false,
        error: data.error || `HTTP ${res.status}`,
      };
    }
    return { success: true, data };
  } catch {
    clearTimeout(timeoutId);
    return { success: false, error: "Network error" };
  }
}

// Analytics: POST in background, never blocks app
export function trackVisit(pathname = "/") {
  const url = publicUrl("analytics");
  if (!url) return;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: pathname }),
      signal: controller.signal,
      keepalive: true,
    }).catch(() => {});
    clearTimeout(timeoutId);
  } catch {
    clearTimeout(timeoutId);
  }
}

// Helper: check if backend is configured
export function isBackendConfigured() {
  return Boolean(API_BASE);
}
