// Shared reviews data layer — fetches real reviews from the backend API.
// API base URL comes from VITE_API_URL (managed via src/lib/api.js).

import {
  fetchReviews as apiFetchReviews,
  submitReview as apiSubmitReview,
  trackVisit as apiTrackVisit,
  isBackendConfigured,
} from "./api";

let cachedData = null;
let cachedPromise = null;

// Every mounted reviews view subscribes here. The home section and the
// /reviews page each keep their own React state, and the home page stays
// mounted (hidden) while /reviews is open — without this, a review submitted
// on one view was only reflected in that view's state until a full reload,
// which made a persisted review look missing from the main section.
const listeners = new Set();

function publish(next) {
  cachedData = next;
  listeners.forEach((listener) => {
    try {
      listener(next);
    } catch (err) {
      void err;
    }
  });
}

/**
 * Subscribe to the in-memory copy of the public review list.
 * Fires immediately when a list has already been loaded.
 * Returns an unsubscribe function.
 */
export function subscribeReviews(listener) {
  if (typeof listener !== "function") return () => {};
  listeners.add(listener);
  if (cachedData) {
    try {
      listener(cachedData);
    } catch (err) {
      void err;
    }
  }
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Preload reviews early in background before user arrives at reviews section.
 * Safe against network errors and invalid URLs — never crashes app root.
 */
export function preloadReviews() {
  if (!cachedPromise) {
    try {
      cachedPromise = apiFetchReviews()
        .then((data) => {
          publish(data);
          return data;
        })
        .catch(() => {
          cachedPromise = null;
          return [];
        });
    } catch {
      cachedPromise = null;
      return Promise.resolve([]);
    }
  }
  return cachedPromise;
}

/**
 * GET /api/public/reviews — public list, newest first.
 * Returns preloaded cached data if available, or fetches fresh data from server.
 */
export async function fetchReviews(force = false) {
  if (force) {
    cachedData = null;
    cachedPromise = null;
  }
  if (!force && cachedData) {
    return cachedData;
  }
  if (!force && cachedPromise) {
    return cachedPromise;
  }

  try {
    const data = await apiFetchReviews();
    if (data && Array.isArray(data)) {
      publish(data);
      return data;
    }
    return [];
  } catch (err) {
    cachedData = null;
    cachedPromise = null;
    // Do NOT fall back to [] here: that made a database/API outage look like
    // "all reviews disappeared". The UI has an error state with a retry button.
    throw err;
  }
}

/**
 * POST /api/public/reviews — submit a new review.
 *
 * Keeps the shared list cache in sync: without this, the preloaded list (taken
 * before the submit) is served to the /reviews page and to any remount, so the
 * new review looks like it was never added until a full reload.
 */
export async function submitReview(payload) {
  const result = await apiSubmitReview(payload);
  const saved = result?.review || (result?.id ? result : null);

  if (saved) {
    const rest = Array.isArray(cachedData)
      ? cachedData.filter((r) => String(r.id) !== String(saved.id))
      : [];
    const next = [saved, ...rest];
    cachedPromise = Promise.resolve(next);
    publish(next);
  }

  return result;
}

/**
 * POST /api/public/analytics — track real visitor hits safely in background
 */
export function trackVisit(path = window.location.pathname) {
  apiTrackVisit(path);
}

export { isBackendConfigured };
