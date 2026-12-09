/**
 * SwarmText.jsx — SEO-friendly zero-layout-shift text renderer
 *
 * Implements:
 * - Full original text ALWAYS in the DOM for search engines and screen readers (sr-only)
 * - Ghost sizing text (reserves final bounds; becomes visible when block is revealed)
 * - Animated typed layer on top with blinking caret during block creation
 */

import { useSwarmOptional } from "./useSwarm";
import "./agent-swarm.css";

export default function SwarmText({
  text = "",
  as: Component = "span",
  isHeading = false,
  className = "",
  style = {},
}) {
  // Tolerates pages without a SwarmProvider (e.g. /reviews): plain text there.
  const { reducedMotion } = useSwarmOptional() || {};
  const Tag = Component || "span";

  return (
    <Tag
      className={`swarm-text-wrapper ${isHeading ? "swarm-text-heading" : ""} ${className}`}
      style={{ position: "relative", display: "inline-block", ...style }}
    >
      {/* 1. SEO & Screen Reader accessible full text (always present) */}
      <span className="sr-only">{text}</span>

      {/* 2. Sizing text — reserves layout bounds; becomes visible when block is revealed */}
      <span className="swarm-text-ghost" aria-hidden="true">
        {text}
      </span>

      {/* 3. Live typed overlay text during build */}
      {!reducedMotion && (
        <span
          className="swarm-text-visible"
          aria-hidden="true"
          aria-live="off"
        />
      )}

      {/* 4. Blinking caret */}
      {!reducedMotion && (
        <span
          className="swarm-caret"
          aria-hidden="true"
          style={{ display: "none" }}
        >
          |
        </span>
      )}
    </Tag>
  );
}
