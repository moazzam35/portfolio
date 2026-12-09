/**
 * CursorLayer.jsx — fixed overlay that renders all 12 multiplayer design-team cursors,
 * live selection frames, origin crosshairs, live size badges, and ruler guides.
 *
 * Implements:
 * 1. 12 distinct designer cursors with arrow pointers and lower-right name pills:
 *    Ava, Kai, Mia, Leo, Zoe, Noa, Ian, Eli, Uma, Rex, Sky, Jax.
 * 2. Cursors start gathered around the logo, then spread out across the canvas.
 * 3. Origin crosshair and live size badge ("320 × 180") while dragging out boxes.
 *    Hidden once the frame is settled or fading.
 * 4. Thin colored ruler guide lines animating in from screen edges using transform only.
 * 5. High-performance GPU-only transforms with direct DOM writes.
 */

import { memo, useRef, useEffect } from "react";
import { useSwarm } from "./useSwarm";
import { INITIAL_CURSORS } from "../../lib/swarm/constants";
import "./agent-swarm.css";

const COUNT = 12;

const CursorItem = memo(({ cursor, onMount }) => {
  const domRef = useRef(null);
  const labelRef = useRef(null);

  useEffect(() => {
    if (domRef.current && onMount) {
      onMount(cursor.id, domRef.current, labelRef.current);
    }
  }, [cursor.id, onMount]);

  return (
    <div
      ref={domRef}
      className="swarm-cursor"
      data-cursor-agent={cursor.name}
      style={{
        transform: `translate3d(${cursor.x}px, ${cursor.y}px, 0) scale(0)`,
        opacity: 0,
        willChange: "transform, opacity",
      }}
    >
      {/* Design Tool Arrow Pointer */}
      <svg
        viewBox="0 0 24 24"
        width="22"
        height="22"
        className="swarm-cursor-svg"
        aria-hidden="true"
      >
        <path
          d="M3 2l6.8 18.2 3.6-6.6L20 10 3 2z"
          fill={cursor.color}
          stroke="#ffffff"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>

      {/* Rounded Name-Label Pill Attached to Lower-Right */}
      <div
        ref={labelRef}
        className="swarm-cursor-label swarm-cursor-label--idle"
        style={{ backgroundColor: cursor.color, color: "#ffffff" }}
      >
        {cursor.name}
      </div>
    </div>
  );
});

CursorItem.displayName = "CursorItem";

const SelectionBox = memo(({ selection, onMount }) => {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    el.style.left = `${selection.startX}px`;
    el.style.top = `${selection.startY}px`;
    el.style.width = `${selection.width}px`;
    el.style.height = `${selection.height}px`;

    onMount(selection.id, el);
    return () => onMount(selection.id, null);
  }, [
    selection.id,
    selection.startX,
    selection.startY,
    selection.width,
    selection.height,
    onMount,
  ]);

  const classes = [
    "swarm-selection-box",
    selection.template ? "swarm-selection-box--template" : "",
    selection.isCloning ? "swarm-selection-box--cloning" : "",
    selection.isWriting ? "swarm-selection-box--writing" : "",
    selection.settled ? "swarm-selection-box--settled" : "",
    selection.fading ? "swarm-selection-box--fading" : "",
    selection.isDragging ? "swarm-selection-box--dragging" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const showDragDecorations =
    selection.isDragging &&
    !selection.isWriting &&
    !selection.settled &&
    !selection.fading;

  return (
    <div
      ref={ref}
      data-frame-id={selection.id}
      className={classes}
      style={{ borderRadius: `${selection.radius ?? 3}px` }}
    >
      {/* Origin Crosshair */}
      {showDragDecorations && (
        <div className="swarm-selection-crosshair" aria-hidden="true">
          <span className="crosshair-h" />
          <span className="crosshair-v" />
        </div>
      )}

      {/* Live Size Badge near bottom-right corner while dragging */}
      {showDragDecorations && (
        <div className="swarm-selection-size-badge" aria-hidden="true">
          {Math.round(selection.width)} × {Math.round(selection.height)}
        </div>
      )}

      {selection.template && (
        <div className="swarm-selection-badge" aria-hidden="true">
          {selection.isCloning ? "⧉ Copy → Paste" : "Component Template"}
        </div>
      )}

      {/* 4 Corner handles */}
      <div className="swarm-selection-handle swarm-selection-handle--tl" />
      <div className="swarm-selection-handle swarm-selection-handle--tr" />
      <div className="swarm-selection-handle swarm-selection-handle--bl" />
      <div className="swarm-selection-handle swarm-selection-handle--br" />
    </div>
  );
});

SelectionBox.displayName = "SelectionBox";

const GuideLine = memo(({ guide }) => {
  return (
    <div
      className={`swarm-guide-line swarm-guide-line--${guide.orientation}${
        guide.fading ? " swarm-guide-line--fading" : ""
      }`}
      style={{
        [guide.orientation === "h" ? "top" : "left"]: `${guide.pos}px`,
        borderColor: guide.color || "#06B6D4",
      }}
      aria-hidden="true"
    >
      <div
        className="swarm-guide-badge"
        style={{ backgroundColor: guide.color || "#06B6D4" }}
      >
        {guide.label ||
          `${guide.orientation.toUpperCase()}: ${Math.round(guide.pos)}px`}
      </div>
    </div>
  );
});

GuideLine.displayName = "GuideLine";

export default function CursorLayer() {
  const {
    registerCursorDom,
    registerSelectionDom,
    activeSelections = [],
    activeGuides = [],
    reducedMotion,
    activeCursorCount,
    overlayDismissed = false,
  } = useSwarm();

  if (reducedMotion) return null;

  const cursors = INITIAL_CURSORS.slice(0, activeCursorCount ?? COUNT);

  return (
    <div
      className={`swarm-overlay-layer${overlayDismissed ? " swarm-overlay-layer--dismissed" : ""}`}
      aria-hidden="true"
      style={{ pointerEvents: "none" }}
    >
      {/* Ruler Guide Lines */}
      {activeGuides.map((guide) => (
        <GuideLine key={guide.id} guide={guide} />
      ))}

      {/* Active Selection Frames & Dragging Boxes */}
      {activeSelections.map((selection) => (
        <SelectionBox
          key={selection.id}
          selection={selection}
          onMount={registerSelectionDom}
        />
      ))}

      {/* 12 Design Team Cursors */}
      {cursors.map((cursor) => (
        <CursorItem
          key={cursor.id}
          cursor={cursor}
          onMount={registerCursorDom}
        />
      ))}
    </div>
  );
}
