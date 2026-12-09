import { useRef, memo } from "react";
import "./iconscrool.css";
// Import tech stack images
import htmlImg from "../../assets/tech/html.png";
import cssImg from "../../assets/tech/css.png";
import jsImg from "../../assets/tech/js.png";
import tsImg from "../../assets/tech/typescript.png";
import reactImg from "../../assets/tech/react.png";
import nextImg from "../../assets/tech/nextjs.jpg";
import gitImg from "../../assets/tech/git.png";
import githubImg from "../../assets/tech/github.png";
import postmanImg from "../../assets/tech/postman.png";
import supabaseImg from "../../assets/tech/supabase.png";
import appwriteImg from "../../assets/tech/appwrite.png";
import figmaImg from "../../assets/tech/figma.png";
import boostrap from "../../assets/tech/boostrap.png";
import mongodb from "../../assets/tech/mongodb.png";
import dockerImg from "../../assets/tech/docker.png";
import gsapImg from "../../assets/tech/gsap.png";
import nodeImg from "../../assets/tech/node.png";
import reduxImg from "../../assets/tech/redux.png";
import sqlImg from "../../assets/tech/sql.png";
import vercelImg from "../../assets/tech/vercel.png";
import { SwarmBlock, SwarmText, useSwarm } from "../AgentSwarm";
import {
  tween,
  tween2D,
  easings,
  getGlobalSpeedMultiplier,
} from "../../lib/swarm/tween";
import { typeText } from "../../lib/swarm/typeText";
import { scanReveal } from "../../lib/swarm/scanReveal";
import { aimCursor, clearCursorTarget, waitForCursor } from "../../lib/swarm/spring";
import {
  layoutFingerprint,
  claimLayout,
  markTemplateReady,
  waitForTemplateReady,
} from "../../lib/swarm/layoutTemplates";
import { toSelectionBox, selectionRadius } from "../../lib/swarm/measure";
import { nextFrameId } from "../../lib/swarm/resizeBuild";
import { CURSOR_STATES } from "../../lib/swarm/constants";

const TECH_STACK_1 = [
  { name: "HTML", image: htmlImg, color: "#E34F26" },
  { name: "CSS", image: cssImg, color: "#1572B6" },
  { name: "JavaScript", image: jsImg, color: "#F7DF1E" },
  { name: "TypeScript", image: tsImg, color: "#3178C6" },
  { name: "React", image: reactImg, color: "#61DAFB" },
  { name: "Next.js", image: nextImg, color: "#000000" },
  { name: "Node.js", image: nodeImg, color: "#339933" },
  { name: "Redux", image: reduxImg, color: "#764ABC" },
  { name: "Git", image: gitImg, color: "#F05032" },
  { name: "GitHub", image: githubImg, color: "#181717" },
];

const TECH_STACK_2 = [
  { name: "Docker", image: dockerImg, color: "#2496ED" },
  { name: "Vercel", image: vercelImg, color: "#000000" },
  { name: "Postman", image: postmanImg, color: "#FF6C37" },
  { name: "Supabase", image: supabaseImg, color: "#3ECF8E" },
  { name: "Appwrite", image: appwriteImg, color: "#F02E65" },
  { name: "Figma", image: figmaImg, color: "#F24E1E" },
  { name: "Bootstrap", image: boostrap, color: "#7952B3" },
  { name: "MongoDB", image: mongodb, color: "#47A248" },
  { name: "SQL", image: sqlImg, color: "#CC2927" },
  { name: "GSAP", image: gsapImg, color: "#88CE02" },
];

const TechCardItem = memo(({ tech, blockId, wave, order, isPrimary }) => {
  const cardRef = useRef(null);
  const {
    addSelection,
    updateSelection,
    fadeSelection,
    settleSelection,
    markBlockRevealed,
    isBlockRevealed,
    isSectionCompleted,
    reducedMotion,
  } = useSwarm();

  const isRevealed = isBlockRevealed ? isBlockRevealed(blockId) : false;
  const isDone = isSectionCompleted ? isSectionCompleted("tools") : false;

  // Requirement 2: Cards that are duplicate loop copies get no cursor, no frame, and no waiting.
  // They stay invisible until the section is completed by cursors.
  if (!isPrimary) {
    return (
      <div
        className="tech-card"
        style={{
          opacity: isDone || reducedMotion ? 1 : 0,
          transition: "opacity 320ms cubic-bezier(0.16, 1, 0.3, 1)",
          pointerEvents: isDone || reducedMotion ? "auto" : "none",
        }}
      >
        <div className="tech-icon" style={{ borderColor: tech.color }}>
          <img
            src={tech.image}
            alt={tech.name}
            className="tech-img"
            loading="lazy"
            decoding="async"
            style={{ opacity: isDone || reducedMotion ? 1 : 0 }}
          />
        </div>
        <p className="tech-name">{tech.name}</p>
      </div>
    );
  }

  const build = async (cursor, rootEl, getRunId, runId) => {
    const cardEl = cardRef.current;
    if (!cardEl || !rootEl || !cursor) return;

    const runActive = () =>
      !(getRunId && runId !== undefined && getRunId() !== runId);

    const reveal = () => {
      if (!cardEl) return;
      cardEl.style.opacity = "1";
      cardEl.classList.add("swarm-block--revealed");
      const img = cardEl.querySelector("img");
      if (img) {
        img.style.clipPath = "none";
        img.style.filter = "none";
        img.style.opacity = "1";
      }
      const caret = cardEl.querySelector(".swarm-caret");
      if (caret) caret.style.display = "none";
      if (markBlockRevealed) markBlockRevealed(blockId);
    };

    // Requirement 2: Cards that sit outside the visible marquee container are revealed instantly.
    const contEl = cardEl.closest(".scroll-container");
    if (contEl) {
      const cRect = contEl.getBoundingClientRect();
      const elRect = cardEl.getBoundingClientRect();
      if (elRect.right <= cRect.left + 5 || elRect.left >= cRect.right - 5) {
        reveal();
        return;
      }
    }

    // Measure card
    const rect = cardEl.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) {
      reveal();
      return;
    }

    const box = toSelectionBox(rect, rootEl, 0);
    const radius = selectionRadius(cardEl);
    const speed = getGlobalSpeedMultiplier ? getGlobalSpeedMultiplier() : 1;

    // Fingerprint & claim layout
    const fingerprint = layoutFingerprint(cardEl, "tech-card");
    const claim = fingerprint
      ? claimLayout(fingerprint, blockId, box, radius)
      : { isSource: true, template: null };

    // Requirement 4: Cards with the same layout fingerprint and a size within ±4px reuse that finished frame
    let isClone = !claim.isSource && !!claim.template;
    if (isClone && claim.template?.sourceBox) {
      const dw = Math.abs(box.width - claim.template.sourceBox.width);
      const dh = Math.abs(box.height - claim.template.sourceBox.height);
      if (dw > 4 || dh > 4) {
        isClone = false;
      }
    }

    let frameId = null;

    try {
      if (isClone) {
        // ════════════════════════════════════════════════════════════════
        // REQUIREMENT 4: COPY AND PASTE SAME-SIZE CARDS (<400ms)
        // ════════════════════════════════════════════════════════════════
        const template = claim.template;
        await waitForTemplateReady(template, Math.round(350 / speed));
        if (!runActive()) return;

        const srcBox = template.sourceBox || box;
        frameId = nextFrameId(blockId);

        // Copy frame from source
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

        // Drags copy to next card slot
        const cloneDuration = Math.round(160 / speed);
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
            updateSelection(frameId, curW, curH, curX, curY);
            aimCursor(cursor, curX + curW * 0.9, curY + curH * 0.9, {
              stiffness: 450,
              damping: 28,
              standoff: 0,
            });
          },
        });

        if (!runActive()) return;

        // Pastes it
        updateSelection(frameId, box.width, box.height, box.x, box.y);
        settleSelection(frameId);
        cardEl.style.opacity = "1";
        cardEl.classList.add("swarm-block--revealed");

        // Retypes the label
        const nameEl = cardEl.querySelector(".tech-name");
        const caretEl = cardEl.querySelector(".swarm-caret");
        if (nameEl && tech.name) {
          if (caretEl) caretEl.style.display = "block";
          cursor.state = CURSOR_STATES.CREATING;
          cursor.isWriting = true;

          await typeText({
            targetEl: nameEl,
            caretEl,
            fullText: tech.name,
            rootEl,
            onCursorMove: (x, y) => aimCursor(cursor, x, y, { isWriting: true }),
            charDelay: Math.round(16 / speed),
            runId,
            getRunId,
          });

          cursor.isWriting = false;
          clearCursorTarget(cursor);
          if (caretEl) caretEl.style.display = "none";
        }

        if (!runActive()) return;

        // Reveals that card's own icon
        const imgEl = cardEl.querySelector("img");
        if (imgEl) {
          await scanReveal({
            imgEl,
            rootEl,
            onCursorMove: (x, y) => aimCursor(cursor, x, y),
            duration: Math.round(140 / speed),
            runId,
            getRunId,
          });
        }
      } else {
        // ════════════════════════════════════════════════════════════════
        // REQUIREMENT 3: CARD CONSTRUCTION, TEXT FIRST
        // ════════════════════════════════════════════════════════════════
        // a. It creates a very small frame, about 8×8
        frameId = nextFrameId(blockId);
        cursor.state = CURSOR_STATES.SELECTING;

        aimCursor(cursor, box.x, box.y, {
          stiffness: 240,
          damping: 18,
          standoff: 0,
        });
        await waitForCursor(cursor, { maxMs: 320, threshold: 16, runId, getRunId });
        if (!runActive()) return;

        addSelection({
          id: frameId,
          startX: box.x,
          startY: box.y,
          width: 8,
          height: 8,
          radius: 4,
          isDragging: false,
          settled: false,
          fading: false,
        });

        // b. It types the card's label inside it, with a caret
        const nameEl = cardEl.querySelector(".tech-name");
        const caretEl = cardEl.querySelector(".swarm-caret");
        if (nameEl && tech.name) {
          cardEl.style.opacity = "1";
          if (caretEl) caretEl.style.display = "block";
          cursor.state = CURSOR_STATES.CREATING;
          cursor.isWriting = true;

          await typeText({
            targetEl: nameEl,
            caretEl,
            fullText: tech.name,
            rootEl,
            onCursorMove: (x, y) => aimCursor(cursor, x, y, { isWriting: true }),
            charDelay: Math.round(20 / speed),
            runId,
            getRunId,
          });

          cursor.isWriting = false;
          clearCursorTarget(cursor);
          if (caretEl) caretEl.style.display = "none";
        }

        if (!runActive()) return;

        // c. It drags the width out to the real card width, then the height to the real card height
        cursor.state = CURSOR_STATES.SELECTING;
        updateSelection(frameId, 8, 8, box.x, box.y);

        // Drag width
        await tween({
          from: 8,
          to: box.width,
          duration: Math.round(180 / speed),
          easing: easings.easeInOutCubic,
          runId,
          getRunId,
          onUpdate: (w) => {
            updateSelection(frameId, w, 8, box.x, box.y);
            aimCursor(cursor, box.x + w, box.y + 4);
          },
        });

        if (!runActive()) return;

        // Drag height
        await tween({
          from: 8,
          to: box.height,
          duration: Math.round(180 / speed),
          easing: easings.easeInOutCubic,
          runId,
          getRunId,
          onUpdate: (h) => {
            updateSelection(frameId, box.width, h, box.x, box.y);
            aimCursor(cursor, box.x + box.width, box.y + h);
          },
        });

        if (!runActive()) return;

        settleSelection(frameId);
        cardEl.classList.add("swarm-block--revealed");

        // d. The icon then scans in or is drawn
        const imgEl = cardEl.querySelector("img");
        if (imgEl) {
          await scanReveal({
            imgEl,
            rootEl,
            onCursorMove: (x, y) => aimCursor(cursor, x, y),
            duration: Math.round(240 / speed),
            runId,
            getRunId,
          });
        }

        if (claim.isSource && fingerprint) {
          markTemplateReady(fingerprint, box, radius);
        }
      }
    } finally {
      if (frameId) fadeSelection(frameId);
      reveal();
    }
  };

  return (
    <SwarmBlock
      id={blockId}
      section="tools"
      wave={wave}
      order={order}
      kind="box"
      build={build}
    >
      <div ref={cardRef} className="tech-card">
        <div className="tech-icon" style={{ borderColor: tech.color }}>
          <img
            src={tech.image}
            alt={tech.name}
            className="tech-img"
            loading="lazy"
            decoding="async"
            style={{ opacity: isRevealed || reducedMotion ? 1 : 0 }}
          />
        </div>
        <div
          className="tech-name-wrapper"
          style={{
            position: "relative",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <p className="tech-name">{tech.name}</p>
          <span className="swarm-caret" />
        </div>
      </div>
    </SwarmBlock>
  );
});

TechCardItem.displayName = "TechCardItem";

export default function InfiniteScroll() {
  const sectionRef = useRef(null);
  const row1Ref = useRef(null);
  const row2Ref = useRef(null);

  return (
    <div ref={sectionRef} className="tech-stack-section">
      <div className="tech-stack-header">
        <SwarmBlock
          id="tech-stack-title"
          section="tools"
          wave={0}
          order={0}
          kind="text"
          isHeading
          fullText="Technologies & Tools"
        >
          <h2>
            <SwarmText text="Technologies & Tools" isHeading />
          </h2>
        </SwarmBlock>
      </div>

      {/* First Row - Scrolling Right (Wave 1, built left to right) */}
      {/* The rows are never opacity-gated on the section state: the section only
          becomes active once the section above it has finished building, and it
          was only set to "building" for a late block, so the rows stayed
          invisible for the whole build — the cursors drew frames and typed tech
          names into hidden cards and the strip popped in at completion. Each
          TechCardItem block owns its own reveal, so the row can stay visible. */}
      <div className="scroll-container">
        <div ref={row1Ref} className="scroll-content scroll-right">
          {TECH_STACK_1.map((tech, index) => (
            <TechCardItem
              key={`r1-primary-${tech.name}-${index}`}
              tech={tech}
              blockId={`tech-logo-r1-${index}`}
              wave={1}
              order={index}
              isPrimary={true}
            />
          ))}
          {TECH_STACK_1.map((tech, index) => (
            <TechCardItem
              key={`r1-loop-${tech.name}-${index}`}
              tech={tech}
              blockId={`tech-logo-r1-loop-${index}`}
              wave={1}
              order={index + 100}
              isPrimary={false}
            />
          ))}
        </div>
      </div>

      {/* Second Row - Scrolling Left (Wave 2, built left to right) */}
      <div className="scroll-container">
        <div ref={row2Ref} className="scroll-content scroll-left">
          {/* Off-screen duplicate set at 0% */}
          {TECH_STACK_2.map((tech, index) => (
            <TechCardItem
              key={`r2-loop-${tech.name}-${index}`}
              tech={tech}
              blockId={`tech-logo-r2-loop-${index}`}
              wave={2}
              order={index}
              isPrimary={false}
            />
          ))}
          {/* Primary set starting at x=0 at 0% */}
          {TECH_STACK_2.map((tech, index) => (
            <TechCardItem
              key={`r2-primary-${tech.name}-${index}`}
              tech={tech}
              blockId={`tech-logo-r2-${index}`}
              wave={2}
              order={index + 100}
              isPrimary={true}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
