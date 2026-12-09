import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  memo,
} from "react";
import { SwarmSection, SwarmBlock, SwarmText, useSwarm } from "../AgentSwarm";
import {
  tween,
  tween2D,
  easings,
  getGlobalSpeedMultiplier,
} from "../../lib/swarm/tween";
import { typeText } from "../../lib/swarm/typeText";
import { aimCursor, clearCursorTarget, waitForCursor } from "../../lib/swarm/spring";
import {
  layoutFingerprint,
  claimLayout,
  markTemplateReady,
  waitForTemplateReady,
} from "../../lib/swarm/layoutTemplates";
import { toSelectionBox, selectionRadius } from "../../lib/swarm/measure";
import { nextFrameId, createWritingFrame } from "../../lib/swarm/resizeBuild";
import { CURSOR_STATES } from "../../lib/swarm/constants";

/* ─── COLOR PALETTE — change values here ─── */
const COLORS = {
  bg: "transparent",
  yellowGreen: "#d9a441",  // ochre
  maroon: "#6f3122",       // deep rust
  lavender: "#c7b299",     // sand
  brown: "#4a3a2e",        // umber
  darkTeal: "#2f3b33",     // muted green
  offWhite: "#f0e9dc",     // body text
  yellow: "#b9562a",       // rust accent
};

const ROWS = [
  {
    id: "r1",
    speed: -0.38,
    items: [
      { type: "text", content: "FULL STACK" },
      { type: "card", bg: COLORS.yellowGreen, color: "#080808", label: "FULL STACK\nDEVELOPER", sub: "MERN & Next.js", accent: "#080808" },
      { type: "text", content: "NEXT.JS" },
      { type: "card", bg: COLORS.maroon, color: "#fff", label: "BACKEND\nENGINEER", sub: "Node & Express", accent: COLORS.yellowGreen },
      { type: "text", content: "NODE.JS" },
      { type: "card", bg: COLORS.darkTeal, color: "#fff", label: "API\nDESIGN", sub: "REST & GraphQL", accent: COLORS.yellowGreen },
      { type: "text", content: "MONGODB" },
      { type: "card", bg: COLORS.brown, color: COLORS.yellowGreen, label: "DATABASE\nARCHITECT", sub: "SQL & NoSQL", accent: "#fff" },
    ],
  },
  {
    id: "r2",
    speed: 0.44,
    items: [
      { type: "card", bg: COLORS.lavender, color: "#080808", label: "NEON\nPOSTGRES", sub: "Serverless SQL", accent: "#080808" },
      { type: "text", content: "POSTGRESQL" },
      { type: "card", bg: COLORS.yellow, color: "#080808", label: "MODERN\nWEB", sub: "Design Systems", accent: "#080808" },
      { type: "text", content: "EXPRESS" },
      { type: "card", bg: COLORS.darkTeal, color: "#fff", label: "DIGITAL\nEXP.", sub: "Web & App", accent: COLORS.lavender },
      { type: "text", content: "JAVASCRIPT" },
      { type: "card", bg: COLORS.maroon, color: "#fff", label: "SYSTEM\nDESIGN", sub: "Scalable Apps", accent: COLORS.yellowGreen },
      { type: "text", content: "REACT" },
    ],
  },
  {
    id: "r3",
    speed: -0.27,
    items: [
      { type: "text", content: "BACKEND" },
      { type: "card", bg: COLORS.brown, color: "#fff", label: "REST\nAPIS", sub: "Node & Express", accent: COLORS.yellowGreen },
      { type: "text", content: "SQL" },
      { type: "card", bg: COLORS.darkTeal, color: COLORS.lavender, label: "AUTH &\nSECURITY", sub: "JWT / OAuth", accent: "#fff" },
      { type: "text", content: "FRONTEND" },
      { type: "card", bg: COLORS.lavender, color: "#080808", label: "CLOUD &\nDEVOPS", sub: "Deployment", accent: "#080808" },
      { type: "text", content: "CODED" },
      { type: "card", bg: COLORS.yellowGreen, color: "#080808", label: "END TO\nEND DEV", sub: "Idea to Prod", accent: "#080808" },
    ],
  },
];

/* ─── hook: tracks viewport width ─── */
function useIsMobile() {
  const [mobile, setMobile] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth < 640 : false
  );
  useEffect(() => {
    let raf = null;
    const fn = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setMobile(window.innerWidth < 640));
    };
    window.addEventListener("resize", fn);
    return () => {
      window.removeEventListener("resize", fn);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);
  return mobile;
}

/* ─── AgentSwarm-aware marquee item wrapper ─── */
const MarqueeItemBlock = memo(function MarqueeItemBlock({
  item,
  rowId,
  rowIndex,
  index,
  isMobile,
}) {
  const itemRef = useRef(null);
  const {
    addSelection,
    updateSelection,
    fadeSelection,
    settleSelection,
    markBlockRevealed,
  } = useSwarm();

  const blockId = `marquee-${rowId}-${index}-${item.type}`;

  const customBuild = useCallback(
    async (cursor, rootEl, getRunId, runId) => {
      const itemEl = itemRef.current;
      const blockEl = itemEl?.closest("[data-swarm-block]");
      if (!itemEl || !blockEl || !rootEl || !cursor) return;

      const runActive = () =>
        !(getRunId && runId !== undefined && getRunId() !== runId);

      const reveal = () => {
        blockEl.style.opacity = "1";
        blockEl.classList.add("swarm-block--revealed");
        const caret = blockEl.querySelector(".swarm-caret");
        if (caret) caret.style.display = "none";
        if (markBlockRevealed) markBlockRevealed(blockId);
      };

      // Skip items clipped outside the visible strip so cursors never fly off-screen
      const shellEl = itemEl.closest("[data-swarm-shell]");
      if (shellEl) {
        const cRect = shellEl.getBoundingClientRect();
        const elRect = itemEl.getBoundingClientRect();
        if (elRect.right <= cRect.left + 8 || elRect.left >= cRect.right - 8) {
          reveal();
          return;
        }
      }

      const speed = getGlobalSpeedMultiplier ? getGlobalSpeedMultiplier() : 1;

      if (item.type === "text") {
        const textWrap = itemEl.querySelector(".swarm-text-wrapper") || itemEl;
        const rect = textWrap.getBoundingClientRect();
        if (rect.width < 1 || rect.height < 1) {
          reveal();
          return;
        }

        const box = toSelectionBox(rect, rootEl, 4);
        if (!box) {
          reveal();
          return;
        }

        let writingId = null;
        try {
          aimCursor(cursor, box.x, box.y + box.height * 0.48, {
            stiffness: (cursor.k || 120) * 1.15,
            damping: cursor.damping || 15,
            standoff: 0,
          });
          await waitForCursor(cursor, {
            maxMs: Math.round(280 / speed),
            threshold: 18,
            runId,
            getRunId,
          });
          if (!runActive()) return;

          writingId = await createWritingFrame({
            box,
            idPrefix: `write-${blockId}`,
            addSelection,
            updateSelection,
            runId,
            getRunId,
          });
          if (!runActive()) return;

          blockEl.style.opacity = "1";
          cursor.state = CURSOR_STATES.CREATING;

          const textLayer = itemEl.querySelector(".swarm-text-visible");
          const caretEl = itemEl.querySelector(".swarm-caret");
          if (caretEl) caretEl.style.display = "block";

          await typeText({
            targetEl: textLayer || textWrap,
            caretEl,
            fullText: item.content,
            isHeading: true,
            rootEl,
            onCursorMove: (x, y) =>
              aimCursor(cursor, x, y, {
                stiffness: 950,
                damping: 55,
                standoff: 0,
                isWriting: true,
              }),
            onAreaChange: (area) => {
              if (!writingId) return;
              updateSelection(
                writingId,
                area.width + 8,
                area.height + 4,
                area.x - 4,
                area.y - 2
              );
            },
            runId,
            getRunId,
            charDelay: Math.round(18 / speed),
          });

          clearCursorTarget(cursor);
          cursor.isWriting = false;
          if (caretEl) caretEl.style.display = "none";
        } finally {
          if (writingId) fadeSelection(writingId);
          reveal();
        }
        return;
      }

      // Card construction: first card draws & becomes template; others Alt-drag clone smoothly
      const rect = itemEl.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) {
        reveal();
        return;
      }

      const box = toSelectionBox(rect, rootEl, 0);
      if (!box) {
        reveal();
        return;
      }
      const radius = selectionRadius(itemEl);

      const fingerprint = layoutFingerprint(itemEl, "marquee-card");
      const claim = fingerprint
        ? claimLayout(fingerprint, blockId, box, radius)
        : { isSource: true, template: null };

      let isClone = !claim.isSource && !!claim.template;
      if (isClone && claim.template?.sourceBox) {
        const dw = Math.abs(box.width - claim.template.sourceBox.width);
        const dh = Math.abs(box.height - claim.template.sourceBox.height);
        if (dw > 6 || dh > 6) isClone = false;
      }

      let frameId = null;
      try {
        if (isClone) {
          const template = claim.template;
          await waitForTemplateReady(template, Math.round(380 / speed));
          if (!runActive()) return;

          const srcBox = template.sourceBox || box;
          frameId = nextFrameId(blockId);
          cursor.state = CURSOR_STATES.SELECTING;

          addSelection({
            id: frameId,
            startX: srcBox.x,
            startY: srcBox.y,
            width: srcBox.width,
            height: srcBox.height,
            radius,
            template: true,
            isCloning: true,
            isDragging: true,
            settled: false,
            fading: false,
          });

          const cloneDistance = Math.hypot(box.x - srcBox.x, box.y - srcBox.y);
          const cloneArc = Math.min(28, 10 + cloneDistance * 0.04);
          const cloneDuration = Math.round(
            Math.min(260, Math.max(140, 110 + cloneDistance * 0.14)) / speed
          );

          await tween2D({
            from: { x: srcBox.x, y: srcBox.y },
            to: { x: box.x, y: box.y },
            duration: cloneDuration,
            easing: easings.easeOutCubic,
            runId,
            getRunId,
            onUpdate: (curX, curY, progress) => {
              const curW = srcBox.width + (box.width - srcBox.width) * progress;
              const curH = srcBox.height + (box.height - srcBox.height) * progress;
              const arcY = curY - Math.sin(progress * Math.PI) * cloneArc;
              updateSelection(frameId, curW, curH, curX, arcY);
              aimCursor(cursor, curX + curW * 0.9, arcY + curH * 0.9, {
                stiffness: 450,
                damping: 28,
                standoff: 0,
              });
            },
          });

          if (!runActive()) return;

          updateSelection(frameId, box.width, box.height, box.x, box.y);
          settleSelection(frameId);
          reveal();
          await tween({
            from: 0,
            to: 1,
            duration: Math.round(90 / speed),
            easing: easings.easeOutQuad,
            runId,
            getRunId,
          });
        } else {
          frameId = nextFrameId(blockId);
          cursor.state = CURSOR_STATES.SELECTING;

          aimCursor(cursor, box.x, box.y, {
            stiffness: 240,
            damping: 18,
            standoff: 0,
          });
          await waitForCursor(cursor, {
            maxMs: Math.round(280 / speed),
            threshold: 18,
            runId,
            getRunId,
          });
          if (!runActive()) return;

          addSelection({
            id: frameId,
            startX: box.x,
            startY: box.y,
            width: 8,
            height: 8,
            radius,
            isDragging: true,
            settled: false,
            fading: false,
          });

          await tween({
            from: 8,
            to: box.width,
            duration: Math.round(160 / speed),
            easing: easings.easeInOutCubic,
            runId,
            getRunId,
            onUpdate: (w) => {
              updateSelection(frameId, w, 8, box.x, box.y);
              aimCursor(cursor, box.x + w, box.y + 4, {
                stiffness: 380,
                damping: 28,
                standoff: 0,
              });
            },
          });
          if (!runActive()) return;

          await tween({
            from: 8,
            to: box.height,
            duration: Math.round(160 / speed),
            easing: easings.easeInOutCubic,
            runId,
            getRunId,
            onUpdate: (h) => {
              updateSelection(frameId, box.width, h, box.x, box.y);
              aimCursor(cursor, box.x + box.width, box.y + h, {
                stiffness: 380,
                damping: 28,
                standoff: 0,
              });
            },
          });
          if (!runActive()) return;

          settleSelection(frameId);
          reveal();
          if (claim.isSource && fingerprint) {
            markTemplateReady(fingerprint, box, radius);
          }
          await tween({
            from: 0,
            to: 1,
            duration: Math.round(100 / speed),
            easing: easings.easeOutQuad,
            runId,
            getRunId,
          });
        }
      } finally {
        if (frameId) fadeSelection(frameId);
        reveal();
      }
    },
    [
      blockId,
      item.type,
      item.content,
      addSelection,
      updateSelection,
      fadeSelection,
      settleSelection,
      markBlockRevealed,
    ]
  );

  return (
    <SwarmBlock
      id={blockId}
      section="marquee"
      wave={0}
      order={index * ROWS.length + rowIndex}
      kind={item.type === "text" ? "text" : "box"}
      isHeading={item.type === "text"}
      fullText={item.type === "text" ? item.content : ""}
      className="flex-shrink-0 marquee-swarm-block"
      style={{
        transition: "opacity 240ms cubic-bezier(0.16, 1, 0.3, 1)",
      }}
      build={customBuild}
    >
      <Item ref={itemRef} item={item} isFirstSet={true} isMobile={isMobile} />
    </SwarmBlock>
  );
});

/* ─── single marquee row ─── */
function MarqueeRow({ items, speed, rowId, rowIndex }) {
  const trackRef = useRef(null);
  const primarySetRef = useRef(null);
  const periodRef = useRef(0);
  const baseXRef = useRef(0);
  const scrollVelRef = useRef(0);
  const lastScrollRef = useRef(0);
  const pausedRef = useRef(false);
  const touchTimerRef = useRef(null);
  const rafRef = useRef(null);
  const isMobile = useIsMobile();
  const { isSectionCompleted, reducedMotion, isBuildLocked } = useSwarm();

  const isDone = isSectionCompleted("marquee");

  const measurePeriod = useCallback(() => {
    const el = primarySetRef.current;
    if (!el) return;
    const width = el.getBoundingClientRect().width;
    if (width > 0) periodRef.current = width;
  }, []);

  useLayoutEffect(() => {
    measurePeriod();
  }, [measurePeriod, isMobile]);

  useEffect(() => {
    const el = primarySetRef.current;
    if (!el) return;

    const ro = new ResizeObserver(() => measurePeriod());
    ro.observe(el);

    let active = true;
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        if (active) measurePeriod();
      });
    }

    return () => {
      active = false;
      ro.disconnect();
    };
  }, [measurePeriod]);

  const pause = () => {
    pausedRef.current = true;
  };
  const resume = () => {
    pausedRef.current = false;
  };

  useEffect(() => {
    const onReplay = () => {
      baseXRef.current = 0;
      scrollVelRef.current = 0;
      lastScrollRef.current = typeof window !== "undefined" ? window.scrollY : 0;
      if (trackRef.current) {
        trackRef.current.style.transform = "translate3d(0px, 0, 0)";
      }
    };
    window.addEventListener("swarm:replay", onReplay);
    return () => {
      window.removeEventListener("swarm:replay", onReplay);
      if (touchTimerRef.current) clearTimeout(touchTimerRef.current);
    };
  }, []);

  useEffect(() => {
    let prev = performance.now();
    let activeSince = null;
    lastScrollRef.current = typeof window !== "undefined" ? window.scrollY : 0;

    const loop = (now) => {
      const dt = Math.min(Math.max(now - prev, 0), 50);
      prev = now;

      const sy = window.scrollY;
      const scrollDiff = sy - lastScrollRef.current;
      lastScrollRef.current = sy;

      if (isBuildLocked || !isDone) {
        activeSince = null;
        scrollVelRef.current = 0;
        if (!isDone) {
          baseXRef.current = 0;
          if (trackRef.current) {
            trackRef.current.style.transform = "translate3d(0px, 0, 0)";
          }
        }
        rafRef.current = requestAnimationFrame(loop);
        return;
      }

      if (activeSince === null) activeSince = now;
      const rampT = Math.min(1, (now - activeSince) / 480);
      const ramp = 1 - Math.pow(1 - rampT, 3);

      // Gentle auto-scroll (disabled under reducedMotion) + smoothed page-scroll impulse
      if (!reducedMotion && !pausedRef.current) {
        baseXRef.current += speed * dt * 0.04 * ramp;
      }

      const targetScrollImpulse = scrollDiff * speed * 1.45;
      scrollVelRef.current += (targetScrollImpulse - scrollVelRef.current) * 0.35;
      if (Math.abs(scrollVelRef.current) > 0.01) {
        baseXRef.current += scrollVelRef.current;
        scrollVelRef.current *= 0.72;
      } else {
        scrollVelRef.current = 0;
      }

      const period = periodRef.current;
      if (period > 0) {
        baseXRef.current = ((baseXRef.current % period) + period) % period;
        if (baseXRef.current > 0) baseXRef.current -= period;
      }

      if (trackRef.current) {
        trackRef.current.style.transform = `translate3d(${baseXRef.current.toFixed(2)}px, 0, 0)`;
      }

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [isDone, reducedMotion, isBuildLocked, speed]);

  const copiesVisible = isDone || reducedMotion;

  return (
    <div
      className="overflow-hidden w-full cursor-grab active:cursor-grabbing select-none"
      onMouseEnter={pause}
      onMouseLeave={resume}
      onTouchStart={() => {
        if (touchTimerRef.current) clearTimeout(touchTimerRef.current);
        pause();
      }}
      onTouchEnd={() => {
        if (touchTimerRef.current) clearTimeout(touchTimerRef.current);
        touchTimerRef.current = setTimeout(resume, 400);
      }}
      onTouchCancel={resume}
    >
      <div
        ref={trackRef}
        className="flex w-max relative"
        style={{ willChange: "transform" }}
      >
        {/* Left duplicate set: allows seamless rightward motion from x = 0 */}
        <div
          className="absolute top-0 bottom-0 flex gap-[10px] pr-[10px] pointer-events-none"
          style={{
            right: "100%",
            opacity: copiesVisible ? 1 : 0,
            transition: "opacity 360ms cubic-bezier(0.16, 1, 0.3, 1)",
          }}
          aria-hidden="true"
        >
          {items.map((item, i) => (
            <div key={`left-${rowId}-${i}`} className="flex-shrink-0">
              <Item item={item} isFirstSet={false} isMobile={isMobile} />
            </div>
          ))}
        </div>

        {/* Primary set (built by AgentSwarm cursors, measured for exact loop period) */}
        <div
          ref={primarySetRef}
          className="flex flex-shrink-0 gap-[10px] pr-[10px]"
        >
          {items.map((item, i) => (
            <MarqueeItemBlock
              key={`primary-${rowId}-${i}`}
              item={item}
              rowId={rowId}
              rowIndex={rowIndex}
              index={i}
              isMobile={isMobile}
            />
          ))}
        </div>

        {/* Right duplicate sets: cover wide viewports during seamless left/right wrap */}
        {[0, 1].map((copyIdx) => (
          <div
            key={`right-copy-${rowId}-${copyIdx}`}
            className="flex flex-shrink-0 gap-[10px] pr-[10px]"
            style={{
              opacity: copiesVisible ? 1 : 0,
              transition: "opacity 360ms cubic-bezier(0.16, 1, 0.3, 1)",
            }}
            aria-hidden="true"
          >
            {items.map((item, i) => (
              <div key={`dup-${copyIdx}-${rowId}-${i}`} className="flex-shrink-0">
                <Item item={item} isFirstSet={false} isMobile={isMobile} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ─── individual item (text or card) ─── */
const Item = memo(function Item({ item, isFirstSet = false, isMobile, ref }) {
  const [hov, setHov] = useState(false);

  if (item.type === "text") {
    return (
      <div
        ref={ref}
        data-swarm-target
        className="flex-shrink-0 flex items-center marquee-swarm-text"
        style={{ padding: isMobile ? "0 10px" : "0 20px", height: isMobile ? 100 : 140 }}
      >
        <span
          style={{
            fontFamily: "'Black Han Sans', 'Arial Black', sans-serif",
            fontSize: isMobile ? "clamp(28px, 7vw, 46px)" : "clamp(52px, 7vw, 88px)",
            fontWeight: 900,
            color: COLORS.offWhite,
            letterSpacing: "-0.04em",
            lineHeight: 1,
            textTransform: "uppercase",
            whiteSpace: "nowrap",
            WebkitTextStroke: "1px rgba(240,237,230,0.25)",
          }}
        >
          {isFirstSet ? (
            <SwarmText text={item.content} isHeading />
          ) : (
            item.content
          )}
        </span>
        <span
          className={`marquee-slash${isFirstSet ? "" : " marquee-slash--visible"}`}
          style={{
            color: COLORS.yellowGreen,
            fontSize: isMobile ? 28 : 56,
            marginLeft: isMobile ? 4 : 8,
            lineHeight: 1,
            fontWeight: 900,
          }}
        >
          /
        </span>
      </div>
    );
  }

  const lines = item.label.split("\n");
  const cardW = isMobile ? 138 : 200;
  const cardH = isMobile ? 100 : 140;
  const labelSize = isMobile
    ? lines.length > 1 ? 18 : 22
    : lines.length > 1 ? 28 : 32;
  const isDarkCard = item.bg !== COLORS.yellowGreen && item.bg !== COLORS.lavender;

  return (
    <div
      ref={ref}
      data-swarm-target
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      className="marquee-card"
      style={{
        flexShrink: 0,
        width: cardW,
        height: cardH,
        background: item.bg,
        border: isDarkCard
          ? `1px solid ${hov ? item.accent : `${item.accent}26`}`
          : "none",
        borderRadius: 4,
        padding: isMobile ? "10px 12px" : "14px 16px",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        position: "relative",
        overflow: "hidden",
        cursor: "pointer",
        transition: "border-color 150ms ease",
        transform: "none",
        boxShadow: "none",
      }}
    >
      {/* label */}
      <div>
        {lines.map((line, i) => (
          <div
            key={i}
            style={{
              fontFamily: "'Black Han Sans', 'Arial Black', sans-serif",
              fontSize: labelSize,
              fontWeight: 900,
              color: item.color,
              lineHeight: 1,
              letterSpacing: "-0.03em",
            }}
          >
            {line}
          </div>
        ))}
      </div>

      {/* footer */}
      <div className="flex justify-between items-end">
        <span
          style={{
            fontSize: isMobile ? 7 : 9,
            letterSpacing: "0.14em",
            textTransform: "uppercase",
            color: item.accent,
            opacity: 0.7,
            fontFamily: "monospace",
          }}
        >
          {item.sub}
        </span>
        <div
          style={{
            width: isMobile ? 18 : 22,
            height: isMobile ? 18 : 22,
            borderRadius: "50%",
            border: `1.5px solid ${item.accent}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            opacity: 0.7,
            flexShrink: 0,
            transition: "transform 0.3s ease",
            transform: hov ? "translate(3px, -3px)" : "none",
          }}
        >
          <span style={{ color: item.accent, fontSize: isMobile ? 8 : 10, lineHeight: 1 }}>↗</span>
        </div>
      </div>
    </div>
  );
});

/* ─── main export ─── */
export default function ScrollMarqueeHero() {
  return (
    <SwarmSection name="marquee" id="marquee">
      <div
        className="h-auto py-24 sm:py-32"
        style={{ background: COLORS.bg, fontFamily: "var(--font-body)" }}
      >
        <div
          data-swarm-shell
          className="sticky top-0 h-[260px] sm:h-[300px] overflow-hidden flex flex-col justify-center"
        >
          {/* rows */}
          <div className="absolute inset-0 flex flex-col justify-center gap-[10px] sm:gap-[12px]">
            {ROWS.map((row, rowIndex) => (
              <MarqueeRow
                key={row.id}
                rowId={row.id}
                rowIndex={rowIndex}
                items={row.items}
                speed={row.speed}
              />
            ))}
          </div>
        </div>

        <style>{`
          .marquee-swarm-text .swarm-text-visible {
            white-space: nowrap;
          }
          .marquee-slash {
            opacity: 0;
            transform: translateX(-6px);
            transition: opacity 220ms ease, transform 240ms cubic-bezier(0.16, 1, 0.3, 1);
          }
          .swarm-block--revealed .marquee-slash,
          .marquee-slash--visible {
            opacity: 1;
            transform: translateX(0);
          }
          ::-webkit-scrollbar { width: 4px; }
          ::-webkit-scrollbar-track { background: #0a0a0a; }
          ::-webkit-scrollbar-thumb { background: #333; border-radius: 2px; }
        `}</style>
      </div>
    </SwarmSection>
  );
}
