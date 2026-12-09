/**
 * SwarmSection.jsx — LEVEL 1 registration and scroll activation.
 *
 * Responsibilities
 * ----------------
 * 1. Register the section container as a first-class swarm block (`kind: "section"`,
 *    wave -1). The provider's scheduler is parent-first, so no child cursor may
 *    start until this block is completed.
 * 2. Build that container non-destructively: measures the real container,
 *    draws four pen-tool edge lines (top, right, bottom, left) using scaleX/scaleY transforms.
 * 3. Track active section visibility and register with the Active-Section Controller.
 */

import { useRef, useState, useEffect, useCallback } from "react";
import { useSwarm } from "./useSwarm";
import {
  resolveSectionShell,
  toSelectionBox,
  selectionRadius,
} from "../../lib/swarm/measure";
import { constructContainerFrame } from "../../lib/swarm/resizeBuild";
import { SWARM_TIMINGS } from "../../lib/swarm/constants";

export default function SwarmSection({
  as = "div",
  name,
  id,
  isLoaded = true,
  className = "",
  style = {},
  children,
}) {
  const sectionRef = useRef(null);
  // Incremented once per successful container build; the overlay is keyed by it so
  // a Replay restarts the sweep from a clean element instead of a stale class.
  const [sweepCount, setSweepCount] = useState(0);
  const Tag = as;
  const {
    requestSection,
    registerSection,
    unregisterSection,
    isSectionCompleted,
    reducedMotion,
    runId,
    registerBlock,
    unregisterBlock,
    addSelection,
    updateSelection,
    fadeSelection,
    settleSelection,
    addGuide,
    removeGuide,
  } = useSwarm();

  const blockId = `section-${name}`;

  const handleRequest = useCallback(() => {
    if (sectionRef.current && requestSection) {
      requestSection(name, sectionRef.current);
    }
  }, [name, requestSection]);

  // Register section with Active-Section Controller
  useEffect(() => {
    if (sectionRef.current && registerSection) {
      registerSection(name, sectionRef.current);
    }
    return () => {
      if (unregisterSection) {
        unregisterSection(name);
      }
    };
  }, [name, registerSection, unregisterSection]);

  // Expose direct trigger for header navigation links
  useEffect(() => {
    window[`__swarm_trigger_${name}`] = handleRequest;
    return () => {
      delete window[`__swarm_trigger_${name}`];
    };
  }, [name, handleRequest]);

  // ── LEVEL 1 construction task ──────────────────────────────────────────────
  const buildContainer = useCallback(
    async (cursor, rootEl, getRunId, currentRun) => {
      const sectionEl = sectionRef.current;
      if (!sectionEl || !rootEl) return;

      const runActive = () =>
        !(getRunId && currentRun !== undefined && getRunId() !== currentRun);

      const shell = resolveSectionShell(sectionEl);
      if (!shell) return;

      const rect = shell.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return;

      const box = toSelectionBox(rect, rootEl, SWARM_TIMINGS.selectionPadding);
      if (!box) return;

      const radius = selectionRadius(shell);

      const frame = await constructContainerFrame({
        cursor,
        box,
        radius,
        idPrefix: blockId,
        mode: "full",
        addSelection,
        updateSelection,
        addGuide,
        removeGuide,
        runId: currentRun,
        getRunId,
      });

      if (!runActive()) return;

      if (frame.ok && frame.selectionId) {
        settleSelection(frame.selectionId);
        setSweepCount((c) => c + 1);
        fadeSelection(frame.selectionId);
      }
    },
    [
      blockId,
      addSelection,
      updateSelection,
      addGuide,
      removeGuide,
      settleSelection,
      fadeSelection,
    ]
  );

  const buildContainerRef = useRef(buildContainer);
  useEffect(() => {
    buildContainerRef.current = buildContainer;
  }, [buildContainer]);

  // Register the container block
  useEffect(() => {
    registerBlock({
      id: blockId,
      section: name,
      order: -1,
      wave: -1,
      kind: "section",
      initialVisible: true,
      getEl: () => sectionRef.current,
      build: (...args) => buildContainerRef.current(...args),
      reset: () => {
        setSweepCount(0);
      },
    });
    return () => unregisterBlock(blockId);
  }, [blockId, name, registerBlock, unregisterBlock]);

  // ── Scroll activation ──────────────────────────────────────────────────────
  useEffect(() => {
    if (reducedMotion || !isLoaded) return;
    const el = sectionRef.current;
    if (!el) return;

    if (isSectionCompleted(name)) return;

    let timer = null;
    const checkVisibility = () => {
      if (!el.isConnected) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const visible = rect.bottom > 40 && rect.top < vh - 40;
      if (visible) handleRequest();
    };

    timer = setTimeout(checkVisibility, 60);

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            handleRequest();
          }
        });
      },
      {
        threshold: [0, 0.05, 0.15, 0.5],
        rootMargin: "0px",
      }
    );

    observer.observe(el);

    const handleReplay = () => {
      observer.unobserve(el);
      observer.observe(el);
      setTimeout(checkVisibility, 80);
    };

    window.addEventListener("swarm:replay", handleReplay);

    return () => {
      clearTimeout(timer);
      observer.disconnect();
      window.removeEventListener("swarm:replay", handleReplay);
    };
  }, [
    name,
    isLoaded,
    reducedMotion,
    handleRequest,
    isSectionCompleted,
    runId,
  ]);

  return (
    <Tag
      ref={sectionRef}
      id={id || `section-${name}`}
      data-section-name={name}
      className={`swarm-section ${className}`}
      style={style}
    >
      {sweepCount > 0 && !reducedMotion && (
        <span
          key={sweepCount}
          className="swarm-section-sweep"
          aria-hidden="true"
        >
          <span className="swarm-section-edge swarm-section-edge--top" />
          <span className="swarm-section-edge swarm-section-edge--right" />
          <span className="swarm-section-edge swarm-section-edge--bottom" />
          <span className="swarm-section-edge swarm-section-edge--left" />
        </span>
      )}
      {children}
    </Tag>
  );
}
