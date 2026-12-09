import { useEffect, useRef, useCallback, useState } from "react";
import { gsap } from "gsap";
import { SwarmSection, SwarmBlock, useSwarm } from "../AgentSwarm";
import { nextFrameId, nextGuideId } from "../../lib/swarm/resizeBuild";
import { aimCursor, waitForCursor, clearCursorTarget } from "../../lib/swarm/spring";
import { tween, sleep, easings } from "../../lib/swarm/tween";
import { CURSOR_STATES } from "../../lib/swarm/constants";
import { HERO_IMAGE } from "../../lib/preload";
import "./hero.css";

const HERO_NAME = "MOAZZAM";
const HERO_LETTERS = HERO_NAME.split("");

export default function Hero() {
  const scrollRef = useRef(null);
  const scrollInnerRef = useRef(null);
  const dotRef = useRef(null);
  const containerRef = useRef(null);
  const bgTextRef = useRef(null);
  const auraRef = useRef(null);
  const portraitRef = useRef(null);

  /* Hero portrait state: "loading" → "cached" (already decoded by the
     preloader: paint immediately, no fade) or "ready" (had to be fetched:
     fade it in) or "failed" (unmount it — never render a broken image). */
  const [portraitState, setPortraitState] = useState("loading");

  /* Callback ref instead of an effect: a cached image can already be complete
     before React attaches onLoad, and checking on attach is the one moment we
     know the element exists. */
  const attachPortrait = useCallback((node) => {
    portraitRef.current = node;
    if (node && node.complete && node.naturalWidth > 0) setPortraitState("cached");
  }, []);
  const {
    addSelection,
    updateSelection,
    settleSelection,
    fadeSelection,
    addGuide,
    removeGuide,
    isBuildLocked,
  } = useSwarm();

  const buildLockedRef = useRef(isBuildLocked);
  const loopTweensRef = useRef([]);

  useEffect(() => {
    buildLockedRef.current = isBuildLocked;
    loopTweensRef.current.forEach((tweenRef) => {
      try {
        if (!tweenRef) return;
        if (isBuildLocked) tweenRef.pause();
        else tweenRef.resume();
      } catch (err) {
        void err;
      }
    });
  }, [isBuildLocked]);

  // ── Swarm Cursor Construction Animation on the Big Background Name ──────────
  const buildBgTypography = useCallback(
    async (cursor, rootEl, getRunId, runId) => {
      const bgEl = bgTextRef.current;
      if (!bgEl || !rootEl) return;

      const runActive = () =>
        !(getRunId && runId !== undefined && getRunId() !== runId);

      const rootRect = rootEl.getBoundingClientRect();
      const bgRect = bgEl.getBoundingClientRect();

      if (bgRect.width < 10 || bgRect.height < 10) return;

      const box = {
        x: bgRect.left - rootRect.left,
        y: bgRect.top - rootRect.top,
        width: bgRect.width,
        height: bgRect.height,
      };

      const padding = 8;
      const targetBox = {
        x: Math.max(4, box.x - padding),
        y: Math.max(4, box.y - padding),
        width: box.width + padding * 2,
        height: box.height + padding * 2,
      };

      // 1. Approach origin (top-left of big typography)
      cursor.state = CURSOR_STATES.MOVING;
      cursor.labelVisible = true;
      aimCursor(cursor, targetBox.x, targetBox.y, {
        stiffness: (cursor.k || 120) * 1.15,
        damping: cursor.damping || 15,
        standoff: 0,
      });

      await waitForCursor(cursor, {
        maxMs: 500,
        threshold: 24,
        runId,
        getRunId,
      });
      if (!runActive()) return;

      // 2. Add ruler guide lines (Cap-Height and Baseline)
      const guideTopId = nextGuideId();
      const guideBottomId = nextGuideId();
      if (typeof addGuide === "function") {
        addGuide({
          id: guideTopId,
          orientation: "h",
          pos: targetBox.y,
          color: cursor.color || "#06B6D4",
          label: "CAP-HEIGHT",
        });
        addGuide({
          id: guideBottomId,
          orientation: "h",
          pos: targetBox.y + targetBox.height,
          color: cursor.color || "#06B6D4",
          label: "BASELINE",
        });
      }

      // 3. Create selection box with origin crosshairs & live size badge
      const frameId = nextFrameId("hero-bg-name");
      cursor.state = CURSOR_STATES.SELECTING;
      const startSize = 12;

      addSelection({
        id: frameId,
        startX: targetBox.x,
        startY: targetBox.y,
        width: startSize,
        height: startSize,
        radius: 4,
        isDragging: true,
        settled: false,
        fading: false,
      });

      await sleep(25, runId, getRunId);
      if (!runActive()) return;

      const blockEl = bgEl.closest(".swarm-block");
      if (blockEl) blockEl.style.opacity = "1";

      // 4. Drag selection box diagonally across to reveal the full typography
      cursor.state = CURSOR_STATES.CREATING;
      await tween({
        from: 0,
        to: 1,
        duration: 520,
        easing: easings.easeOutCubic,
        runId,
        getRunId,
        onUpdate: (_val, progress) => {
          const curW = startSize + (targetBox.width - startSize) * progress;
          const curH = startSize + (targetBox.height - startSize) * progress;
          updateSelection(frameId, curW, curH, targetBox.x, targetBox.y);

          // Cursor tracks the bottom-right drag handle
          aimCursor(cursor, targetBox.x + curW, targetBox.y + curH, {
            stiffness: 450,
            damping: 28,
            standoff: 0,
          });

          // Live spotlight follows the cursor's path across the letters
          if (bgEl) {
            const pX = Math.min(100, Math.max(0, progress * 100));
            bgEl.style.setProperty("--mx", `${pX.toFixed(1)}%`);
            bgEl.style.setProperty("--my", `${(progress * 100).toFixed(1)}%`);
          }
        },
      });
      if (!runActive()) return;

      // 5. Corner snap & settle
      updateSelection(
        frameId,
        targetBox.width,
        targetBox.height,
        targetBox.x,
        targetBox.y
      );
      settleSelection(frameId);

      // 6. Fast artistic sweep: cursor glides across the letters from left to right
      await tween({
        from: 0,
        to: 1,
        duration: 440,
        easing: easings.easeInOutSine,
        runId,
        getRunId,
        onUpdate: (_val, progress) => {
          const sweepX = targetBox.x + targetBox.width * progress;
          const sweepY = targetBox.y + targetBox.height * 0.5;
          aimCursor(cursor, sweepX, sweepY, {
            stiffness: 720,
            damping: 36,
            standoff: 0,
            isWriting: true,
          });

          if (bgEl) {
            bgEl.style.setProperty("--mx", `${(progress * 100).toFixed(1)}%`);
            bgEl.style.setProperty("--my", "50%");
          }
        },
      });

      cursor.isWriting = false;
      clearCursorTarget(cursor);

      // 7. Clean up guides and fade selection box
      if (typeof removeGuide === "function") {
        removeGuide(guideTopId);
        removeGuide(guideBottomId);
      }
      fadeSelection(frameId);

      cursor.state = CURSOR_STATES.IDLE;
    },
    [
      addSelection,
      updateSelection,
      settleSelection,
      fadeSelection,
      addGuide,
      removeGuide,
    ]
  );

  useEffect(() => {
    const ctx = gsap.context(() => {
      loopTweensRef.current = [
        gsap.to(scrollInnerRef.current, {
          y: 8,
          duration: 1.8,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
        }),
        gsap.to(dotRef.current, {
          attr: { cy: 20 },
          duration: 1.8,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
        }),
      ];
      if (buildLockedRef.current) {
        loopTweensRef.current.forEach((tween) => {
          try {
            if (tween) tween.pause();
          } catch (err) {
            void err;
          }
        });
      }
    });

    // ── Oversized Background Typography Reveal, Parallax & Cursor Spotlight ──
    const bgEl = bgTextRef.current;
    const containerEl = containerRef.current || bgEl?.parentElement;

    // The wordmark is rendered twice (ink + lit copy) so the pointer spotlight
    // can reveal it; both copies must move in lockstep or the light drifts off
    // the letters, so every transform is applied to both.
    const litEl = bgEl?.querySelector(".hero-bg-typography-lit") || null;
    const baseLetters = bgEl
      ? Array.from(bgEl.querySelectorAll(".hero-bg-typography-inner .hero-letter"))
      : [];
    const litLetters = litEl ? Array.from(litEl.querySelectorAll(".hero-letter")) : [];
    const letterState = baseLetters.map(() => ({ x: 0, y: 0, s: 1 }));
    let cancelParallax = null;
    let resizeObserver = null;
    let currentScaleY = 1.5;

    // ── Responsive One-Line Typography Sizing (measured against real font width) ──
    const updateSize = () => {
      if (!bgEl) return;
      const container = containerRef.current || bgEl.parentElement;
      const cw = container ? container.clientWidth : window.innerWidth;
      const ch = container ? container.clientHeight : window.innerHeight;
      if (!cw) return;

      const mobile = cw <= 600;

      // Measure the natural width at a reference size, then scale to fit the container
      bgEl.style.setProperty("--hero-name-size", "100px");
      const naturalW = bgEl.offsetWidth;
      if (!naturalW) return;

      let size = (100 * (cw * (mobile ? 0.92 : 0.96))) / naturalW;
      bgEl.style.setProperty("--hero-name-size", `${size.toFixed(1)}px`);

      // Overflow guard
      if (bgEl.offsetWidth > cw * 0.97) {
        size = (size * cw * 0.95) / bgEl.offsetWidth;
        bgEl.style.setProperty("--hero-name-size", `${size.toFixed(1)}px`);
      }

      // Stretch vertically to fill the section height (capped)
      const naturalH = bgEl.offsetHeight || 1;
      const cap = mobile ? 3 : 1.9;
      currentScaleY = Math.max(
        1,
        Math.min(cap, (ch * (mobile ? 0.62 : 0.7)) / naturalH)
      );
      bgEl.style.setProperty("--hero-scale-y", currentScaleY.toFixed(2));
    };

    updateSize();

    // Re-measure when custom web fonts finish loading to ensure precise sizing
    if (typeof document !== "undefined" && document.fonts?.ready) {
      document.fonts.ready.then(updateSize).catch(() => {});
    }

    if (typeof ResizeObserver !== "undefined" && containerEl) {
      resizeObserver = new ResizeObserver(() => {
        updateSize();
      });
      resizeObserver.observe(containerEl);
    }
    window.addEventListener("resize", updateSize, { passive: true });

    if (bgEl) {
      const prefersReduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      if (prefersReduced) {
        gsap.set(bgEl, { opacity: 1, filter: "blur(0px)" });
        bgEl.style.transform = `translate(-50%, -50%) scaleY(${currentScaleY})`;
      } else {
        // Letter-by-letter reveal of the oversized wordmark.
        if (baseLetters.length) {
          const reveal = {
            yPercent: 58,
            opacity: 0,
            filter: "blur(8px)",
            duration: 1.1,
            ease: "power3.out",
            stagger: 0.06,
            delay: 0.12,
          };
          gsap.from(baseLetters, {
            ...reveal,
            onComplete: () =>
              gsap.set([...baseLetters, ...litLetters], {
                clearProps: "transform,opacity,filter",
              }),
          });
          if (litLetters.length) gsap.from(litLetters, reveal);
        }

        // Gentle, calm horizontal mouse parallax + cursor spotlight
        let targetX = 0;
        let targetY = 0;
        let currentX = 0;
        let currentY = 0;
        let pointerX = 0;
        let pointerY = 0;
        let hasPointer = false;
        let spotX = 50;
        let spotY = 50;
        let rafId = null;

        const onMouseMove = (e) => {
          const nx = (e.clientX / window.innerWidth - 0.5) * 2;
          const ny = (e.clientY / window.innerHeight - 0.5) * 2;
          targetX = nx * 18; // subtle ±18px horizontal
          targetY = ny * 8; // subtle ±8px vertical
          pointerX = e.clientX;
          pointerY = e.clientY;
          hasPointer = true;
        };

        const onMouseLeave = () => {
          hasPointer = false;
        };

        const tick = () => {
          if (buildLockedRef.current) {
            rafId = requestAnimationFrame(tick);
            return;
          }
          currentX += (targetX - currentX) * 0.055;
          currentY += (targetY - currentY) * 0.055;
          if (bgEl) {
            bgEl.style.transform = `translate(calc(-50% + ${currentX.toFixed(
              2
            )}px), calc(-50% + ${currentY.toFixed(2)}px)) scaleY(${currentScaleY})`;

            // Cursor spotlight: map pointer into the text element's own space
            const rect = bgEl.getBoundingClientRect();
            let goalX = 50;
            let goalY = 50;
            if (hasPointer && rect.width && rect.height) {
              goalX = ((pointerX - rect.left) / rect.width) * 100;
              goalY = ((pointerY - rect.top) / rect.height) * 100;
            }
            spotX += (goalX - spotX) * 0.14;
            spotY += (goalY - spotY) * 0.14;
            bgEl.style.setProperty("--mx", `${spotX.toFixed(2)}%`);
            bgEl.style.setProperty("--my", `${spotY.toFixed(2)}%`);
          }

          // Per-letter magnet: letters lean toward the pointer and keep a slow
          // breathing wave when it is away. Positions are derived from the
          // wordmark box (letters are evenly spaced), so no per-letter layout
          // reads are needed on every frame.
          if (bgEl && baseLetters.length) {
            const letterRect = bgEl.getBoundingClientRect();
            const step = letterRect.width / baseLetters.length;
            const radius = Math.max(step * 1.75, 110);
            const midY = letterRect.top + letterRect.height * 0.5;
            const now = performance.now();

            for (let i = 0; i < baseLetters.length; i++) {
              const cx = letterRect.left + step * (i + 0.5);
              let goalX = 0;
              let goalY = Math.sin(now * 0.0019 + i * 0.62) * 1.8;
              let goalScale = 1;

              if (hasPointer) {
                const dx = pointerX - cx;
                const dy = pointerY - midY;
                const dist = Math.sqrt(dx * dx + dy * dy);
                const raw = Math.max(0, 1 - dist / radius);
                const pull = raw * raw * (3 - 2 * raw);
                goalX = Math.max(-16, Math.min(16, dx * 0.14 * pull));
                goalY += Math.max(-20, Math.min(20, dy * 0.12 * pull));
                goalScale = 1 + pull * 0.05;
              }

              const st = letterState[i];
              st.x += (goalX - st.x) * 0.16;
              st.y += (goalY - st.y) * 0.16;
              st.s += (goalScale - st.s) * 0.16;

              const lx = `${st.x.toFixed(2)}px`;
              const ly = `${st.y.toFixed(2)}px`;
              const ls = st.s.toFixed(3);

              const node = baseLetters[i];
              node.style.setProperty("--lx", lx);
              node.style.setProperty("--ly", ly);
              node.style.setProperty("--ls", ls);

              const lit = litLetters[i];
              if (lit) {
                lit.style.setProperty("--lx", lx);
                lit.style.setProperty("--ly", ly);
                lit.style.setProperty("--ls", ls);
              }
            }
          }

          if (auraRef.current && containerEl) {
            if (hasPointer) {
              const cRect = containerEl.getBoundingClientRect();
              const localX = pointerX - cRect.left;
              const localY = pointerY - cRect.top;
              auraRef.current.style.transform = `translate3d(${localX.toFixed(
                1
              )}px, ${localY.toFixed(1)}px, 0) translate(-50%, -50%)`;
              auraRef.current.style.opacity = "1";
            } else {
              auraRef.current.style.opacity = "0";
            }
          }

          rafId = requestAnimationFrame(tick);
        };

        window.addEventListener("mousemove", onMouseMove, { passive: true });
        document.addEventListener("mouseleave", onMouseLeave);
        rafId = requestAnimationFrame(tick);

        cancelParallax = () => {
          window.removeEventListener("mousemove", onMouseMove);
          document.removeEventListener("mouseleave", onMouseLeave);
          if (rafId) cancelAnimationFrame(rafId);
        };
      }
    }

    return () => {
      ctx.revert();
      if (cancelParallax) cancelParallax();
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener("resize", updateSize);
    };
  }, []);

  return (
    <SwarmSection
      name="hero"
      id="home"
      className="relative min-h-screen w-full flex items-center justify-center overflow-hidden"
    >
      {/* Background Oversized Editorial Typography with AI Design Team Cursor & Mouse Tracking */}
      <div
        ref={containerRef}
        className="hero-bg-typography-container"
        aria-hidden="true"
      >
        <div ref={auraRef} className="hero-bg-cursor-aura" />
        <SwarmBlock
          id="hero-bg-name"
          section="hero"
          wave={0}
          order={0}
          kind="box"
          className="hero-bg-swarm-block"
          build={buildBgTypography}
        >
          <span ref={bgTextRef} className="hero-bg-typography">
            <span className="hero-bg-typography-inner">
              {HERO_LETTERS.map((char, i) => (
                <span className="hero-letter" key={`ink-${i}`}>
                  {char}
                </span>
              ))}
              <span className="hero-bg-caret" aria-hidden="true" />
            </span>
            <span className="hero-bg-typography-lit" aria-hidden="true">
              {HERO_LETTERS.map((char, i) => (
                <span className="hero-letter" key={`lit-${i}`}>
                  {char}
                </span>
              ))}
              <span className="hero-bg-caret" aria-hidden="true" />
            </span>
          </span>
        </SwarmBlock>
      </div>

      {/* Hero portrait — transparent PNG layered IN FRONT of the oversized
          wordmark and behind the headline copy. Above the fold, therefore
          eager + high priority (never lazy), with intrinsic dimensions so the
          box is reserved before the bitmap paints: no layout shift, no jump. */}
      {portraitState !== "failed" && (
        <div className="hero-portrait-layer" aria-hidden="true">
          <SwarmBlock
            id="hero-portrait"
            section="hero"
            wave={1}
            order={2}
            kind="image"
          >
            <img
              ref={attachPortrait}
              data-swarm-target
              className={`hero-portrait${
                portraitState === "cached"
                  ? " is-ready is-instant"
                  : portraitState === "ready"
                  ? " is-ready"
                  : ""
              }`}
              src={HERO_IMAGE}
              alt=""
              width="941"
              height="941"
              fetchPriority="high"
              decoding="async"
              draggable="false"
              onLoad={() =>
                setPortraitState((s) => (s === "loading" ? "ready" : s))
              }
              onError={() => setPortraitState("failed")}
            />
          </SwarmBlock>
        </div>
      )}

      <div
        ref={scrollRef}
        className="absolute bottom-8 left-1/2 -translate-x-1/2 z-10"
      >
        <SwarmBlock
          id="hero-scroll"
          section="hero"
          wave={0}
          order={1}
          kind="svg"
        >
          <div
            ref={scrollInnerRef}
            className="flex flex-col items-center gap-1"
            style={{ color: "var(--ds-blue-light, #64B5F6)" }}
          >
            <svg
              width="24"
              height="36"
              viewBox="0 0 24 36"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="4" y="1" width="16" height="34" rx="8" />
              <circle
                ref={dotRef}
                cx="12"
                cy="10"
                r="2"
                fill="currentColor"
              />
            </svg>
          </div>
        </SwarmBlock>
      </div>
    </SwarmSection>
  );
}