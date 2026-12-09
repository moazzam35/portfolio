/**
 * SwarmProvider.jsx — Core context, block registry, task scheduler,
 * and Viewport-Based AI Cursor Activation Controller.
 *
 * Implements:
 * 1. 12 Multiplayer Design-Team Cursors:
 *    - Full multiplayer team with distinct vibrant colors and attached name pills:
 *      Ava, Kai, Mia, Leo, Zoe, Noa, Ian, Eli, Uma, Rex, Sky, Jax.
 *    - All 12 cursors work in parallel across the active section as a live design team.
 *    - Cursors move on smooth eased paths with natural overshoot and settle.
 *    - Attached name-label pills remain visible on all cursors.
 * 2. Size Badges, Crosshairs & Ruler Guides:
 *    - Live size badges ("320 × 180") and crosshairs at origin during rectangle drags.
 *    - Ruler guide lines animate in from screen edges using transform only.
 *    - Guides fade for ~420ms before deletion and have a 4200ms safety timeout.
 * 3. Logo-Gather Intro:
 *    - On first mount and Replay, cursors gather at logo for ~1300ms.
 *    - Scheduler does nothing during intro and requestSection does not overwrite mode.
 * 4. Speed Multiplier (1x / 2x / 3x):
 *    - Exposes speed and setSpeed via context and sets --swarm-speed CSS variable.
 * 5. Keyboard-only controls:
 *    - Alt+Shift+S (event.code === "KeyS") replays build.
 *    - Esc skips to finished page while build is running.
 * 6. Helper Cursors:
 *    - Cursors with no section of their own (indices 9 and up) pick unclaimed non-section
 *      blocks from the active section using a claimed set and stagger index.
 * 7. Section Isolation & Section 7 Marquee Coordination:
 *    - Strictly schedules blocks for the active section only.
 *    - Section 7 pauses both rows, confirms stationary, draws logos, and resumes.
 */

import {
  useRef,
  useState,
  useEffect,
  useCallback,
  useMemo,
} from "react";
import { createSpringController, clearCursorTarget } from "../../lib/swarm/spring";
import { resetLayoutTemplates } from "../../lib/swarm/layoutTemplates";
import {
  setGlobalSpeedMultiplier,
  getGlobalSpeedMultiplier,
} from "../../lib/swarm/tween";
import {
  INITIAL_CURSORS,
  CURSOR_STATES,
  SECTION_STATES,
  SECTION_THEMES,
  SECTION_NAMES,
  SECTION_TO_CURSOR,
  SWARM_TIMINGS,
} from "../../lib/swarm/constants";
import { SwarmContext } from "./SwarmContext";
import "./agent-swarm.css";

const SECTION_ORDER = [
  "hero",
  "about",
  "marquee",
  "projects",
  "beam",
  "tools",
  "skills",
  "reviews",
  "contact",
];

const normalizeSection = (sec) => {
  if (!sec || sec === "navbar") return "hero";
  return sec;
};

export function SwarmProvider({ children }) {
  const rootRef = useRef(null);
  const runIdRef = useRef(1);
  const [runId, setRunId] = useState(1);

  // ── Speed Multiplier (1x / 2x / 3x) ───────────────────────────────────────
  const [speedMultiplier, setSpeedMultiplierState] = useState(1);

  const setSpeedMultiplier = useCallback((speedVal) => {
    const s = Math.max(1, Math.min(3, Number(speedVal) || 1));
    setSpeedMultiplierState(s);
    setGlobalSpeedMultiplier(s);
    if (typeof document !== "undefined") {
      document.documentElement.style.setProperty("--swarm-speed", `${s}`);
    }
  }, []);

  // Set initial --swarm-speed CSS variable on mount
  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.style.setProperty("--swarm-speed", `${speedMultiplier}`);
    }
  }, [speedMultiplier]);

  // ── prefers-reduced-motion ────────────────────────────────────────────────
  const [reducedMotion, setReducedMotion] = useState(() => {
    if (typeof window === "undefined") return false;
    return !!(
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  });

  // ── responsive cursor budget ──────────────────────────────────────────────
  const [isMobile, setIsMobile] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.innerWidth < SWARM_TIMINGS.mobileBreakpoint;
  });

  const activeCursorCount = isMobile
    ? SWARM_TIMINGS.cursorCountMobile
    : SWARM_TIMINGS.cursorCountDesktop;

  // Cursors allowed to pick up build tasks at the same time.
  // Desktop: 9 of the 12 rendered cursors. Mobile: 6 of the 9 rendered cursors.
  const activeWorkerCount = Math.min(
    activeCursorCount,
    isMobile
      ? SWARM_TIMINGS.workerCountMobile
      : SWARM_TIMINGS.workerCountDesktop
  );

  // ── cursor state (single source of truth for all 12 multiplayer cursors) ──
  const cursorsRef = useRef(null);
  if (cursorsRef.current === null) {
    cursorsRef.current = INITIAL_CURSORS.map((c) => ({
      ...c,
      dom: null,
      labelDom: null,
      _labelActive: false,
    }));
  }

  const registerCursorDom = useCallback((id, domEl, labelEl) => {
    const cursor = cursorsRef.current?.[id];
    if (!cursor) return;
    cursor.dom = domEl;
    cursor.labelDom = labelEl;
  }, []);

  // ── selection rectangles (DOM-driven, React only for create/remove) ───────
  const [activeSelections, setActiveSelections] = useState([]);
  const selectionDomRef = useRef(new Map());
  const selectionTimersRef = useRef(new Map());

  const registerSelectionDom = useCallback((id, el) => {
    if (el) selectionDomRef.current.set(id, el);
    else selectionDomRef.current.delete(id);
  }, []);

  const addSelection = useCallback((selection) => {
    setActiveSelections((prev) => {
      if (prev.some((s) => s.id === selection.id)) return prev;
      return [...prev, selection];
    });
  }, []);

  const updateSelection = useCallback((id, width, height, x, y) => {
    const el = selectionDomRef.current.get(id);
    if (!el) return;
    const w = Math.max(0, width);
    const h = Math.max(0, height);
    el.style.width = `${w}px`;
    el.style.height = `${h}px`;
    if (Number.isFinite(x)) el.style.left = `${x}px`;
    if (Number.isFinite(y)) el.style.top = `${y}px`;

    const badge = el.querySelector(".swarm-selection-size-badge");
    if (badge) {
      badge.textContent = `${Math.round(w)} × ${Math.round(h)}`;
    }
  }, []);

  const settleSelection = useCallback((id) => {
    const el = selectionDomRef.current.get(id);
    if (el) {
      el.classList.remove("swarm-selection-box--dragging");
      el.classList.add("swarm-selection-box--settled");
      const badge = el.querySelector(".swarm-selection-size-badge");
      if (badge) badge.style.display = "none";
      const crosshair = el.querySelector(".swarm-selection-crosshair");
      if (crosshair) crosshair.style.display = "none";
    }
    setActiveSelections((prev) => {
      const index = prev.findIndex((s) => s.id === id);
      if (index === -1) return prev;
      if (prev[index].settled) return prev;
      const next = prev.slice();
      next[index] = { ...next[index], settled: true, isDragging: false };
      return next;
    });
  }, []);

  const removeSelection = useCallback((id) => {
    const timer = selectionTimersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      selectionTimersRef.current.delete(id);
    }
    selectionDomRef.current.delete(id);
    setActiveSelections((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const fadeSelection = useCallback(
    (id) => {
      const el = selectionDomRef.current.get(id);
      if (el) {
        el.classList.add("swarm-selection-box--fading");
        const badge = el.querySelector(".swarm-selection-size-badge");
        if (badge) badge.style.display = "none";
        const crosshair = el.querySelector(".swarm-selection-crosshair");
        if (crosshair) crosshair.style.display = "none";
      }
      setActiveSelections((prev) => {
        const index = prev.findIndex((s) => s.id === id);
        if (index === -1 || prev[index].fading) return prev;
        const next = prev.slice();
        next[index] = { ...next[index], fading: true, isDragging: false };
        return next;
      });

      const existing = selectionTimersRef.current.get(id);
      if (existing) clearTimeout(existing);

      const timer = setTimeout(() => {
        selectionTimersRef.current.delete(id);
        removeSelection(id);
      }, 720 / getGlobalSpeedMultiplier());
      selectionTimersRef.current.set(id, timer);
    },
    [removeSelection]
  );

  const clearSelections = useCallback(() => {
    selectionTimersRef.current.forEach((timer) => clearTimeout(timer));
    selectionTimersRef.current.clear();
    selectionDomRef.current.clear();
    setActiveSelections([]);
  }, []);

  const clearSelectionsForSection = useCallback((sectionName) => {
    setActiveSelections((prev) => {
      const remaining = [];
      for (const sel of prev) {
        const isMatch =
          sel.section === sectionName ||
          sel.id?.startsWith(`section-${sectionName}`) ||
          sel.id?.includes(`-${sectionName}-`);
        if (isMatch) {
          selectionDomRef.current.delete(sel.id);
          const timer = selectionTimersRef.current.get(sel.id);
          if (timer) {
            clearTimeout(timer);
            selectionTimersRef.current.delete(sel.id);
          }
        } else {
          remaining.push(sel);
        }
      }
      return remaining;
    });
  }, []);

  // ── Ruler Guide Lines ─────────────────────────────────────────────────────
  const [activeGuides, setActiveGuides] = useState([]);
  const guideTimersRef = useRef(new Map());
  const guideSafetyTimersRef = useRef(new Map());

  const removeGuide = useCallback((id) => {
    // Clear safety timer if it exists
    const safety = guideSafetyTimersRef.current.get(id);
    if (safety) {
      clearTimeout(safety);
      guideSafetyTimersRef.current.delete(id);
    }

    // Trigger fade in state
    setActiveGuides((prev) =>
      prev.map((g) => (g.id === id ? { ...g, fading: true } : g))
    );

    // After about 420ms, delete the guide
    const existingTimer = guideTimersRef.current.get(id);
    if (existingTimer) clearTimeout(existingTimer);

    const deleteDelay = Math.round(420 / getGlobalSpeedMultiplier());
    const timer = setTimeout(() => {
      setActiveGuides((prev) => prev.filter((g) => g.id !== id));
      guideTimersRef.current.delete(id);
    }, deleteDelay);

    guideTimersRef.current.set(id, timer);
  }, []);

  const addGuide = useCallback(
    (guide) => {
      if (!guide?.id) return;
      setActiveGuides((prev) => {
        if (prev.some((g) => g.id === guide.id)) return prev;
        return [...prev, { ...guide, fading: false }];
      });

      // 4200ms safety timeout so none can leak
      const safetyDelay = Math.round(4200 / getGlobalSpeedMultiplier());
      const safetyTimer = setTimeout(() => {
        guideSafetyTimersRef.current.delete(guide.id);
        removeGuide(guide.id);
      }, safetyDelay);
      guideSafetyTimersRef.current.set(guide.id, safetyTimer);
    },
    [removeGuide]
  );

  const clearGuides = useCallback(() => {
    guideTimersRef.current.forEach((t) => clearTimeout(t));
    guideTimersRef.current.clear();
    guideSafetyTimersRef.current.forEach((t) => clearTimeout(t));
    guideSafetyTimersRef.current.clear();
    setActiveGuides([]);
  }, []);

  const clearGuidesForSection = useCallback((sectionName) => {
    setActiveGuides((prev) =>
      prev.filter((g) => {
        if (g.section === sectionName) {
          const t1 = guideTimersRef.current.get(g.id);
          if (t1) clearTimeout(t1);
          guideTimersRef.current.delete(g.id);
          const t2 = guideSafetyTimersRef.current.get(g.id);
          if (t2) clearTimeout(t2);
          guideSafetyTimersRef.current.delete(g.id);
          return false;
        }
        return true;
      })
    );
  }, []);

  // ── block registry ────────────────────────────────────────────────────────
  const blocksMapRef = useRef(new Map());
  const [revealedBlocks, setRevealedBlocks] = useState(() => new Set());
  const inProgressBlockIdsRef = useRef(new Set());
  const completedBlockIdsRef = useRef(new Set());
  const claimedBlockIdsRef = useRef(new Set());
  const blockRegisteredAtRef = useRef(new Map());

  // ── Section Registration & Active Section Controller ──────────────────────
  const registeredSectionsRef = useRef(new Map());
  const pausedAnimationsRef = useRef(new Map());
  const activeSectionRef = useRef("hero");
  const [activeSection, setActiveSectionState] = useState("hero");
  // Set once checkActiveSection exists; completing a section has to re-run the
  // scroll controller so the next visible section (e.g. Contact at the very
  // bottom of the page, where no further scroll event ever fires) can be built.
  const checkActiveSectionRef = useRef(null);

  // ── Requirement 1: Freeze looping CSS animations while building ───────────
  const freezeSectionAnimations = useCallback(
    (sectionName) => {
      if (reducedMotion || !sectionName) return;
      if (pausedAnimationsRef.current.has(sectionName)) return;

      const sectionEl = registeredSectionsRef.current.get(sectionName);
      if (!sectionEl || !sectionEl.isConnected) return;
      if (typeof sectionEl.getAnimations !== "function") return;

      try {
        const anims = sectionEl.getAnimations({ subtree: true });
        if (!anims || !anims.length) return;

        const paused = [];
        anims.forEach((anim) => {
          try {
            // Pause exactly where the row is: snapping it back to its 0% keyframe
            // moved every card the visitor was looking at.
            anim.pause();
            paused.push(anim);
          } catch (err) {
            void err;
          }
        });

        if (paused.length > 0) {
          pausedAnimationsRef.current.set(sectionName, paused);
        }
      } catch (err) {
        void err;
      }
    },
    [reducedMotion]
  );

  const resumeSectionAnimations = useCallback((sectionName) => {
    if (!sectionName) return;
    const anims = pausedAnimationsRef.current.get(sectionName);
    if (anims) {
      anims.forEach((anim) => {
        try {
          anim.play();
        } catch (err) {
          void err;
        }
      });
      pausedAnimationsRef.current.delete(sectionName);
    }
  }, []);

  const resumeAllAnimations = useCallback(() => {
    pausedAnimationsRef.current.forEach((anims) => {
      anims.forEach((anim) => {
        try {
          anim.play();
        } catch (err) {
          void err;
        }
      });
    });
    pausedAnimationsRef.current.clear();
  }, []);

  const [sectionStates, setSectionStates] = useState(() => {
    const initial = {};
    SECTION_NAMES.forEach((name) => {
      initial[name] = SECTION_STATES.WAITING;
    });
    initial["hero"] = SECTION_STATES.ACTIVE;
    initial["navbar"] = SECTION_STATES.ACTIVE;
    return initial;
  });

  const sectionStatesRef = useRef(sectionStates);
  sectionStatesRef.current = sectionStates;

  const updateSectionState = useCallback((sectionName, nextState) => {
    setSectionStates((prev) => {
      if (prev[sectionName] === nextState) return prev;
      return { ...prev, [sectionName]: nextState };
    });
  }, []);

  // ── global swarm mode ('logo-gather' | 'building' | 'idle') ───────────────
  const swarmModeRef = useRef("logo-gather");
  const [swarmMode, setSwarmModeState] = useState("logo-gather");
  const introActiveRef = useRef(true);
  const [buildLocked, setBuildLocked] = useState(false);

  const setSwarmMode = useCallback((mode) => {
    if (swarmModeRef.current === mode) return;
    swarmModeRef.current = mode;
    setSwarmModeState(mode);
  }, []);

  // ── background theme ──────────────────────────────────────────────────────
  const [currentTheme, setCurrentTheme] = useState(SECTION_THEMES.hero);

  // When the visitor takes over an interactive section (the project carousel),
  // let the design-team cursors step aside instead of flocking over the card.
  const [overlayDismissed, setOverlayDismissed] = useState(false);
  useEffect(() => {
    setOverlayDismissed(false);
  }, [activeSection]);

  const getRunId = useCallback(() => runIdRef.current, []);

  const guardRun = useCallback(
    (currentRun) => () => (runIdRef.current === currentRun ? currentRun : -1),
    []
  );

  // ── reveal bookkeeping ────────────────────────────────────────────────────
  const markBlockRevealed = useCallback((blockId) => {
    setRevealedBlocks((prev) => {
      if (prev.has(blockId)) return prev;
      const next = new Set(prev);
      next.add(blockId);
      return next;
    });
  }, []);

  // ── scheduler primitives ──────────────────────────────────────────────────
  const tickQueuedRef = useRef(false);
  const retryTimerRef = useRef(null);
  const scheduleTickRef = useRef(() => {});

  const queueTick = useCallback(() => {
    if (tickQueuedRef.current) return;
    tickQueuedRef.current = true;
    requestAnimationFrame(() => {
      tickQueuedRef.current = false;
      scheduleTickRef.current?.();
    });
  }, []);

  const cancelRetry = useCallback(() => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  const releaseHold = useCallback((cursor) => {
    if (!cursor) return;
    cursor.holdEl = null;
    cursor.holdSection = null;
    cursor.holdSince = 0;
    if (cursor.state === CURSOR_STATES.HOLDING) {
      cursor.state = CURSOR_STATES.IDLE;
    }
  }, []);

  const holdCursor = useCallback((cursor, sectionName) => {
    if (!cursor) return;
    const el = registeredSectionsRef.current.get(sectionName);
    cursor.state = CURSOR_STATES.HOLDING;
    cursor.activeBlockId = null;
    cursor.holdSection = sectionName;
    cursor.holdEl = el || null;
    cursor.holdSince = performance.now();
    cursor.labelVisible = true;
    clearCursorTarget(cursor);
  }, []);

  const sectionBlocks = useCallback((sectionName) => {
    const blocks = [];
    for (const block of blocksMapRef.current.values()) {
      if (block.section === sectionName) blocks.push(block);
    }
    return blocks;
  }, []);

  // ── Clean Section Completion (Handles Normal & Skipped Completions) ────────
  const completeSectionCleanly = useCallback(
    (sectionName) => {
      if (!sectionName) return;

      // 1. Mark section state as COMPLETED
      sectionStatesRef.current[sectionName] = SECTION_STATES.COMPLETED;
      updateSectionState(sectionName, SECTION_STATES.COMPLETED);

      // 2. Mark all registered blocks for this section as completed and revealed
      const blocks = sectionBlocks(sectionName);
      blocks.forEach((block) => {
        completedBlockIdsRef.current.add(block.id);
        inProgressBlockIdsRef.current.delete(block.id);
        claimedBlockIdsRef.current.delete(block.id);
        markBlockRevealed(block.id);

        const el = block.getEl ? block.getEl() : null;
        if (el) {
          el.style.opacity = "1";
          el.classList.add("swarm-block--revealed");
          const caret = el.querySelector(".swarm-caret");
          if (caret) caret.style.display = "none";
        }
      });

      // 3. Cleanly cancel any cursor tasks currently executing on this section
      cursorsRef.current?.forEach((cursor) => {
        if (cursor.activeBlockId) {
          const block = blocksMapRef.current.get(cursor.activeBlockId);
          if (block && block.section === sectionName) {
            if (cursor.taskToken) {
              cursor.taskToken.cancelled = true;
              cursor.taskToken.cancelledByScroll = true;
              cursor.taskToken = null;
            }
            cursor.state = CURSOR_STATES.IDLE;
            cursor.activeBlockId = null;
            cursor.startDelay = 0;
            clearCursorTarget(cursor);
          }
        }
        if (cursor.holdSection === sectionName) {
          cursor.holdEl = null;
          cursor.holdSection = null;
          cursor.holdSince = 0;
          if (cursor.state === CURSOR_STATES.HOLDING) {
            cursor.state = CURSOR_STATES.IDLE;
          }
        }
      });

      // 4. Clean up selections and guides for this section
      clearSelectionsForSection(sectionName);
      clearGuidesForSection(sectionName);

      // Requirement 1: Resume running CSS animations once section is COMPLETED
      resumeSectionAnimations(sectionName);
      setBuildLocked(false);

      // 5. Section 7 specific completion notification
      if (sectionName === "tools" || sectionName === "skills") {
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("swarm:section7:complete"));
        }
      }

      // 6. Hand the build over to the next visible section. Deferred a frame so
      // the transition that triggered this completion has already settled.
      if (typeof window !== "undefined") {
        requestAnimationFrame(() => checkActiveSectionRef.current?.());
      }
    },
    [
      sectionBlocks,
      updateSectionState,
      markBlockRevealed,
      clearSelectionsForSection,
      clearGuidesForSection,
      resumeSectionAnimations,
    ]
  );

  // ── Visitor takeover ──────────────────────────────────────────────────────
  // Finish a section's stable chrome and get the agent overlay out of the way.
  // Used by interactive sections (projects) where the visitor's own navigation
  // should own the interaction, not compete with the cursor team.
  const takeOverSection = useCallback(
    (sectionName) => {
      if (!sectionName) return;
      completeSectionCleanly(sectionName);
      clearSelections();
      clearGuides();
      setOverlayDismissed(true);
    },
    [completeSectionCleanly, clearSelections, clearGuides]
  );

  const checkSectionComplete = useCallback(
    (sectionName, currentRun) => {
      if (getRunId() !== currentRun) return;

      const blocks = sectionBlocks(sectionName);
      if (!blocks.length) return;

      const parent = blocks.find((b) => b.kind === "section");
      if (parent && !completedBlockIdsRef.current.has(parent.id)) return;

      for (const block of blocks) {
        if (!completedBlockIdsRef.current.has(block.id)) return;
        if (inProgressBlockIdsRef.current.has(block.id)) return;
      }

      completeSectionCleanly(sectionName);
    },
    [getRunId, sectionBlocks, completeSectionCleanly]
  );

  // ── Run one task on a design agent ────────────────────────────────────────
  const startTask = useCallback(
    (cursor, block, index, currentRun) => {
      const blockId = block.id;
      inProgressBlockIdsRef.current.add(blockId);

      // Freeze looping animations for this section before work starts
      freezeSectionAnimations(block.section);
      setBuildLocked(true);

      const token = { cancelled: false };
      cursor.taskToken = token;
      cursor.state = CURSOR_STATES.MOVING;
      cursor.activeBlockId = blockId;
      cursor.labelVisible = true;
      cursor.startDelay = (index * SWARM_TIMINGS.taskStaggerMs) / getGlobalSpeedMultiplier();
      clearCursorTarget(cursor);

      const isActive = () =>
        token.cancelled === false && runIdRef.current === currentRun;
      const guardedRunId = () => (isActive() ? currentRun : -1);

      const revealFallback = () => {
        const el = block.getEl ? block.getEl() : null;
        if (el) {
          el.style.opacity = "1";
          el.classList.add("swarm-block--revealed");
        }
        markBlockRevealed(blockId);
      };

      // Requirement 5: Task limit for this section is raised to 30 seconds
      const isSkills = block.section === "skills" || block.section === "tools";
      const baseTimeout = isSkills
        ? (SWARM_TIMINGS.taskTimeoutSkillsMs || 30000)
        : (SWARM_TIMINGS.taskTimeoutMs || 12000);
      const timeoutMs = baseTimeout / getGlobalSpeedMultiplier();

      let hasExtendedWatchdog = false;
      let watchdogTimer = null;

      const armWatchdog = () => {
        watchdogTimer = setTimeout(() => {
          if (runIdRef.current !== currentRun) return;
          if (!inProgressBlockIdsRef.current.has(blockId)) return;

          // Check if block element is currently on-screen
          const el = block.getEl ? block.getEl() : null;
          let isOnScreen = false;
          if (el && el.isConnected) {
            const r = el.getBoundingClientRect();
            isOnScreen =
              r.bottom > 0 &&
              r.top < window.innerHeight &&
              r.right > 0 &&
              r.left < window.innerWidth;
          }

          // Requirement 5: A watchdog timeout must never silently mark an on-screen block as built.
          // It may only extend the wait once.
          if (isOnScreen && !hasExtendedWatchdog) {
            hasExtendedWatchdog = true;
            armWatchdog();
            return;
          }

          token.cancelled = true;
          inProgressBlockIdsRef.current.delete(blockId);
          claimedBlockIdsRef.current.delete(blockId);
          completedBlockIdsRef.current.add(blockId);
          revealFallback();

          if (cursor.taskToken === token) {
            cursor.taskToken = null;
            cursor.state = CURSOR_STATES.IDLE;
            cursor.activeBlockId = null;
            cursor.startDelay = 0;
            clearCursorTarget(cursor);
          }

          checkSectionComplete(block.section, currentRun);
          queueTick();
        }, timeoutMs);
      };

      armWatchdog();

      (async () => {
        try {
          if (typeof block.build === "function") {
            await block.build(
              cursor,
              rootRef.current,
              guardedRunId,
              currentRun,
              () => {}
            );
          } else {
            revealFallback();
          }
        } catch {
          revealFallback();
        } finally {
          if (watchdogTimer) clearTimeout(watchdogTimer);
          token.cancelled = true;

          const ownsCursor = cursor.taskToken === token;

          if (runIdRef.current === currentRun) {
            inProgressBlockIdsRef.current.delete(blockId);
            claimedBlockIdsRef.current.delete(blockId);

            if (!token.cancelledByScroll) {
              completedBlockIdsRef.current.add(blockId);
              markBlockRevealed(blockId);

              if (ownsCursor) {
                cursor.taskToken = null;
                cursor.startDelay = 0;

                if (block.kind === "section") {
                  holdCursor(cursor, block.section);
                  updateSectionState(block.section, SECTION_STATES.CONSTRUCTED);
                } else {
                  cursor.state = CURSOR_STATES.IDLE;
                  cursor.activeBlockId = null;
                }
              }

              checkSectionComplete(block.section, currentRun);
              queueTick();
            } else {
              if (ownsCursor) {
                cursor.taskToken = null;
                cursor.state = CURSOR_STATES.IDLE;
                cursor.activeBlockId = null;
                cursor.startDelay = 0;
                clearCursorTarget(cursor);
              }
            }
          } else {
            inProgressBlockIdsRef.current.delete(blockId);
            claimedBlockIdsRef.current.delete(blockId);
            if (ownsCursor) {
              cursor.taskToken = null;
              cursor.state = CURSOR_STATES.IDLE;
              cursor.activeBlockId = null;
              cursor.startDelay = 0;
              cursor.holdEl = null;
              cursor.holdSection = null;
              cursor.holdSince = 0;
              clearCursorTarget(cursor);
            }
          }
        }
      })();
    },
    [
      checkSectionComplete,
      holdCursor,
      markBlockRevealed,
      queueTick,
      updateSectionState,
      freezeSectionAnimations,
    ]
  );

  // ── Scheduler: Multi-Agent Parallel Task Execution on Active Section ───────
  const runScheduler = useCallback(() => {
    if (reducedMotion) return;
    if (introActiveRef.current) return; // Do nothing during logo-gather intro
    const currentRun = runIdRef.current;
    if (getRunId() !== currentRun) return;

    const activeSec = activeSectionRef.current;
    if (!activeSec) return;

    const isHome = activeSec === "hero" || activeSec === "navbar";

    // If section is already completed, do not run any further animations on it.
    // Freezing happens in startTask, right before a cursor takes a block: doing
    // it here froze the tools marquees of an already-finished section and nothing
    // ever resumed them.
    if (sectionStatesRef.current[activeSec] === SECTION_STATES.COMPLETED) {
      if (!isHome || sectionStatesRef.current["navbar"] === SECTION_STATES.COMPLETED) {
        return;
      }
    }

    // Requirement 6: Children of a later section may not start until every child of the section above it has been started or completed.
    // The navbar is the exception.
    const normActive = normalizeSection(activeSec);
    const activeOrderIdx = SECTION_ORDER.indexOf(normActive);
    if (activeOrderIdx > 0 && !isHome) {
      for (let s = 0; s < activeOrderIdx; s++) {
        const prevSec = SECTION_ORDER[s];
        if (prevSec === "navbar") continue;
        if (sectionStatesRef.current[prevSec] !== SECTION_STATES.COMPLETED) {
          const prevBlocks = sectionBlocks(prevSec);
          const hasUnfinishedChild = prevBlocks.some(
            (b) =>
              b.kind !== "section" &&
              !completedBlockIdsRef.current.has(b.id) &&
              !inProgressBlockIdsRef.current.has(b.id)
          );
          if (hasUnfinishedChild) {
            // Prior section still has unstarted children; do not start later section children
            return;
          }
        }
      }
    }

    const cursors = cursorsRef.current;
    if (!cursors) return;

    // Get blocks strictly belonging to the active visible section (or navbar at Home)
    const blocks = [];
    for (const block of blocksMapRef.current.values()) {
      if (block.section === activeSec || (isHome && block.section === "navbar")) {
        blocks.push(block);
      }
    }
    if (!blocks.length) return;

    const completed = completedBlockIdsRef.current;
    const inProgress = inProgressBlockIdsRef.current;
    const claimed = claimedBlockIdsRef.current;

    const parent = blocks.find((b) => b.kind === "section" && b.section === activeSec);
    const parentDone = parent ? completed.has(parent.id) : true;

    const candidates = [];
    for (const block of blocks) {
      if (completed.has(block.id) || inProgress.has(block.id)) continue;

      // Container before children
      if (block.wave > -1 && !parentDone && block.section === activeSec) continue;

      // Wave gating
      let blocked = false;
      for (const other of blocks) {
        if (other.section !== block.section) continue;
        if (other.id === block.id || other.wave >= block.wave) continue;
        if (!completed.has(other.id) && !inProgress.has(other.id)) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      candidates.push(block);
    }

    if (!candidates.length) {
      if (inProgress.size === 0) {
        checkSectionComplete(activeSec, currentRun);
        if (isHome) checkSectionComplete("navbar", currentRun);
      }
      return;
    }

    // Sort by wave then order
    candidates.sort((a, b) => {
      if (a.wave !== b.wave) return a.wave - b.wave;
      return a.order - b.order;
    });

    // Only cursors inside the builder budget may take work (9 desktop / 6 mobile)
    const workerCount = Math.min(activeWorkerCount, cursors.length);
    const busy = new Set();
    let staggerIndex = 0;

    const canWork = (idx) => {
      const cursor = cursors[idx];
      if (!cursor || busy.has(idx)) return false;
      return (
        cursor.state === CURSOR_STATES.IDLE ||
        cursor.state === CURSOR_STATES.RETURNING ||
        cursor.state === CURSOR_STATES.HOLDING
      );
    };

    const nextCandidate = (predicate) =>
      candidates.find((c) => !claimed.has(c.id) && (!predicate || predicate(c)));

    const dispatch = (idx, block) => {
      const cursor = cursors[idx];
      if (!block || claimed.has(block.id) || !canWork(idx)) return false;
      claimed.add(block.id);
      if (cursor.state === CURSOR_STATES.HOLDING) releaseHold(cursor);
      setSwarmMode("building");
      startTask(cursor, block, staggerIndex++, currentRun);
      busy.add(idx);
      return true;
    };

    // ── 1. Section Lead picks first ──────────────────────────────────────────
    // Ava (0) leads the navbar, Kai (1) leads the hero, every other section is
    // led by its own cursor. The lead always draws that section's container.
    if (isHome) {
      dispatch(0, nextCandidate((c) => c.section === "navbar"));
      dispatch(1, nextCandidate((c) => c.section === "hero"));
    } else {
      const assignedIdx = SECTION_TO_CURSOR[activeSec];
      if (assignedIdx !== undefined) dispatch(assignedIdx, nextCandidate());
    }

    // ── 2. Every remaining builder cursor takes the next free block ──────────
    // All idle cursors build in parallel, one block each per tick, up to the
    // budget (9 desktop / 6 mobile, counting the lead).
    for (let idx = 0; idx < cursors.length; idx++) {
      if (busy.size >= workerCount) break;
      if (!canWork(idx)) continue;
      const candidate = nextCandidate();
      if (!candidate) break;
      dispatch(idx, candidate);
    }
  }, [
    reducedMotion,
    getRunId,
    activeWorkerCount,
    setSwarmMode,
    checkSectionComplete,
    startTask,
    releaseHold,
    sectionBlocks,
  ]);

  scheduleTickRef.current = runScheduler;

  // ── Requirement 6: Build in Page Order (Top Offset) ───────────────────────
  const computeActiveSection = useCallback(() => {
    if (typeof window === "undefined") return null;
    const sections = registeredSectionsRef.current;
    if (!sections || sections.size === 0) return null;

    const vh = window.innerHeight;
    const scrollY = window.scrollY || window.pageYOffset || 0;

    // Top of page: hero view
    if (scrollY <= 80) {
      return "hero";
    }

    const qualifying = [];

    for (const [name, el] of sections.entries()) {
      if (!el || !el.isConnected) continue;
      if (name === "navbar") continue;

      const rect = el.getBoundingClientRect();
      if (rect.height <= 0) continue;

      const visibleTop = Math.max(0, rect.top);
      const visibleBottom = Math.min(vh, rect.bottom);
      const visibleHeight = Math.max(0, visibleBottom - visibleTop);

      if (visibleHeight <= 0) continue;

      const pageTop = rect.top + scrollY;

      // Section qualification criteria:
      // A section qualifies only if it has meaningful focus in the viewport:
      // 1. It covers the center line of the viewport (dominant section), OR
      // 2. It occupies a substantial visible portion (at least 35% of vh or 40% of its own height)
      //    AND its top is comfortably inside the viewport (rect.top <= vh * 0.65) so it is not just peeking at the bottom edge.
      const coversCenter = rect.top <= vh * 0.5 && rect.bottom >= vh * 0.5;
      const substantialInView =
        visibleHeight >= Math.min(vh * 0.35, rect.height * 0.4) &&
        rect.top <= vh * 0.65 &&
        rect.bottom >= vh * 0.35;

      if (coversCenter || substantialInView) {
        qualifying.push({
          name,
          pageTop,
          visibleHeight,
          completed: sectionStatesRef.current[name] === SECTION_STATES.COMPLETED,
        });
      }
    }

    if (!qualifying.length) return null;

    // "Order active sections by top offset (smallest first), not by distance from the viewport center."
    qualifying.sort((a, b) => a.pageTop - b.pageTop);

    // Pick first uncompleted section in page order that is visible
    for (const sec of qualifying) {
      if (!sec.completed) {
        return sec.name;
      }
    }

    return qualifying[0].name;
  }, []);

  // ── Transition Active Section: Smart Scroll & Skipped Section Handling ────
  const transitionToActiveSection = useCallback(
    (rawNewActive) => {
      const newActive = rawNewActive;
      const prevActive = activeSectionRef.current;
      if (prevActive === newActive) return;

      const normPrev = normalizeSection(prevActive);
      const normNew = normalizeSection(newActive);

      // Transition between navbar and hero (both at top of page) stays in home
      if (normPrev === normNew) {
        activeSectionRef.current = newActive;
        setActiveSectionState(newActive);
        queueTick();
        return;
      }

      const prevIdx = SECTION_ORDER.indexOf(normPrev);
      const newIdx = SECTION_ORDER.indexOf(normNew);

      // 1. Detect scrolling direction and handle skipped sections
      if (newIdx !== -1) {
        if (prevIdx !== -1 && newIdx > prevIdx) {
          // Scrolling DOWNWARD:
          // User scrolled past prevActive: mark prevActive completed cleanly
          if (normPrev) {
            completeSectionCleanly(normPrev);
            if (normPrev === "hero") {
              completeSectionCleanly("navbar");
            }
          }
          // All intermediate sections between prevIdx and newIdx were SKIPPED:
          // Mark every skipped section as COMPLETED immediately
          for (let i = prevIdx + 1; i < newIdx; i++) {
            const skippedSec = SECTION_ORDER[i];
            if (sectionStatesRef.current[skippedSec] !== SECTION_STATES.COMPLETED) {
              completeSectionCleanly(skippedSec);
            }
          }
        } else if (prevIdx !== -1 && newIdx < prevIdx) {
          // Scrolling UPWARD:
          // Cleanly cancel and complete prevActive so no half-built DOM remains
          if (normPrev) {
            completeSectionCleanly(normPrev);
          }
          // Any intermediate uncompleted sections skipped upward:
          for (let i = prevIdx - 1; i > newIdx; i--) {
            const skippedSec = SECTION_ORDER[i];
            if (sectionStatesRef.current[skippedSec] !== SECTION_STATES.COMPLETED) {
              completeSectionCleanly(skippedSec);
            }
          }
        } else if (prevIdx === -1 && newIdx > 0) {
          // Direct landing on a deeper section:
          completeSectionCleanly("navbar");
          for (let i = 0; i < newIdx; i++) {
            const skippedSec = SECTION_ORDER[i];
            if (sectionStatesRef.current[skippedSec] !== SECTION_STATES.COMPLETED) {
              completeSectionCleanly(skippedSec);
            }
          }
        }
      } else if (normPrev) {
        completeSectionCleanly(normPrev);
      }

      // 2. Activate newActive
      activeSectionRef.current = newActive;
      setActiveSectionState(newActive);

      if (newActive) {
        if (sectionStatesRef.current[newActive] !== SECTION_STATES.COMPLETED) {
          updateSectionState(newActive, SECTION_STATES.ACTIVE);
        }

        if (SECTION_THEMES[newActive]) {
          setCurrentTheme(SECTION_THEMES[newActive]);
        }

        queueTick();
      }
    },
    [completeSectionCleanly, updateSectionState, queueTick]
  );

  const checkActiveSection = useCallback(() => {
    if (reducedMotion) return;
    const newActive = computeActiveSection();
    if (!newActive || newActive === activeSectionRef.current) return;
    transitionToActiveSection(newActive);
  }, [reducedMotion, computeActiveSection, transitionToActiveSection]);

  checkActiveSectionRef.current = checkActiveSection;

  const registerSection = useCallback(
    (sectionName, sectionEl) => {
      if (!sectionName || !sectionEl) return;
      registeredSectionsRef.current.set(sectionName, sectionEl);
      checkActiveSection();
    },
    [checkActiveSection]
  );

  const unregisterSection = useCallback((sectionName) => {
    registeredSectionsRef.current.delete(sectionName);
  }, []);

  const requestSection = useCallback(
    (sectionName, sectionEl) => {
      if (reducedMotion || !sectionName) return;
      if (sectionEl) {
        registeredSectionsRef.current.set(sectionName, sectionEl);
      }
      if (introActiveRef.current) return; // Do not overwrite mode during intro
      checkActiveSection();
    },
    [reducedMotion, checkActiveSection]
  );

  const isSectionCompleted = useCallback(
    (sectionName) =>
      sectionStatesRef.current[sectionName] === SECTION_STATES.COMPLETED,
    []
  );

  // ── Block registration APIs ───────────────────────────────────────────────
  const registerBlock = useCallback(
    (blockData) => {
      if (!blockData?.id) return;
      const isFirstRegistration = !blocksMapRef.current.has(blockData.id);
      blocksMapRef.current.set(blockData.id, blockData);
      if (!blockRegisteredAtRef.current.has(blockData.id)) {
        blockRegisteredAtRef.current.set(blockData.id, performance.now());
      }

      if (
        sectionStatesRef.current[blockData.section] === SECTION_STATES.COMPLETED
      ) {
        // A brand-new block in a finished section (e.g. a review that was just
        // submitted): reopen the section so the design team can build it live
        // instead of snapping it in fully formed.
        const isLateBlock =
          isFirstRegistration &&
          !completedBlockIdsRef.current.has(blockData.id) &&
          !inProgressBlockIdsRef.current.has(blockData.id);

        // Build late blocks live — but only when they were actually hidden and
        // need constructing. Blocks that opt into `initialVisible` are already
        // on screen (e.g. the project card content that mounts when a slide
        // becomes active); reopening the finished section for those sent the
        // cursors back to redraw visible content over and over.
        if (isLateBlock && !reducedMotion && !blockData.initialVisible) {
          sectionStatesRef.current[blockData.section] = SECTION_STATES.BUILDING;
          updateSectionState(blockData.section, SECTION_STATES.BUILDING);
        } else {
          completedBlockIdsRef.current.add(blockData.id);
          markBlockRevealed(blockData.id);
          const el = blockData.getEl ? blockData.getEl() : null;
          if (el) {
            el.style.opacity = "1";
            el.classList.add("swarm-block--revealed");
          }
        }
      }

      queueTick();
    },
    [markBlockRevealed, queueTick, reducedMotion, updateSectionState]
  );

  const unregisterBlock = useCallback((blockId) => {
    blocksMapRef.current.delete(blockId);
    inProgressBlockIdsRef.current.delete(blockId);
    claimedBlockIdsRef.current.delete(blockId);
    blockRegisteredAtRef.current.delete(blockId);

    // A block can disappear mid-build (a modal closing with its fields), so
    // release whichever cursor was still working on it.
    cursorsRef.current?.forEach((cursor) => {
      if (cursor.activeBlockId !== blockId) return;
      if (cursor.taskToken) {
        cursor.taskToken.cancelled = true;
        cursor.taskToken = null;
      }
      cursor.state = CURSOR_STATES.IDLE;
      cursor.activeBlockId = null;
      cursor.startDelay = 0;
      clearCursorTarget(cursor);
    });
  }, []);

  // ── Logo-Gather Intro on First Mount ──────────────────────────────────────
  useEffect(() => {
    if (reducedMotion) {
      introActiveRef.current = false;
      setSwarmMode("building");
      setBuildLocked(false);
      return;
    }

    introActiveRef.current = true;
    setSwarmMode("logo-gather");
    setBuildLocked(true);

    const introDuration = Math.round(1300 / getGlobalSpeedMultiplier());
    const timer = setTimeout(() => {
      introActiveRef.current = false;
      setSwarmMode("building");
      queueTick();
    }, introDuration);

    return () => clearTimeout(timer);
  }, [reducedMotion, setSwarmMode, queueTick]);

  // ── Spring controller lifecycle ───────────────────────────────────────────
  useEffect(() => {
    if (reducedMotion) return;

    const controller = createSpringController({
      rootRef,
      cursorsRef,
      getActiveCount: () => activeCursorCount,
      getSwarmMode: () => swarmModeRef.current,
      getRunId,
      runId: runIdRef.current,
    });

    return () => controller.destroy();
  }, [reducedMotion, activeCursorCount, getRunId, runId]);

  // ── Theme CSS variables ───────────────────────────────────────────────────
  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.style.setProperty("--swarm-bg", currentTheme.bg);
    document.documentElement.style.setProperty(
      "--swarm-accent",
      currentTheme.accent
    );
  }, [currentTheme]);

  // ── Viewport listeners ────────────────────────────────────────────────────
  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < SWARM_TIMINGS.mobileBreakpoint);
      checkActiveSection();
      queueTick();
    };
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const handleMotionChange = (event) => setReducedMotion(event.matches);

    window.addEventListener("resize", handleResize);
    mediaQuery.addEventListener("change", handleMotionChange);
    return () => {
      window.removeEventListener("resize", handleResize);
      mediaQuery.removeEventListener("change", handleMotionChange);
    };
  }, [checkActiveSection, queueTick]);

  useEffect(() => {
    if (reducedMotion) return;

    let ticking = false;
    const handleScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        checkActiveSection();
      });
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();

    return () => window.removeEventListener("scroll", handleScroll);
  }, [reducedMotion, checkActiveSection]);

  // ── GO LIVE (Exits build mode & reveals pristine original page) ───────────
  const goLive = useCallback(() => {
    const completeStates = {};
    SECTION_NAMES.forEach((name) => {
      completeStates[name] = SECTION_STATES.COMPLETED;
    });
    setSectionStates(completeStates);
    sectionStatesRef.current = completeStates;

    const allIds = new Set();
    blocksMapRef.current.forEach((block, id) => {
      allIds.add(id);
      completedBlockIdsRef.current.add(id);
      const el = block.getEl ? block.getEl() : null;
      if (el) {
        el.style.opacity = "1";
        el.classList.add("swarm-block--revealed");
        const caret = el.querySelector(".swarm-caret");
        if (caret) caret.style.display = "none";
      }
    });
    setRevealedBlocks(allIds);

    clearSelections();
    clearGuides();
    resumeAllAnimations();
    setBuildLocked(false);
    inProgressBlockIdsRef.current.clear();
    claimedBlockIdsRef.current.clear();

    cursorsRef.current?.forEach((cursor) => {
      cursor.state = CURSOR_STATES.IDLE;
      cursor.activeBlockId = null;
      cursor.labelVisible = true;
      cursor._labelActive = false;
      cursor.holdEl = null;
      cursor.holdSection = null;
      cursor.taskToken = { cancelled: true };
      clearCursorTarget(cursor);
    });

    setSwarmMode("idle");
  }, [clearSelections, clearGuides, setSwarmMode, resumeAllAnimations]);

  // ── REPLAY (Restarts multiplayer build animation) ─────────────────────────
  const replay = useCallback(() => {
    runIdRef.current += 1;
    const newRunId = runIdRef.current;
    setRunId(newRunId);

    cancelRetry();
    completedBlockIdsRef.current.clear();
    inProgressBlockIdsRef.current.clear();
    claimedBlockIdsRef.current.clear();
    blockRegisteredAtRef.current.clear();
    clearSelections();
    clearGuides();
    resumeAllAnimations();

    cursorsRef.current?.forEach((cursor) => {
      cursor.state = CURSOR_STATES.IDLE;
      cursor.activeBlockId = null;
      cursor.labelVisible = true;
      cursor._labelActive = false;
      cursor.vx = 0;
      cursor.vy = 0;
      cursor.holdEl = null;
      cursor.holdSection = null;
      cursor.holdSince = 0;
      cursor.startDelay = 0;
      cursor.taskToken = { cancelled: true };
      clearCursorTarget(cursor);
    });

    introActiveRef.current = true;
    setSwarmMode("logo-gather");
    setBuildLocked(true);

    const resetStates = {};
    SECTION_NAMES.forEach((name) => {
      resetStates[name] = SECTION_STATES.WAITING;
    });
    resetStates["hero"] = SECTION_STATES.ACTIVE;
    resetStates["navbar"] = SECTION_STATES.ACTIVE;
    setSectionStates(resetStates);
    sectionStatesRef.current = resetStates;
    setRevealedBlocks(new Set());

    setCurrentTheme(SECTION_THEMES.hero);
    if (typeof document !== "undefined") {
      document.documentElement.style.setProperty(
        "--swarm-bg",
        SECTION_THEMES.hero.bg
      );
      document.documentElement.style.setProperty(
        "--swarm-accent",
        SECTION_THEMES.hero.accent
      );
    }

    blocksMapRef.current.forEach((block) => {
      if (block.reset) block.reset();
    });

    resetLayoutTemplates();

    window.scrollTo({ top: 0, behavior: "smooth" });

    window.dispatchEvent(
      new CustomEvent("swarm:replay", { detail: { runId: newRunId } })
    );

    const introDuration = Math.round(1300 / getGlobalSpeedMultiplier());
    setTimeout(() => {
      if (runIdRef.current !== newRunId) return;
      introActiveRef.current = false;
      setSwarmMode("building");
      transitionToActiveSection("hero");
    }, introDuration);
  }, [
    clearSelections,
    clearGuides,
    setSwarmMode,
    cancelRetry,
    transitionToActiveSection,
    resumeAllAnimations,
  ]);

  // ── Keyboard only: Alt+Shift+S (KeyS) replays, Esc skips to finished page ──
  useEffect(() => {
    if (reducedMotion) return;

    const handleKeyDown = (e) => {
      if (e.altKey && e.shiftKey && e.code === "KeyS") {
        e.preventDefault();
        replay();
      } else if (e.code === "Escape" || e.key === "Escape") {
        const isBuilding =
          swarmModeRef.current === "building" ||
          swarmModeRef.current === "logo-gather" ||
          Object.values(sectionStatesRef.current).some(
            (st) => st !== SECTION_STATES.COMPLETED
          );
        if (isBuilding) {
          e.preventDefault();
          goLive();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [reducedMotion, replay, goLive]);

  // Cleanup all timers on unmount
  useEffect(() => {
    const gTimers = guideTimersRef.current;
    const sTimers = guideSafetyTimersRef.current;
    const selTimers = selectionTimersRef.current;
    return () => {
      gTimers.forEach((t) => clearTimeout(t));
      gTimers.clear();
      sTimers.forEach((t) => clearTimeout(t));
      sTimers.clear();
      selTimers.forEach((t) => clearTimeout(t));
      selTimers.clear();
      resumeAllAnimations();
    };
  }, [resumeAllAnimations]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    if (buildLocked && !reducedMotion) {
      root.classList.add("swarm-building");
    } else {
      root.classList.remove("swarm-building");
    }
  }, [buildLocked, reducedMotion]);

  useEffect(() => {
    const root = rootRef.current;
    return () => {
      if (root) root.classList.remove("swarm-building");
    };
  }, []);

  const isBlockRevealed = useCallback(
    (id) => reducedMotion || revealedBlocks.has(id),
    [reducedMotion, revealedBlocks]
  );

  const value = useMemo(
    () => ({
      rootRef,
      runId,
      getRunId,
      guardRun,
      reducedMotion,
      isMobile,
      activeCursorCount,
      activeSection,
      swarmMode,
      isBuildLocked: buildLocked && !reducedMotion,
      overlayDismissed,
      takeOverSection,
      registerCursorDom,
      registerSelectionDom,
      activeSelections,
      addSelection,
      updateSelection,
      settleSelection,
      fadeSelection,
      activeGuides,
      addGuide,
      removeGuide,
      clearGuides,
      registerBlock,
      unregisterBlock,
      isBlockRevealed,
      markBlockRevealed,
      registerSection,
      unregisterSection,
      requestSection,
      isSectionCompleted,
      sectionStates,
      currentTheme,
      speed: speedMultiplier,
      setSpeed: setSpeedMultiplier,
      speedMultiplier,
      setSpeedMultiplier,
      replay,
      goLive,
      freezeSectionAnimations,
      resumeSectionAnimations,
    }),
    [
      runId,
      getRunId,
      guardRun,
      reducedMotion,
      isMobile,
      activeCursorCount,
      activeSection,
      swarmMode,
      buildLocked,
      overlayDismissed,
      takeOverSection,
      registerCursorDom,
      registerSelectionDom,
      activeSelections,
      addSelection,
      updateSelection,
      settleSelection,
      fadeSelection,
      activeGuides,
      addGuide,
      removeGuide,
      clearGuides,
      registerBlock,
      unregisterBlock,
      isBlockRevealed,
      markBlockRevealed,
      registerSection,
      unregisterSection,
      requestSection,
      isSectionCompleted,
      sectionStates,
      currentTheme,
      speedMultiplier,
      setSpeedMultiplier,
      replay,
      goLive,
      freezeSectionAnimations,
      resumeSectionAnimations,
    ]
  );

  return (
    <SwarmContext.Provider value={value}>
      <div
        ref={rootRef}
        className="swarm-root relative min-h-screen"
        style={{ position: "relative" }}
      >
        {!reducedMotion && (
          <div
            className="swarm-backdrop-transition"
            style={{
              position: "fixed",
              inset: 0,
              pointerEvents: "none",
              zIndex: -2,
              backgroundColor: currentTheme.bg,
              backgroundImage: currentTheme.glow,
              transition:
                "background-color 1100ms cubic-bezier(0.16, 1, 0.3, 1), background-image 1100ms cubic-bezier(0.16, 1, 0.3, 1)",
              willChange: "background-color, background-image",
            }}
            aria-hidden="true"
          />
        )}
        {children}
      </div>
    </SwarmContext.Provider>
  );
}
