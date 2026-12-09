/* ============================================================
   router.js — clean path routing for a static GitHub Pages site.

   URLs are plain paths like /portfolio/reviews (no #). Navigation
   uses history.pushState, and refreshes/deep-links to /reviews
   resolve because public/404.html copies index.html and boots the
   router, which restores the correct page and cleans the URL.
   ============================================================ */

const BASE_PATH = (import.meta.env.BASE_URL || "/").replace(/\/+$/, "");

/** Current route from the URL path, e.g. "/portfolio/reviews" -> "reviews" */
export function currentRoute() {
  let path = window.location.pathname;
  if (BASE_PATH && path.startsWith(BASE_PATH)) {
    path = path.slice(BASE_PATH.length);
  }
  const route = path
    .replace(/^\/+/, "")
    .replace(/\/+$/, "");
  return route || "home";
}

/** Subscribe to route changes (back/forward + pushState). */
export function onRouteChange(handler) {
  window.addEventListener("popstate", handler);
  window.addEventListener("routechange", handler);
  return () => {
    window.removeEventListener("popstate", handler);
    window.removeEventListener("routechange", handler);
  };
}

/** Navigate to a route without a full page reload. */
export function navigate(route) {
  const target = route === "home" ? `${BASE_PATH}/` : `${BASE_PATH}/${route}`;
  if (window.location.pathname !== target) {
    history.pushState({}, "", target);
  }
  window.dispatchEvent(new Event("routechange"));
}

/**
 * Clean up a restored deep-link URL: GitHub Pages serves public/404.html
 * for unknown paths like /portfolio/reviews, which forwards to
 * index.html?portfolio/reviews. Detect that shape (pathname ends with
 * index.html + a plain path in the query) and replaceState the real
 * URL back so refreshes, history and sharing show clean paths.
 */
export function cleanupRestoredUrl() {
  const { pathname, search } = window.location;
  const restored = search.startsWith("?") ? search.slice(1) : "";
  const isRestore = pathname.endsWith("index.html") && /^[\w./-]+$/.test(restored);
  if (!isRestore) return;
  // Must be an ABSOLUTE path: a relative "portfolio/reviews" would resolve
  // against the current document dir (/portfolio/), producing
  // /portfolio/portfolio/reviews and breaking the route.
  history.replaceState({}, "", "/" + restored);
}

/**
 * Convert an in-app link to the full path URL for the current deploy base.
 * Handwritten plain <a href> tags stay crawlable.
 */
export function routeHref(route) {
  return route === "home" ? `${BASE_PATH}/` : `${BASE_PATH}/${route}`;
}
