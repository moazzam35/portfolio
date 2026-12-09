/* ============================================================
   preload.js — priority-based asset loading.

   Used by the Preloader to:
   - detect mobile/tablet/desktop using the layout's shared breakpoint
     logic (so the preloader and the Hero never disagree on layout)
   - preload the hero-critical assets (loaded *and* decoded) before the
     Hero starts
   - warm below-the-fold images in the background, at low priority,
     only after the Hero is live
   ============================================================ */

import aboutMeImg from "../assets/images/about-me.png";

/* Shared responsive breakpoints used across the layout. */
export const BREAKPOINTS = { mobile: 640, tablet: 1024 };

/* Device width — innerWidth clamped to screen.width, so a resized
   desktop browser window still reports the true device width. */
export function getDeviceWidth() {
  if (typeof window === "undefined" || typeof screen === "undefined") return 1024;
  // Math.min(innerWidth, screen.width) reports the real device width
  // even when the browser window is resized inside desktop mode.
  return Math.min(window.innerWidth, screen.width);
}

export function isMobileDevice() {
  return getDeviceWidth() < BREAKPOINTS.mobile;
}

export function isTabletDevice() {
  const w = getDeviceWidth();
  return w >= BREAKPOINTS.mobile && w < BREAKPOINTS.tablet;
}

export function isDesktopDevice() {
  return getDeviceWidth() >= BREAKPOINTS.tablet;
}

/*
 * The hero portrait: a transparent PNG in `public/`, rendered in front of the
 * oversized hero wordmark. It lives in `public/` (not `src/assets`), so it is
 * addressed through Vite's BASE_URL — the same URL the <img> uses, which keeps
 * the preload and the render on one cache entry instead of two downloads.
 */
export const HERO_IMAGE = `${import.meta.env.BASE_URL}hero_img.png`;

/*
 * Critical above-the-fold *images* — downloaded AND decoded before the hero is
 * revealed, so the first frame the visitor sees is the final frame.
 *
 * Only the hero portrait qualifies. The four PNGs that used to live here
 * (world.png, resizer.png, logo.png, icon.png — ~1.3 MB combined) were never
 * rendered anywhere, yet the preloader waited for all of them at
 * fetchpriority="high" before revealing; they are gone. Everything below the
 * fold is lazy-loaded instead of preloaded.
 */
export const HERO_CRITICAL_IMAGES = [HERO_IMAGE];

/* Below-the-fold images warmed after the Hero is live, at low priority and
   only when the browser is idle. Nothing here blocks the reveal. */
export const BACKGROUND_IMAGES = [aboutMeImg];

/* Module-level cache: url -> Promise<Image>.
   Dedupes concurrent requests and reuses completed loads, so the same
   image is never downloaded twice (also survives re-mounts in StrictMode). */
const imageCache = new Map();

/* Decode is what makes "loaded" actually mean "safe to reveal": a request can
   finish and still be decoded on first paint, which shows as a blank/flicker.
   Failure to decode is not fatal — the image is still usable. */
function decodeImage(img) {
  if (typeof img.decode !== "function") return Promise.resolve(img);
  return img
    .decode()
    .then(() => img)
    .catch(() => img);
}

export function preloadImage(url, { priority = "high" } = {}) {
  const cached = imageCache.get(url);
  if (cached) return cached;

  if (typeof Image === "undefined") {
    return Promise.reject(new Error(`Image API unavailable: ${url}`));
  }

  const promise = new Promise((resolve) => {
    const img = new Image();
    img.decoding = "async";
    // Best-effort fetch priority hint; ignored by browsers that don't support it.
    img.fetchPriority = priority;

    // Resolve only after the bitmap is decoded, and resolve on error too so a
    // single failed asset can never keep the preloader stuck.
    const finish = () => resolve(img);
    img.onload = () => {
      decodeImage(img).then(finish);
    };
    img.onerror = () => {
      imageCache.delete(url);
      finish();
    };
    img.src = url;
  });

  imageCache.set(url, promise);
  return promise;
}

/* Preload a batch of images. Never rejects: individual failures are
   collected and reported while the remaining images keep loading.
   Returns { loaded, failed, total, failedUrls }. */
export async function preloadImages(urls, { onProgress, priority = "high" } = {}) {
  const unique = [...new Set(urls)];
  let loaded = 0;
  let failed = 0;
  const failedUrls = [];

  const report = () => {
    if (onProgress) onProgress(loaded, failed, unique.length);
  };
  report();

  await Promise.allSettled(
    unique.map((url) =>
      preloadImage(url, { priority }).then(
        () => {
          loaded += 1;
          report();
        },
        () => {
          failed += 1;
          failedUrls.push(url);
          report();
        }
      )
    )
  );

  if (failedUrls.length > 0 && import.meta.env.DEV) {
    console.warn(`[preload] ${failedUrls.length}/${unique.length} images failed:`, failedUrls);
  }

  return { loaded, failed, total: unique.length, failedUrls };
}

/* Fire-and-forget background preload: runs when the browser is idle,
   at low priority, and never blocks or rejects anything. */
export function preloadInBackground(urls) {
  const run = () => {
    preloadImages(urls, { priority: "low" }).catch(() => {});
  };
  if (typeof requestIdleCallback !== "undefined") {
    requestIdleCallback(run, { timeout: 3000 });
  } else {
    setTimeout(run, 0);
  }
}

/*
 * Web fonts are the Hero's real critical asset: the headline and the oversized
 * background name are set in Michroma/Syncopate/Oswald, and the Hero measures
 * its own type to size it. Measuring with a fallback face and swapping later
 * re-flows the name, so the reveal waits for `document.fonts.ready`.
 *
 * Capped and never rejects — a slow or offline font CDN must not hold the page.
 */
export function waitForFonts(maxMs = 2500) {
  if (typeof document === "undefined" || !document.fonts?.ready) {
    return Promise.resolve();
  }
  return Promise.race([
    document.fonts.ready.catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, maxMs)),
  ]);
}

/*
 * The single readiness probe the preloader awaits: hero-critical images
 * (downloaded and decoded) plus the hero fonts. Resolves — never rejects —
 * once those are ready, and the caller races it against its own fallback so
 * the site can always open.
 */
export async function preloadCriticalAssets({ fontsTimeoutMs = 2500 } = {}) {
  const [images] = await Promise.all([
    preloadImages(HERO_CRITICAL_IMAGES, { priority: "high" }),
    waitForFonts(fontsTimeoutMs),
  ]);
  return images;
}
