/**
 * constants.js — Shared constants, designer cursors, and timing parameters
 * for the live multiplayer design-team build experience.
 */

export const AGENT_NAMES = [
  "Ava", "Kai", "Mia", "Leo", "Zoe", "Noa",
  "Ian", "Eli", "Uma", "Rex", "Sky", "Jax",
];

// Restrained earth-tone cursor palette — distinct, but inside the site palette.
export const AGENT_COLORS = [
  "#b9562a", // Ava: rust
  "#8a6a3b", // Kai: ochre
  "#5f7052", // Mia: olive
  "#7d5a4a", // Leo: clay
  "#a8844c", // Zoe: brass
  "#556b6b", // Noa: slate teal
  "#9c6b4f", // Ian: terracotta
  "#6f6247", // Eli: umber
  "#8c5a3c", // Uma: chestnut
  "#6b744f", // Rex: moss
  "#a86b45", // Sky: copper
  "#4f6259", // Jax: deep green
];

export const CURSOR_STATES = {
  IDLE: "idle",
  MOVING: "moving",
  SELECTING: "selecting",
  CREATING: "creating",
  HOLDING: "holding",
  RETURNING: "returning",
};

/**
 * Section lifecycle (persistent — a section never leaves COMPLETED before Replay):
 * waiting → active → building → constructed → holding → completed
 */
export const SECTION_STATES = {
  WAITING: "waiting",
  ACTIVE: "active",
  BUILDING: "building",
  CONSTRUCTED: "constructed",
  HOLDING: "holding",
  TRANSITIONING: "transitioning",
  COMPLETED: "completed",
};

/**
 * Block lifecycle. The scheduler is the only writer; a COMPLETED block is never
 * re-queued until Replay clears the run.
 */
export const BLOCK_STATES = {
  WAITING: "waiting",
  ASSIGNED: "assigned",
  SELECTING: "selecting",
  CREATING: "creating",
  COMPLETED: "completed",
};

export const SECTION_NAMES = [
  "navbar",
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

export const SECTION_TO_CURSOR = {
  navbar: 0,   // Ava
  hero: 1,     // Kai
  about: 2,    // Mia
  marquee: 3,  // Leo (Section 3)
  projects: 4, // Zoe
  beam: 5,     // Noa
  tools: 6,    // Ian (Section 7 tools marquee)
  skills: 7,   // Eli
  reviews: 8,  // Uma
  contact: 9,  // Rex
};

// A single flat ground across every section. No per-section glow or tint.
const SECTION_THEME = {
  bg: "#171512",
  glow: "none",
  accent: "#b9562a",
};

export const SECTION_THEMES = {
  navbar: SECTION_THEME,
  hero: SECTION_THEME,
  about: SECTION_THEME,
  marquee: SECTION_THEME,
  projects: SECTION_THEME,
  beam: SECTION_THEME,
  tools: SECTION_THEME,
  skills: SECTION_THEME,
  reviews: SECTION_THEME,
  contact: SECTION_THEME,
};

export const SWARM_TIMINGS = {
  cursorCountDesktop: 12,
  cursorCountMobile: 9,
  /** How many rendered cursors may build in parallel (the rest only flock). */
  workerCountDesktop: 9,
  workerCountMobile: 6,
  mobileBreakpoint: 700,
  marqueeDuration: 950,
  marqueeShortDuration: 350,
  flyDuration: 380,
  flyShortDuration: 220,
  staggerDelay: 160,
  typingSpeedBody: 22,
  typingSpeedHeading: 34,
  scanDuration: 850,
  scanShortDuration: 350,
  svgDrawDuration: 800,
  bgTransitionDuration: 1100,

  /** Visual breathing room added around a measured element (4-6px spec). */
  selectionPadding: 6,
  /** Per-cursor start stagger so parallel agents never move in lockstep. */
  taskStaggerMs: 45,
  /** Hard per-task watchdog. Builds are self-cancelling, this is only a guard. */
  taskTimeoutMs: 12000,
  taskTimeoutSkillsMs: 30000,
};

export const INITIAL_CURSORS = AGENT_NAMES.map((name, i) => ({
  id: i,
  name,
  sectionName: SECTION_NAMES[i] || null,
  color: AGENT_COLORS[i],
  x: 0,
  y: 0,
  localX: 0,
  localY: 0,
  vx: 0,
  vy: 0,
  state: CURSOR_STATES.IDLE,
  activeBlockId: null,
  labelVisible: true,
  alpha: 0,

  // ── Organic Spring Physics Personalities ──
  // Slightly under-damped on purpose to give natural overshoot & settle
  k: 115 + (i % 4) * 12,
  damping: 14 + (i % 3) * 1.6,
  personality: {
    jitter: 4 + (i % 3) * 4,
    phase: i * 0.78,
    standoff: 2 + (i % 4) * 2,
    // Organic flight curvature so paths curve gently instead of moving in straight robotic lines
    curvature: (i % 2 === 0 ? 1 : -1) * (18 + (i % 3) * 12),
    // Flocking parameters when idling around user mouse pointer
    flockRadius: 28 + (i % 5) * 9,
    flockSpeed: (i % 2 === 0 ? 1 : -1) * (0.85 + (i % 3) * 0.35),
    flockPhase: i * ((Math.PI * 2) / 12),
  },

  // Aim point consumed by the single shared spring loop
  target: null,
  activeK: 0,
  activeDamping: 0,
  startDelay: 0,

  // Section this agent is holding after constructing a parent container
  holdEl: null,
  holdSection: null,
  holdSince: 0,
  taskToken: null,
}));
